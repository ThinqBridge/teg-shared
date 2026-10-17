import type { RedisClientType } from 'redis'

import { isoCBOR } from '@simplewebauthn/server/helpers'
import { getMigrations } from 'better-auth/db/migration'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { createHash, generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto'
import { after, before, describe, it } from 'node:test'
import { Pool } from 'pg'
import { z } from 'zod'

import type { createContext } from '../../trpc'

import { createRedisClient } from '../../utils/redis'
import { parseCommaSeparated } from '../../utils/strings'
import { createAuth } from './auth.config'
import { createAuthRateLimiter } from './auth.rate-limit'
import { validateAuthTransport } from './auth.security'

const databaseURL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL
const redisURL = process.env.TEST_REDIS_URL ?? process.env.REDIS_URL
assert.ok(redisURL, 'TEST_REDIS_URL or REDIS_URL is required for authentication tests.')
const schema = `auth_test_${randomUUID().replaceAll('-', '')}`
const redisPrefix = `test:auth:${schema}:`
const redis = createRedisClient(redisURL)
redis.on('error', () => console.error('Test Redis connection failed.'))
const mailbox = new Map<string, string>()
let admin: Pool
let database: Pool
let isolatedURL: URL
let routerDatabase: Pool | undefined
let auth: ReturnType<typeof createAuth>
const userResponse = z.object({
  user: z.object({
    email: z.email(),
    emailVerified: z.boolean(),
    firstName: z.string(),
    id: z.string(),
    lastName: z.string()
  })
})

before(async () => {
  await redis.connect()
})

after(async () => {
  if (!redis.isOpen) return
  try {
    for await (const keys of redis.scanIterator({ MATCH: `${redisPrefix}*` })) {
      if (keys.length) await redis.del(keys)
    }
  } finally {
    await redis.quit()
  }
})

describe('passwordless authentication', { skip: !databaseURL }, () => {
  before(async () => {
    admin = new Pool({ connectionString: databaseURL })
    // The ORM qualifies tables with the public schema, so isolate with a database instead of a schema.
    await admin.query(`CREATE DATABASE "${schema}"`)
    isolatedURL = new URL(databaseURL!)
    isolatedURL.pathname = `/${schema}`
    database = new Pool({ connectionString: isolatedURL.toString() })
    auth = createAuth({
      appURL: 'http://localhost:3000',
      baseURL: 'http://localhost:4000',
      database,
      rateLimitEnabled: false,
      rateLimiter: createAuthRateLimiter(redis, redisPrefix),
      secret: randomUUID() + randomUUID(),
      async sendCode(email, code) {
        mailbox.set(email, code)
      }
    })
    const migration = await getMigrations(auth.options)
    await migration.runMigrations()
    await database.query(
      'CREATE TABLE projects (id text PRIMARY KEY, name text NOT NULL, active boolean NOT NULL DEFAULT true, "createdById" text NOT NULL REFERENCES users(id), "updatedById" text REFERENCES users(id), "deletedById" text REFERENCES users(id), "deletedAt" timestamptz, "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now())'
    )
    await database.query(
      'CREATE TABLE project_members (id text PRIMARY KEY, "projectId" text NOT NULL REFERENCES projects(id), "userId" text NOT NULL REFERENCES users(id), role text NOT NULL DEFAULT \'USER\', "invitedById" text REFERENCES users(id), "joinedAt" timestamptz NOT NULL DEFAULT now(), "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now(), UNIQUE ("projectId", "userId"))'
    )
    await database.query(
      'CREATE TABLE feeds (id text PRIMARY KEY, name text NOT NULL, rss text NOT NULL UNIQUE, attempts int4 NOT NULL DEFAULT 0, "lastAttempt" timestamptz, "lastSuccessAt" timestamptz, "nextFetchAt" timestamptz NOT NULL DEFAULT now(), etag text, "httpLastModified" text, "lastError" text, active boolean NOT NULL DEFAULT true, "createdById" text NOT NULL REFERENCES users(id), "updatedById" text REFERENCES users(id), "deletedById" text REFERENCES users(id), "deletedAt" timestamptz, "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now())'
    )
    await database.query(
      'CREATE TABLE articles (id text PRIMARY KEY, kind text NOT NULL DEFAULT \'LINK\' CHECK (kind IN (\'LINK\', \'IDEA\')), title text NOT NULL, "ideaText" text, description text, author text, "siteName" text, "imageUrl" text, language text, "publishedAt" timestamptz, "contentHash" text, "extractedAt" timestamptz, "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now())'
    )
    await database.query(
      'CREATE TABLE article_summaries (id text PRIMARY KEY, "articleId" text NOT NULL UNIQUE REFERENCES articles(id) ON DELETE CASCADE, "sourceContentHash" text NOT NULL, version int4 NOT NULL DEFAULT 1, summary text NOT NULL, language text, "modelName" text NOT NULL, "promptVersion" text NOT NULL, "tokenCount" int4, "generatedAt" timestamptz NOT NULL DEFAULT now(), "vectorId" text, "embeddingModel" text, "embeddedAt" timestamptz)'
    )
    await database.query(
      `CREATE TABLE links (id text PRIMARY KEY, "feedId" text REFERENCES feeds(id), url text NOT NULL UNIQUE, "sourceGuid" text, "lastSeenAt" timestamptz NOT NULL DEFAULT now(), "nextAttemptAt" timestamptz, "lastError" text, "articleId" text UNIQUE REFERENCES articles(id), status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'DONE', 'FAILED')), attempts int4 NOT NULL DEFAULT 0, "lastAttempt" timestamptz, active boolean NOT NULL DEFAULT true, "createdById" text NOT NULL REFERENCES users(id), "updatedById" text REFERENCES users(id), "deletedById" text REFERENCES users(id), "deletedAt" timestamptz, "createdAt" timestamptz NOT NULL DEFAULT now(), "updatedAt" timestamptz NOT NULL DEFAULT now(), UNIQUE ("feedId", "sourceGuid"))`
    )
  })

  after(async () => {
    if (routerDatabase) await (await import('../../prisma')).db.close()
    await routerDatabase?.end()
    await database?.end()
    if (admin) {
      await admin.query(`DROP DATABASE IF EXISTS "${schema}" WITH (FORCE)`)
      await admin.end()
    }
  })

  async function request(path: string, body?: Record<string, unknown>, cookie?: string) {
    return auth.handler(
      new Request(`http://localhost:4000/api/auth${path}`, {
        ...(body ? { body: JSON.stringify(body), method: 'POST' } : {}),
        headers: { 'content-type': 'application/json', origin: 'http://localhost:3000', ...(cookie ? { cookie } : {}) }
      })
    )
  }

  async function sendCode(email: string) {
    const response = await request('/email-otp/send-verification-otp', { email, type: 'sign-in' })
    assert.equal(response.status, 200)
    const code = mailbox.get(email)
    assert.ok(code)
    assert.match(code, /^\d{6}$/)
    return code
  }

  function cookieFrom(response: Response) {
    return response.headers
      .getSetCookie()
      .map((cookie) => cookie.split(';')[0])
      .join('; ')
  }

  it('requires registration names and stores only hashed verification codes', async () => {
    const email = 'missing-names@example.invalid'
    const code = await sendCode(email)
    const stored = await database.query<{ value: string }>(
      'SELECT "value" FROM "verifications" WHERE "identifier" = $1',
      [`sign-in-otp-${email}`]
    )
    assert.equal(stored.rowCount, 1)
    assert.ok(!stored.rows[0]?.value.includes(code))
    const response = await request('/sign-in/email-otp', { email, otp: code })
    assert.equal(response.status, 400)
    const users = await database.query('SELECT "id" FROM "users" WHERE "email" = $1', [email])
    assert.equal(users.rowCount, 0)
  })

  it('verifies email, creates a profile, prevents reuse, and revokes logout sessions', async () => {
    const email = 'new-user@example.invalid'
    const code = await sendCode(email)
    const response = await request('/sign-in/email-otp', {
      email,
      firstName: 'Ada',
      lastName: 'Lovelace',
      name: 'Ada Lovelace',
      otp: code
    })
    assert.equal(response.status, 200)
    const result = userResponse.parse(await response.json())
    assert.equal(result.user.firstName, 'Ada')
    assert.equal(result.user.lastName, 'Lovelace')
    assert.equal(result.user.emailVerified, true)
    const cookies = response.headers.getSetCookie()
    assert.ok(
      cookies.some(
        (cookie) => cookie.toLowerCase().includes('httponly') && cookie.toLowerCase().includes('samesite=lax')
      )
    )
    const cookie = cookieFrom(response)
    assert.equal((await request('/sign-in/email-otp', { email, otp: code })).status, 400)
    const session = await request('/get-session', undefined, cookie)
    assert.equal(userResponse.parse(await session.json()).user.email, email)

    process.env.ALLOWED_ORIGINS ??= 'http://localhost:3000'
    process.env.APP_URL ??= 'http://localhost:3000'
    process.env.AUTH_SECRET ??= randomUUID() + randomUUID()
    process.env.AUTH_URL ??= 'http://localhost:4000'
    process.env.COOKIE_SECRET ??= randomUUID()
    process.env.DATABASE_URL = isolatedURL.toString()
    process.env.PORT ??= '4000'
    process.env.REDIS_URL ??= redisURL
    const { appRouter } = await import('../../trpc/router')
    routerDatabase = (await import('./auth.route')).authDatabase
    type Context = Awaited<ReturnType<typeof createContext>>
    const authenticated = await auth.api.getSession({ headers: new Headers({ cookie }) })
    assert.ok(authenticated)
    const context = { database, req: {}, res: {}, session: authenticated } as Context
    assert.equal((await appRouter.createCaller(context).dashboard()).user.email, email)
    await assert.rejects(appRouter.createCaller({ ...context, session: null }).dashboard(), { code: 'UNAUTHORIZED' })

    const enrollment = await request('/passkey/generate-register-options', undefined, cookie)
    assert.equal(enrollment.status, 200)
    const options = z
      .object({
        authenticatorSelection: z.object({ userVerification: z.string() }),
        challenge: z.string(),
        rp: z.object({ id: z.string() })
      })
      .parse(await enrollment.json())
    assert.equal(options.rp.id, 'localhost')
    assert.equal(options.authenticatorSelection.userVerification, 'required')
    assert.ok(options.challenge)

    assert.equal((await request('/sign-out', {}, cookie)).status, 200)
    assert.equal(await (await request('/get-session', undefined, cookie)).json(), null)

    const loginCode = await sendCode(email)
    const login = await request('/sign-in/email-otp', { email, otp: loginCode })
    assert.equal(login.status, 200)
    const loggedIn = userResponse.parse(await login.json())
    assert.equal(loggedIn.user.firstName, 'Ada')
    await database.query('UPDATE "sessions" SET "expiresAt" = $1 WHERE "userId" = $2', [new Date(0), loggedIn.user.id])
    assert.equal(await (await request('/get-session', undefined, cookieFrom(login))).json(), null)
  })

  it('limits invalid code attempts and rejects expired codes', async () => {
    const email = 'invalid-code@example.invalid'
    const code = await sendCode(email)
    const incorrect = code === '000000' ? '111111' : '000000'
    for (let attempt = 0; attempt < 3; attempt += 1) {
      assert.equal((await request('/sign-in/email-otp', { email, otp: incorrect })).status, 400)
    }
    const exhausted = await request('/sign-in/email-otp', { email, otp: code })
    assert.equal(exhausted.status, 403)
    assert.equal(z.object({ code: z.string() }).parse(await exhausted.json()).code, 'TOO_MANY_ATTEMPTS')
    const expiredEmail = 'expired-code@example.invalid'
    const expiredCode = await sendCode(expiredEmail)
    await database.query('UPDATE "verifications" SET "expiresAt" = $1 WHERE "identifier" = $2', [
      new Date(0),
      `sign-in-otp-${expiredEmail}`
    ])
    assert.equal((await request('/sign-in/email-otp', { email: expiredEmail, otp: expiredCode })).status, 400)
  })

  it('prevents role escalation and enforces project ownership and superuser access', async () => {
    async function actor(email: string) {
      const response = await request('/sign-in/email-otp', {
        email,
        firstName: 'Project',
        lastName: 'Owner',
        name: 'Project Owner',
        otp: await sendCode(email),
        role: 'SUPERUSER'
      })
      assert.equal(response.status, 200)
      const cookie = cookieFrom(response)
      const session = await auth.api.getSession({ headers: new Headers({ cookie }) })
      assert.ok(session)
      assert.equal(session.user.role, 'USER')
      await request('/update-user', { role: 'SUPERUSER' }, cookie)
      assert.equal(
        (await database.query('SELECT role FROM users WHERE id = $1', [session.user.id])).rows[0].role,
        'USER'
      )
      return session
    }
    const owner = await actor('project-owner@example.invalid')
    const other = await actor('project-other@example.invalid')
    const { projectRouter: projectsRouter } = await import('../project/project.route')
    type Context = Awaited<ReturnType<typeof createContext>>
    const context = { database, req: {}, res: {}, session: owner } as Context
    const ownerClient = projectsRouter.createCaller(context)
    const otherClient = projectsRouter.createCaller({ ...context, session: other })
    await assert.rejects(
      ownerClient.create({ members: [{ role: 'OWNER', userId: other.user.id }], name: 'Wrong owner' }),
      { code: 'FORBIDDEN' }
    )
    await assert.rejects(projectsRouter.createCaller({ ...context, session: null }).list(), { code: 'UNAUTHORIZED' })
    const created = await ownerClient.create({ name: 'First project' })
    assert.equal((await ownerClient.list()).length, 1)
    assert.equal((await otherClient.list()).length, 0)
    await assert.rejects(otherClient.details({ id: created.id }), { code: 'NOT_FOUND' })
    const initialDetails = await ownerClient.details({ id: created.id })
    assert.equal(initialDetails.project.createdById, owner.user.id)
    assert.equal(initialDetails.project.createdBy?.email, owner.user.email)
    assert.equal(initialDetails.project.updatedBy, null)
    assert.equal(initialDetails.project.deletedAt, null)
    assert.equal(initialDetails.members[0]?.invitedById, owner.user.id)
    assert.ok(!Number.isNaN(Date.parse(initialDetails.members[0]?.joinedAt ?? '')))
    assert.ok(!Number.isNaN(Date.parse(initialDetails.members[0]?.createdAt ?? '')))
    await assert.rejects(otherClient.update({ active: false, id: created.id, name: 'Stolen' }), { code: 'FORBIDDEN' })
    await assert.rejects(otherClient.delete({ id: created.id }), { code: 'FORBIDDEN' })
    await assert.rejects(ownerClient.create({ name: ' ' }), { code: 'BAD_REQUEST' })
    await ownerClient.update({ active: false, id: created.id, name: 'Updated' })
    assert.equal((await ownerClient.list())[0]?.active, false)
    await ownerClient.update({
      active: true,
      id: created.id,
      members: [
        { role: 'OWNER', userId: owner.user.id },
        { role: 'USER', userId: other.user.id }
      ],
      name: 'Shared'
    })
    assert.equal((await otherClient.list())[0]?.canManage, false)
    const sharedDetails = await otherClient.details({ id: created.id })
    assert.equal(sharedDetails.members.length, 2)
    assert.equal(sharedDetails.project.updatedBy?.id, owner.user.id)
    assert.equal(sharedDetails.members.find((entry) => entry.userId === other.user.id)?.role, 'USER')
    assert.deepEqual(Object.keys(sharedDetails.members[0]?.invitedBy ?? {}).sort(), ['email', 'id', 'name'])
    await assert.rejects(otherClient.memberOptions({ projectId: created.id }), { code: 'FORBIDDEN' })
    assert.ok(
      (await ownerClient.memberOptions({ projectId: created.id })).some((candidate) => candidate.id === other.user.id)
    )
    await assert.rejects(otherClient.update({ active: false, id: created.id, name: 'Member write' }), {
      code: 'FORBIDDEN'
    })
    await assert.rejects(
      ownerClient.update({
        active: true,
        id: created.id,
        members: [{ role: 'USER', userId: other.user.id }],
        name: 'No owner'
      }),
      { code: 'BAD_REQUEST' }
    )
    await assert.rejects(
      ownerClient.update({
        active: true,
        id: created.id,
        members: [
          { role: 'OWNER', userId: owner.user.id },
          { role: 'USER', userId: owner.user.id }
        ],
        name: 'Duplicate'
      }),
      { code: 'BAD_REQUEST' }
    )
    await database.query('UPDATE users SET role = $1 WHERE id = $2', ['SUPERUSER', other.user.id])
    const superuser = { ...other, user: { ...other.user, role: 'SUPERUSER' } }
    const superClient = projectsRouter.createCaller({ ...context, session: superuser })
    assert.equal((await superClient.list()).length, 1)
    const assigned = await superClient.create({
      members: [
        { role: 'OWNER', userId: owner.user.id },
        { role: 'OWNER', userId: other.user.id }
      ],
      name: 'Assigned project'
    })
    assert.equal(
      (await ownerClient.list()).some((project) => project.id === assigned.id),
      true
    )
    const audit = (await database.query('SELECT "createdById" FROM projects WHERE id = $1', [assigned.id])).rows[0]
    assert.equal(audit.createdById, other.user.id)
    assert.equal((await superClient.list()).find((project) => project.id === assigned.id)?.members.length, 2)
    await assert.rejects(
      superClient.create({ members: [{ role: 'OWNER', userId: 'missing-user' }], name: 'Missing owner' }),
      {
        code: 'BAD_REQUEST'
      }
    )
    await superClient.delete({ id: assigned.id })
    await assert.rejects(
      superClient.update({
        active: true,
        id: created.id,
        members: [{ role: 'OWNER', userId: 'missing-user' }],
        name: 'Transferred'
      }),
      { code: 'BAD_REQUEST' }
    )
    await superClient.update({
      active: true,
      id: created.id,
      members: [{ role: 'OWNER', userId: other.user.id }],
      name: 'Transferred'
    })
    assert.equal((await ownerClient.list()).length, 0)
    await assert.rejects(ownerClient.details({ id: created.id }), { code: 'NOT_FOUND' })
    assert.equal((await superClient.details({ id: created.id })).project.updatedById, other.user.id)
    await assert.rejects(ownerClient.update({ active: true, id: created.id, name: 'Old owner edit' }), {
      code: 'FORBIDDEN'
    })
    const transferred = (
      await database.query('SELECT "createdById", "updatedById" FROM projects WHERE id = $1', [created.id])
    ).rows[0]
    assert.equal(transferred.createdById, owner.user.id)
    assert.equal(transferred.updatedById, other.user.id)
    const conflict = await superClient.create({
      members: [{ role: 'OWNER', userId: owner.user.id }],
      name: 'Transferred'
    })
    await superClient.delete({ id: conflict.id })
    await superClient.update({ active: true, id: created.id, name: 'Superuser update' })
    await superClient.delete({ id: created.id })
    assert.equal((await ownerClient.list()).length, 0)
    const stored = (
      await database.query(
        'SELECT "deletedAt", "deletedById", "updatedById", "createdById" FROM projects WHERE id = $1',
        [created.id]
      )
    ).rows[0]
    assert.ok(stored.deletedAt)
    assert.equal(stored.createdById, owner.user.id)
    assert.equal(stored.deletedById, other.user.id)
    assert.equal(stored.updatedById, other.user.id)
    await assert.rejects(superClient.details({ id: created.id }), { code: 'NOT_FOUND' })
    await assert.rejects(ownerClient.update({ active: true, id: created.id, name: 'Restore' }), { code: 'NOT_FOUND' })
  })

  it('restricts feed management to administrators and validates feeds', async () => {
    const response = await request('/sign-in/email-otp', {
      email: 'feed-admin@example.invalid',
      firstName: 'Feed',
      lastName: 'Admin',
      name: 'Feed Admin',
      otp: await sendCode('feed-admin@example.invalid')
    })
    assert.equal(response.status, 200)
    const session = await auth.api.getSession({ headers: new Headers({ cookie: cookieFrom(response) }) })
    assert.ok(session)
    const { feedRouter } = await import('../feed/feed.route')
    type Context = Awaited<ReturnType<typeof createContext>>
    const context = { database, req: {}, res: {}, session } as Context
    await assert.rejects(feedRouter.createCaller(context).list(), { code: 'FORBIDDEN' })
    await database.query('UPDATE users SET role = $1 WHERE id = $2', ['SUPERUSER', session.user.id])
    const client = feedRouter.createCaller(context)
    await assert.rejects(client.create({ name: 'Bad', rss: 'ftp://example.invalid/feed' }), { code: 'BAD_REQUEST' })
    await assert.rejects(client.create({ name: ' ', rss: 'https://example.invalid/feed' }), { code: 'BAD_REQUEST' })
    const created = await client.create({ name: 'News', rss: 'https://example.invalid/feed' })
    await assert.rejects(client.create({ name: 'Duplicate', rss: 'https://example.invalid/feed' }), {
      code: 'CONFLICT'
    })
    const [listed] = await client.list()
    assert.equal(listed?.id, created.id)
    assert.equal(listed?.attempts, 0)
    assert.equal(listed?.lastAttempt, null)
    await client.update({ active: false, id: created.id, name: 'Updated', rss: 'https://example.invalid/rss' })
    const details = await client.details({ id: created.id })
    assert.equal(details.active, false)
    assert.equal(details.rss, 'https://example.invalid/rss')
    assert.equal(details.createdBy?.id, session.user.id)
    assert.equal(details.updatedById, session.user.id)
    await client.delete({ id: created.id })
    assert.equal((await client.list()).length, 0)
    await assert.rejects(client.details({ id: created.id }), { code: 'NOT_FOUND' })
    assert.ok((await database.query('SELECT "deletedAt" FROM feeds WHERE id = $1', [created.id])).rows[0].deletedAt)
    await database.query('DELETE FROM feeds WHERE "createdById" = $1', [session.user.id])
    await database.query('UPDATE users SET role = $1 WHERE id = $2', ['USER', session.user.id])
  })

  it('restricts link management to administrators and supports feed assignment', async () => {
    const response = await request('/sign-in/email-otp', {
      email: 'link-admin@example.invalid',
      firstName: 'Link',
      lastName: 'Admin',
      name: 'Link Admin',
      otp: await sendCode('link-admin@example.invalid')
    })
    assert.equal(response.status, 200)
    const session = await auth.api.getSession({ headers: new Headers({ cookie: cookieFrom(response) }) })
    assert.ok(session)
    const { feedRouter } = await import('../feed/feed.route')
    const { linkRouter } = await import('../link/link.route')
    type Context = Awaited<ReturnType<typeof createContext>>
    const context = { database, req: {}, res: {}, session } as Context
    const feedClient = feedRouter.createCaller(context)
    const linkClient = linkRouter.createCaller(context)
    await assert.rejects(linkClient.list(), { code: 'FORBIDDEN' })
    await database.query('UPDATE users SET role = $1 WHERE id = $2', ['SUPERUSER', session.user.id])
    const feed = await feedClient.create({ name: 'Link test feed', rss: 'https://example.invalid/link-feed' })
    await assert.rejects(linkClient.create({ url: 'javascript:alert(1)' }), { code: 'BAD_REQUEST' })
    await assert.rejects(linkClient.create({ feedId: randomUUID(), url: 'https://example.invalid/link' }), {
      code: 'BAD_REQUEST'
    })
    const created = await linkClient.create({ feedId: feed.id, url: 'https://example.invalid/link' })
    const [listed] = await linkClient.list()
    assert.equal(listed?.id, created.id)
    assert.equal(listed?.status, 'PENDING')
    assert.equal(listed?.feed?.id, feed.id)
    await linkClient.update({
      active: false,
      feedId: null,
      id: created.id,
      status: 'FAILED',
      url: 'https://example.invalid/updated'
    })
    const details = await linkClient.details({ id: created.id })
    assert.equal(details.status, 'FAILED')
    assert.equal(details.active, false)
    assert.equal(details.feed, null)
    assert.equal(details.createdBy?.id, session.user.id)
    assert.equal(details.updatedById, session.user.id)
    await linkClient.delete({ id: created.id })
    assert.equal((await linkClient.list()).length, 0)
    await assert.rejects(linkClient.details({ id: created.id }), { code: 'NOT_FOUND' })
    assert.ok((await database.query('SELECT "deletedAt" FROM links WHERE id = $1', [created.id])).rows[0].deletedAt)
    await database.query('DELETE FROM links WHERE "createdById" = $1', [session.user.id])
    await feedClient.delete({ id: feed.id })
    await database.query('DELETE FROM feeds WHERE "createdById" = $1', [session.user.id])
    await database.query('UPDATE users SET role = $1 WHERE id = $2', ['USER', session.user.id])
  })

  it('secures administrator user management and revokes sessions on role changes', async () => {
    async function actor(email: string) {
      const response = await request('/sign-in/email-otp', {
        email,
        firstName: 'Admin',
        lastName: 'Test',
        name: 'Admin Test',
        otp: await sendCode(email)
      })
      assert.equal(response.status, 200)
      const session = await auth.api.getSession({ headers: new Headers({ cookie: cookieFrom(response) }) })
      assert.ok(session)
      return session
    }
    const administrator = await actor('administrator@example.invalid')
    const target = await actor('managed-user@example.invalid')
    const { adminRouter } = await import('../../trpc/admin')
    type Context = Awaited<ReturnType<typeof createContext>>
    const context = { database, req: {}, res: {}, session: administrator } as Context
    await assert.rejects(adminRouter.createCaller({ ...context, session: null }).users.list(), { code: 'UNAUTHORIZED' })
    await assert.rejects(adminRouter.createCaller(context).users.list(), { code: 'FORBIDDEN' })
    await database.query('UPDATE users SET role = $1 WHERE id = $2', ['SUPERUSER', administrator.user.id])
    const adminClient = adminRouter.createCaller(context)
    await assert.rejects(
      adminRouter
        .createCaller({ ...context, session: target })
        .users.create({ email: 'denied-create@example.invalid', firstName: 'Denied', lastName: 'User' }),
      { code: 'FORBIDDEN' }
    )
    const createdUser = await adminClient.users.create({
      email: 'Created-User@example.invalid',
      firstName: 'Created',
      lastName: 'User'
    })
    const createdDetails = await adminClient.users.details({ id: createdUser.id })
    assert.equal(createdDetails.user.email, 'created-user@example.invalid')
    assert.equal(createdDetails.user.role, 'USER')
    assert.equal(createdDetails.user.emailVerified, false)
    assert.equal(createdDetails.user.locked, false)
    assert.equal(createdDetails.sessions.length, 0)
    await assert.rejects(
      adminClient.users.create({ email: 'created-user@example.invalid', firstName: 'Duplicate', lastName: 'User' }),
      { code: 'CONFLICT' }
    )
    await assert.rejects(adminClient.users.create({ email: 'invalid', firstName: 'Bad', lastName: 'User' }), {
      code: 'BAD_REQUEST'
    })
    const firstLogin = await request('/sign-in/email-otp', {
      email: 'created-user@example.invalid',
      otp: await sendCode('created-user@example.invalid')
    })
    assert.equal(firstLogin.status, 200)
    assert.equal(userResponse.parse(await firstLogin.json()).user.emailVerified, true)
    await adminClient.users.delete({ id: createdUser.id })
    assert.ok((await adminClient.users.list()).some((user) => user.id === target.user.id))
    await adminClient.users.update({ firstName: 'Updated', id: target.user.id, lastName: 'User', role: 'SUPERUSER' })
    assert.equal(
      (await database.query('SELECT role FROM users WHERE id = $1', [target.user.id])).rows[0].role,
      'SUPERUSER'
    )
    assert.equal((await database.query('SELECT id FROM sessions WHERE "userId" = $1', [target.user.id])).rowCount, 0)
    await assert.rejects(
      adminClient.users.update({ firstName: 'Admin', id: administrator.user.id, lastName: 'Test', role: 'USER' }),
      { code: 'FORBIDDEN' }
    )
    await assert.rejects(adminClient.users.delete({ id: administrator.user.id }), { code: 'FORBIDDEN' })
    await assert.rejects(
      adminClient.users.update({ firstName: '', id: target.user.id, lastName: 'User', role: 'USER' }),
      { code: 'BAD_REQUEST' }
    )
    await database.query('INSERT INTO projects (id, name, "createdById") VALUES ($1, $2, $3)', [
      randomUUID(),
      'Admin deletion guard',
      target.user.id
    ])
    await assert.rejects(adminClient.users.delete({ id: target.user.id }), { code: 'CONFLICT' })
    await adminClient.users.revokeSessions({ id: target.user.id })
    await database.query('DELETE FROM projects WHERE "createdById" = $1', [target.user.id])
    await adminClient.users.delete({ id: target.user.id })
    assert.equal((await database.query('SELECT id FROM users WHERE id = $1', [target.user.id])).rowCount, 0)
    await database.query('UPDATE users SET role = $1 WHERE id = $2', ['USER', administrator.user.id])
    await assert.rejects(adminClient.users.list(), { code: 'FORBIDDEN' })
  })

  it('administers email, locks, metadata and passkeys without exposing credentials', async () => {
    async function actor(email: string) {
      const response = await request('/sign-in/email-otp', {
        email,
        firstName: 'Metadata',
        lastName: 'Test',
        name: 'Metadata Test',
        otp: await sendCode(email)
      })
      assert.equal(response.status, 200)
      const session = await auth.api.getSession({ headers: new Headers({ cookie: cookieFrom(response) }) })
      assert.ok(session)
      return session
    }
    const administrator = await actor('metadata-admin@example.invalid')
    const target = await actor('metadata-user@example.invalid')
    await database.query('UPDATE users SET role = $1 WHERE id = $2', ['SUPERUSER', administrator.user.id])
    const { adminRouter } = await import('../../trpc/admin')
    const { projectRouter: projectsRouter } = await import('../project/project.route')
    type Context = Awaited<ReturnType<typeof createContext>>
    const context = { database, req: {}, res: {}, session: administrator } as Context
    const client = adminRouter.createCaller(context)
    const fields = { firstName: 'Metadata', id: target.user.id, lastName: 'Test', role: 'USER' as const }
    const passkeyId = randomUUID()
    await database.query(
      'INSERT INTO passkeys (id, "userId", "publicKey", "credentialID", counter, "deviceType", "backedUp") VALUES ($1, $2, $3, $4, 0, $5, false)',
      [passkeyId, target.user.id, 'hidden-public-key', randomUUID(), 'singleDevice']
    )
    const details = await client.users.details({ id: target.user.id })
    assert.equal(details.user.email, target.user.email)
    assert.equal(details.passkeys.length, 1)
    assert.ok(details.sessions.length > 0)
    assert.equal('token' in details.sessions[0]!, false)
    assert.equal('publicKey' in details.passkeys[0]!, false)
    await assert.rejects(
      adminRouter.createCaller({ ...context, session: target }).users.details({ id: target.user.id }),
      { code: 'FORBIDDEN' }
    )
    await assert.rejects(client.users.deletePasskey({ id: administrator.user.id, passkeyId }), { code: 'NOT_FOUND' })
    await client.users.deletePasskey({ id: target.user.id, passkeyId })
    assert.equal((await client.users.details({ id: target.user.id })).passkeys.length, 0)
    await assert.rejects(client.users.update({ ...fields, email: administrator.user.email }), { code: 'CONFLICT' })
    await client.users.update({ ...fields, email: 'changed-metadata@example.invalid' })
    const changed = await client.users.details({ id: target.user.id })
    assert.equal(changed.user.emailVerified, false)
    assert.equal(changed.user.email, 'changed-metadata@example.invalid')
    assert.equal(changed.sessions.length, 0)
    const code = await sendCode(changed.user.email)
    await client.users.update({ ...fields, locked: true })
    assert.equal((await request('/sign-in/email-otp', { email: changed.user.email, otp: code })).status, 403)
    assert.equal(
      (await request('/email-otp/send-verification-otp', { email: changed.user.email, type: 'sign-in' })).status,
      403
    )
    await assert.rejects((await auth.$context).internalAdapter.createSession(target.user.id))
    await assert.rejects(projectsRouter.createCaller({ ...context, session: target }).list(), { code: 'FORBIDDEN' })
    await assert.rejects(
      client.users.update({
        firstName: 'Admin',
        id: administrator.user.id,
        lastName: 'Test',
        locked: true,
        role: 'SUPERUSER'
      }),
      { code: 'FORBIDDEN' }
    )
    await client.users.update({ ...fields, locked: false })
    assert.equal((await client.users.details({ id: target.user.id })).user.locked, false)
    await sendCode(changed.user.email)
  })

  it('requires a fresh session to delete passkeys and enforces ownership', async () => {
    const email = 'passkey-owner@example.invalid'
    const code = await sendCode(email)
    const login = await request('/sign-in/email-otp', {
      email,
      firstName: 'Ada',
      lastName: 'Lovelace',
      name: 'Ada Lovelace',
      otp: code
    })
    assert.equal(login.status, 200)
    const { user } = userResponse.parse(await login.json())
    const cookie = cookieFrom(login)
    const id = randomUUID()
    await database.query(
      'INSERT INTO "passkeys" ("id", "userId", "publicKey", "credentialID", "counter", "deviceType", "backedUp") VALUES ($1, $2, $3, $4, 0, $5, false)',
      [id, user.id, 'test-public-key', randomUUID(), 'singleDevice']
    )
    assert.equal((await request('/passkey/delete-passkey', { id })).status, 401)
    const otherEmail = 'other-owner@example.invalid'
    const otherCode = await sendCode(otherEmail)
    const otherLogin = await request('/sign-in/email-otp', {
      email: otherEmail,
      firstName: 'Grace',
      lastName: 'Hopper',
      name: 'Grace Hopper',
      otp: otherCode
    })
    assert.equal(otherLogin.status, 200)
    assert.equal((await request('/passkey/delete-passkey', { id }, cookieFrom(otherLogin))).status, 401)
    assert.equal((await request('/passkey/update-passkey', { id, name: 'Stolen' }, cookieFrom(otherLogin))).status, 401)
    await database.query('UPDATE "sessions" SET "createdAt" = $1 WHERE "userId" = $2', [
      new Date(Date.now() - 61 * 60 * 1000),
      user.id
    ])
    const stale = await request('/passkey/delete-passkey', { id }, cookie)
    assert.equal(stale.status, 403)
    assert.equal(z.object({ code: z.string() }).parse(await stale.json()).code, 'SESSION_NOT_FRESH')
    assert.equal((await database.query('SELECT "id" FROM "passkeys" WHERE "id" = $1', [id])).rowCount, 1)
    await database.query('UPDATE "sessions" SET "createdAt" = $1 WHERE "userId" = $2', [new Date(), user.id])
    assert.equal((await request('/passkey/delete-passkey', { id }, cookie)).status, 200)
  })

  it('rejects signed passkey assertions without user verification and prevents replay', async () => {
    const email = 'assertion-owner@example.invalid'
    const login = await request('/sign-in/email-otp', {
      email,
      firstName: 'Ada',
      lastName: 'Lovelace',
      name: 'Ada Lovelace',
      otp: await sendCode(email)
    })
    assert.equal(login.status, 200)
    const { user } = userResponse.parse(await login.json())
    const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' })
    const jwk = publicKey.export({ format: 'jwk' })
    const coseKey = isoCBOR.encode(
      new Map<number, Buffer | number>([
        [-1, 1],
        [-2, Buffer.from(jwk.x!, 'base64url')],
        [-3, Buffer.from(jwk.y!, 'base64url')],
        [1, 2],
        [3, -7]
      ])
    )
    const credentialID = randomBytes(32).toString('base64url')
    await database.query(
      'INSERT INTO "passkeys" ("id", "userId", "publicKey", "credentialID", "counter", "deviceType", "backedUp") VALUES ($1, $2, $3, $4, 0, $5, false)',
      [randomUUID(), user.id, Buffer.from(coseKey).toString('base64url'), credentialID, 'singleDevice']
    )

    async function assertion(userVerified: boolean) {
      const challengeResponse = await request('/passkey/generate-authenticate-options')
      assert.equal(challengeResponse.status, 200)
      const { challenge, userVerification } = z
        .object({ challenge: z.string(), userVerification: z.string() })
        .parse(await challengeResponse.json())
      assert.equal(userVerification, 'required')
      const clientData = Buffer.from(
        JSON.stringify({ challenge, origin: 'http://localhost:3000', type: 'webauthn.get' })
      )
      const counter = Buffer.alloc(4)
      counter.writeUInt32BE(1)
      const authenticatorData = Buffer.concat([
        createHash('sha256').update('localhost').digest(),
        Buffer.from([userVerified ? 0x05 : 0x01]),
        counter
      ])
      const signature = sign(
        'sha256',
        Buffer.concat([authenticatorData, createHash('sha256').update(clientData).digest()]),
        privateKey
      )
      return {
        body: {
          response: {
            clientExtensionResults: {},
            id: credentialID,
            rawId: credentialID,
            response: {
              authenticatorData: authenticatorData.toString('base64url'),
              clientDataJSON: clientData.toString('base64url'),
              signature: signature.toString('base64url'),
              userHandle: Buffer.from(user.id).toString('base64url')
            },
            type: 'public-key'
          }
        },
        cookie: cookieFrom(challengeResponse)
      }
    }

    const unverified = await assertion(false)
    const rejected = await request('/passkey/verify-authentication', unverified.body, unverified.cookie)
    assert.equal(rejected.status, 401)
    assert.ok(!rejected.headers.getSetCookie().some((cookie) => cookie.includes('session_token=')))
    assert.equal(
      (await database.query('SELECT "counter" FROM "passkeys" WHERE "credentialID" = $1', [credentialID])).rows[0]
        .counter,
      0
    )
    const verified = await assertion(true)
    const accepted = await request('/passkey/verify-authentication', verified.body, verified.cookie)
    assert.equal(accepted.status, 200)
    assert.equal(userResponse.parse(await accepted.json()).user.id, user.id)
    assert.equal((await request('/passkey/verify-authentication', verified.body, verified.cookie)).status, 400)
  })

  it('requires HTTPS in production and sets secure session cookies', async () => {
    assert.throws(
      () =>
        validateAuthTransport({
          allowedOrigins: ['http://app.example.invalid'],
          appURL: 'https://app.example.invalid',
          baseURL: 'https://api.example.invalid',
          production: true
        }),
      /HTTPS/
    )
    assert.throws(
      () =>
        createAuth({
          appURL: 'https://app.example.invalid',
          baseURL: 'http://api.example.invalid',
          database,
          production: true,
          rateLimiter: createAuthRateLimiter(redis, redisPrefix),
          secret: randomUUID() + randomUUID(),
          async sendCode() {}
        }),
      /HTTPS/
    )
    const secureAuth = createAuth({
      appURL: 'https://app.example.invalid',
      baseURL: 'https://api.example.invalid',
      database,
      production: true,
      rateLimitEnabled: false,
      rateLimiter: createAuthRateLimiter(redis, redisPrefix),
      secret: randomUUID() + randomUUID(),
      async sendCode(email, code) {
        mailbox.set(email, code)
      }
    })
    async function secureRequest(path: string, body: Record<string, unknown>) {
      return secureAuth.handler(
        new Request(`https://api.example.invalid/api/auth${path}`, {
          body: JSON.stringify(body),
          headers: { 'content-type': 'application/json', origin: 'https://app.example.invalid' },
          method: 'POST'
        })
      )
    }
    const email = 'secure-cookie@example.invalid'
    assert.equal((await secureRequest('/email-otp/send-verification-otp', { email, type: 'sign-in' })).status, 200)
    const login = await secureRequest('/sign-in/email-otp', {
      email,
      firstName: 'Ada',
      lastName: 'Lovelace',
      name: 'Ada Lovelace',
      otp: mailbox.get(email)
    })
    assert.equal(login.status, 200)
    const sessionCookie = login.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith('__Secure-better-auth.session_token='))
    assert.ok(sessionCookie)
    assert.match(sessionCookie, /; Secure/i)
    assert.match(sessionCookie, /; HttpOnly/i)
    assert.match(sessionCookie, /; SameSite=Lax/i)
  })

  it('rate limits email delivery and sign-in across different IP addresses', async () => {
    const limiter = createAuthRateLimiter(redis, `${redisPrefix}email:`)
    const settings = {
      appURL: 'http://localhost:3000',
      baseURL: 'http://localhost:4000',
      database,
      rateLimiter: limiter,
      secret: randomUUID() + randomUUID(),
      async sendCode() {}
    }
    const instances = [createAuth(settings), createAuth(settings)]
    for (const [path, max] of [
      ['/email-otp/send-verification-otp', 3],
      ['/sign-in/email-otp', 5]
    ] as const) {
      for (let attempt = 0; attempt <= max; attempt += 1) {
        const response = await instances[attempt % 2]!.handler(
          new Request(`http://localhost:4000/api/auth${path}`, {
            body: JSON.stringify({
              email: path === '/sign-in/email-otp' ? 'signin-limit@example.invalid' : 'shared-limit@example.invalid',
              otp: '000000',
              type: 'sign-in'
            }),
            headers: {
              'content-type': 'application/json',
              origin: 'http://localhost:3000',
              'x-auth-client-ip': `192.0.2.${attempt + 1}`
            },
            method: 'POST'
          })
        )
        assert.equal(response.status, attempt < max ? (path === '/sign-in/email-otp' ? 400 : 200) : 429)
        if (attempt === max) assert.equal(response.headers.get('Retry-After'), '60')
      }
    }
  })

  it('rejects untrusted origins and unauthenticated passkey enrollment', async () => {
    const untrusted = await auth.handler(
      new Request('http://localhost:4000/api/auth/email-otp/send-verification-otp', {
        body: JSON.stringify({ email: 'attacker@example.invalid', type: 'sign-in' }),
        headers: { 'content-type': 'application/json', origin: 'https://untrusted.invalid' },
        method: 'POST'
      })
    )
    assert.equal(untrusted.status, 403)
    assert.equal((await request('/passkey/generate-register-options')).status, 401)
  })

  it('rate limits repeated code delivery requests', async () => {
    const limitedAuth = createAuth({
      appURL: 'http://localhost:3000',
      baseURL: 'http://localhost:4000',
      database,
      rateLimiter: createAuthRateLimiter(redis, `${redisPrefix}delivery:`),
      secret: randomUUID() + randomUUID(),
      async sendCode() {}
    })
    for (let attempt = 0; attempt < 4; attempt += 1) {
      const response = await limitedAuth.handler(
        new Request('http://localhost:4000/api/auth/email-otp/send-verification-otp', {
          body: JSON.stringify({ email: 'limited@example.invalid', type: 'sign-in' }),
          headers: {
            'content-type': 'application/json',
            origin: 'http://localhost:3000',
            'x-auth-client-ip': '127.0.0.1'
          },
          method: 'POST'
        })
      )
      assert.equal(response.status, attempt < 3 ? 200 : 429)
    }
  })
})

