import { TRPCError } from '@trpc/server'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'

import { adminProcedure, router } from '.'
import { requireAdministrator } from '../utils/authorization'

const identifier = z.object({ id: z.string().min(1).max(128) })
const user = z.object({
  createdAt: z.date(),
  email: z.string(),
  emailVerified: z.boolean(),
  firstName: z.string(),
  id: z.string(),
  lastName: z.string(),
  locked: z.boolean(),
  role: z.enum(['SUPERUSER', 'USER'])
})

export const adminRouter = router({
  users: router({
    create: adminProcedure
      .input(
        z.object({
          email: z.email().transform((value) => value.trim().toLowerCase()),
          firstName: z.string().trim().min(1).max(80),
          lastName: z.string().trim().min(1).max(80),
          locked: z.boolean().default(false),
          role: z.enum(['SUPERUSER', 'USER']).default('USER')
        })
      )
      .mutation(async ({ ctx, input }) => {
        try {
          const result = await ctx.database.query<{ id: string }>(
            'INSERT INTO users (id, email, "firstName", "lastName", name, role, locked, "emailVerified") VALUES ($1, $2, $3, $4, $5, $6, $7, false) RETURNING id',
            [
              randomUUID(),
              input.email,
              input.firstName,
              input.lastName,
              `${input.firstName} ${input.lastName}`,
              input.role,
              input.locked
            ]
          )
          return result.rows[0]!
        } catch (error) {
          if (error && typeof error === 'object' && 'code' in error && error.code === '23505')
            throw new TRPCError({ code: 'CONFLICT', message: 'This email address is already in use.' })
          throw error
        }
      }),
    delete: adminProcedure.input(identifier).mutation(async ({ ctx, input }) => {
      if (input.id === ctx.session.user.id)
        throw new TRPCError({ code: 'FORBIDDEN', message: 'You cannot delete your own account.' })
      const client = await ctx.database.connect()
      try {
        await client.query('BEGIN')
        await client.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE')
        await requireAdministrator(client, ctx.session.user.id)
        const target = await client.query<{ role: string }>('SELECT role FROM users WHERE id = $1', [input.id])
        if (!target.rowCount) throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' })
        if (target.rows[0]?.role === 'SUPERUSER') {
          const count = await client.query<{ count: string }>('SELECT count(*) AS count FROM users WHERE role = $1', [
            'SUPERUSER'
          ])
          if (Number(count.rows[0]?.count) <= 1)
            throw new TRPCError({ code: 'CONFLICT', message: 'The last superuser cannot be removed.' })
        }
        await client.query('DELETE FROM users WHERE id = $1', [input.id])
        await client.query('COMMIT')
        return { success: true }
      } catch (error) {
        await client.query('ROLLBACK')
        if (error && typeof error === 'object' && 'code' in error && error.code === '23503') {
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'This user is referenced by projects and cannot be deleted.'
          })
        }
        throw error
      } finally {
        client.release()
      }
    }),
    deletePasskey: adminProcedure
      .input(identifier.extend({ passkeyId: z.string().min(1).max(128) }))
      .mutation(async ({ ctx, input }) => {
        const result = await ctx.database.query('DELETE FROM passkeys WHERE id = $1 AND "userId" = $2 RETURNING id', [
          input.passkeyId,
          input.id
        ])
        if (!result.rowCount) throw new TRPCError({ code: 'NOT_FOUND', message: 'Passkey not found for this user.' })
        await ctx.database.query('DELETE FROM sessions WHERE "userId" = $1', [input.id])
        return { success: true }
      }),
    details: adminProcedure.input(identifier).query(async ({ ctx, input }) => {
      const result = await ctx.database.query(
        'SELECT id, email, "emailVerified", name, "firstName", "lastName", role, locked, image, "createdAt", "updatedAt" FROM users WHERE id = $1',
        [input.id]
      )
      if (!result.rowCount) throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' })
      const [sessions, accounts, passkeys, projects] = await Promise.all([
        ctx.database.query(
          'SELECT id, "createdAt", "updatedAt", "expiresAt", "ipAddress", "userAgent" FROM sessions WHERE "userId" = $1 ORDER BY "createdAt" DESC',
          [input.id]
        ),
        ctx.database.query(
          'SELECT id, "accountId", "providerId", scope, "createdAt", "updatedAt", "accessTokenExpiresAt", "refreshTokenExpiresAt" FROM accounts WHERE "userId" = $1 ORDER BY "createdAt" DESC',
          [input.id]
        ),
        ctx.database.query(
          'SELECT id, name, counter, "deviceType", "backedUp", transports, "createdAt", aaguid FROM passkeys WHERE "userId" = $1 ORDER BY "createdAt" DESC',
          [input.id]
        ),
        ctx.database.query<{ count: string }>(
          'SELECT count(DISTINCT p.id) AS count FROM projects p JOIN project_members m ON m."projectId" = p.id WHERE m."userId" = $1',
          [input.id]
        )
      ])
      return {
        accounts: z
          .array(
            z.object({
              accessTokenExpiresAt: z.date().nullable(),
              accountId: z.string(),
              createdAt: z.date(),
              id: z.string(),
              providerId: z.string(),
              refreshTokenExpiresAt: z.date().nullable(),
              scope: z.string().nullable(),
              updatedAt: z.date()
            })
          )
          .parse(accounts.rows),
        passkeys: z
          .array(
            z.object({
              aaguid: z.string().nullable(),
              backedUp: z.boolean(),
              counter: z.number(),
              createdAt: z.date().nullable(),
              deviceType: z.string(),
              id: z.string(),
              name: z.string().nullable(),
              transports: z.string().nullable()
            })
          )
          .parse(passkeys.rows),
        projectCount: Number(projects.rows[0]?.count ?? 0),
        sessions: z
          .array(
            z.object({
              createdAt: z.date(),
              expiresAt: z.date(),
              id: z.string(),
              ipAddress: z.string().nullable(),
              updatedAt: z.date(),
              userAgent: z.string().nullable()
            })
          )
          .parse(sessions.rows),
        user: user.extend({ image: z.string().nullable(), name: z.string(), updatedAt: z.date() }).parse(result.rows[0])
      }
    }),
    list: adminProcedure.query(async ({ ctx }) => {
      const result = await ctx.database.query(
        'SELECT id, email, "emailVerified", "firstName", "lastName", role, locked, "createdAt" FROM users ORDER BY "createdAt" DESC, id'
      )
      return z.array(user).parse(result.rows)
    }),
    revokeSessions: adminProcedure.input(identifier).mutation(async ({ ctx, input }) => {
      if (input.id === ctx.session.user.id)
        throw new TRPCError({ code: 'FORBIDDEN', message: 'Use sign out for your own session.' })
      const result = await ctx.database.query('SELECT id FROM users WHERE id = $1', [input.id])
      if (!result.rowCount) throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' })
      await ctx.database.query('DELETE FROM sessions WHERE "userId" = $1', [input.id])
      return { success: true }
    }),
    update: adminProcedure
      .input(
        identifier.extend({
          email: z
            .email()
            .transform((value) => value.trim().toLowerCase())
            .optional(),
          firstName: z.string().trim().min(1).max(80),
          lastName: z.string().trim().min(1).max(80),
          locked: z.boolean().optional(),
          role: z.enum(['SUPERUSER', 'USER'])
        })
      )
      .mutation(async ({ ctx, input }) => {
        if (input.id === ctx.session.user.id && input.role !== 'SUPERUSER') {
          throw new TRPCError({ code: 'FORBIDDEN', message: 'You cannot remove your own administrator access.' })
        }
        if (input.id === ctx.session.user.id && input.locked)
          throw new TRPCError({ code: 'FORBIDDEN', message: 'You cannot lock your own account.' })
        const client = await ctx.database.connect()
        try {
          await client.query('BEGIN')
          await client.query('LOCK TABLE users IN SHARE ROW EXCLUSIVE MODE')
          await requireAdministrator(client, ctx.session.user.id)
          const target = await client.query<{ email: string; locked: boolean; role: string }>(
            'SELECT email, locked, role FROM users WHERE id = $1',
            [input.id]
          )
          if (!target.rowCount) throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found.' })
          if (target.rows[0]?.role === 'SUPERUSER' && (input.role === 'USER' || input.locked)) {
            const count = await client.query<{ count: string }>(
              'SELECT count(*) AS count FROM users WHERE role = $1 AND locked = false',
              ['SUPERUSER']
            )
            if (Number(count.rows[0]?.count) <= 1)
              throw new TRPCError({ code: 'CONFLICT', message: 'The last superuser cannot be demoted.' })
          }
          const current = target.rows[0]!
          const email = input.email ?? current.email
          const locked = input.locked ?? current.locked
          const emailChanged = email !== current.email
          await client.query(
            'UPDATE users SET "firstName" = $2, "lastName" = $3, name = $4, role = $5, email = $6, locked = $7, "emailVerified" = CASE WHEN $8 THEN false ELSE "emailVerified" END, "updatedAt" = now() WHERE id = $1',
            [
              input.id,
              input.firstName,
              input.lastName,
              `${input.firstName} ${input.lastName}`,
              input.role,
              email,
              locked,
              emailChanged
            ]
          )
          if (emailChanged) {
            await client.query('DELETE FROM verifications WHERE identifier = ANY($1::text[])', [
              [`sign-in-otp-${current.email}`, `sign-in-otp-${email}`]
            ])
          }
          if (current.role !== input.role || emailChanged || locked)
            await client.query('DELETE FROM sessions WHERE "userId" = $1', [input.id])
          await client.query('COMMIT')
          return { success: true }
        } catch (error) {
          await client.query('ROLLBACK')
          if (error && typeof error === 'object' && 'code' in error && error.code === '23505')
            throw new TRPCError({ code: 'CONFLICT', message: 'This email address is already in use.' })
          throw error
        } finally {
          client.release()
        }
      })
  })
})