describe('shared Redis rate limits', () => {
  it('parses comma-separated configuration without hiding empty entries', () => {
    assert.deepEqual(parseCommaSeparated(' first, , second, '), ['first', '', 'second', ''])
    assert.deepEqual(parseCommaSeparated(''), [''])
    assert.deepEqual(parseCommaSeparated(' , ').filter(Boolean), [])
  })

  it('uses the configured window and remaining expiry from RedisStore', async () => {
    const limiter = createAuthRateLimiter(redis, redisPrefix)
    const key = randomUUID()
    const short = await limiter.consume(`short:${key}`, { max: 1, window: 2 })
    const long = await limiter.consume(`long:${key}`, { max: 1, window: 60 })
    assert.equal(short.allowed, true)
    assert.ok(short.retryAfter && short.retryAfter <= 2)
    assert.equal(long.allowed, true)
    assert.ok(long.retryAfter && long.retryAfter <= 60)
    assert.ok((await redis.pTTL(`${redisPrefix}short:${key}`)) <= 2000)
    assert.ok((await redis.pTTL(`${redisPrefix}long:${key}`)) > 30_000)
    await redis.pExpire(`${redisPrefix}long:${key}`, 2000)
    const blocked = await limiter.consume(`long:${key}`, { max: 1, window: 60 })
    assert.equal(blocked.allowed, false)
    assert.ok(blocked.retryAfter && blocked.retryAfter <= 2)
  })

  it('requires Redis configuration in development, test, and production', () => {
    for (const environment of ['development', 'test', 'production']) {
      const variables: NodeJS.ProcessEnv = {
        ...process.env,
        ALLOWED_ORIGINS: 'https://app.example.invalid',
        APP_URL: 'https://app.example.invalid',
        AUTH_URL: 'https://api.example.invalid',
        NODE_ENV: environment
      }
      delete variables.REDIS_URL
      const result = spawnSync(
        process.execPath,
        ['--import', 'tsx', '--input-type=module', '--eval', 'await import("./src/env.ts")'],
        { encoding: 'utf8', env: variables }
      )
      assert.notEqual(result.status, 0, `${environment} must reject missing Redis`)
      assert.match(result.stderr, /REDIS_URL/)
    }
  })

  it('atomically limits concurrent consumers across connections and expires keys', async () => {
    const first: RedisClientType = createRedisClient(redisURL)
    const second: RedisClientType = createRedisClient(redisURL)
    const key = `test:${randomUUID()}`
    try {
      await Promise.all([first.connect(), second.connect()])
      const limiters = [createAuthRateLimiter(first, redisPrefix), createAuthRateLimiter(second, redisPrefix)]
      const results = await Promise.all(
        Array.from({ length: 20 }, (_, index) => limiters[index % 2]!.consume(key, { max: 3, window: 60 }))
      )
      assert.equal(results.filter((result) => result.allowed).length, 3)
      assert.ok((await first.ttl(`${redisPrefix}${key}`)) > 0)
      await first.expire(`${redisPrefix}${key}`, 0)
      assert.equal(await first.exists(`${redisPrefix}${key}`), 0)
      assert.equal((await limiters[1]!.consume(key, { max: 3, window: 60 })).allowed, true)
      await second.quit()
      await assert.rejects(limiters[1]!.consume(key, { max: 3, window: 60 }))
    } finally {
      if (first.isOpen) {
        await first.del(`${redisPrefix}${key}`)
        await first.quit()
      }
      if (second.isOpen) await second.quit()
    }
  })
})
