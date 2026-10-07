import { getMigrations } from 'better-auth/db/migration'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { after, before, describe, it } from 'node:test'
import { Pool } from 'pg'
import { z } from 'zod'

import type { createContext } from '../trpc'

import { createAuth } from './config'

const databaseURL = process.env.TEST_DATABASE_URL ?? process.env.DATABASE_URL
const schema = `auth_test_${randomUUID().replaceAll('-', '')}`
const mailbox = new Map<string, string>()
let admin: Pool
let database: Pool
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

describe('passwordless authentication', { skip: !databaseURL }, () => {
  before(async () => {
    admin = new Pool({ connectionString: databaseURL })
    await admin.query(`CREATE SCHEMA "${schema}"`)
    database = new Pool({ connectionString: databaseURL, options: `-c search_path=${schema}` })
    auth = createAuth({
      appURL: 'http://localhost:3000',
      baseURL: 'http://localhost:4000',
      database,
      rateLimitEnabled: false,
      secret: randomUUID() + randomUUID(),
      async sendCode(email, code) {
        mailbox.set(email, code)
      }
    })
    const migration = await getMigrations(auth.options)
    await migration.runMigrations()
  })

  after(async () => {
    await routerDatabase?.end()
    await database?.end()
    if (admin) {
      await admin.query(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`)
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
      'SELECT "value" FROM "Verification" WHERE "identifier" = $1',
      [`sign-in-otp-${email}`]
    )
    assert.equal(stored.rowCount, 1)
    assert.ok(!stored.rows[0]?.value.includes(code))
    const response = await request('/sign-in/email-otp', { email, otp: code })
    assert.equal(response.status, 400)
    const users = await database.query('SELECT "id" FROM "User" WHERE "email" = $1', [email])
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
    const isolatedURL = new URL(databaseURL!)
    isolatedURL.searchParams.set('options', `-c search_path=${schema}`)
    process.env.DATABASE_URL = isolatedURL.toString()
    process.env.PORT ??= '4000'
    const { appRouter } = await import('../trpc/router')
    routerDatabase = (await import('../auth')).authDatabase
    type Context = Awaited<ReturnType<typeof createContext>>
    const authenticated = await auth.api.getSession({ headers: new Headers({ cookie }) })
    assert.ok(authenticated)
    const context = { req: {}, res: {}, session: authenticated } as Context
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
    await database.query('UPDATE "Session" SET "expiresAt" = $1 WHERE "userId" = $2', [new Date(0), loggedIn.user.id])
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
    await database.query('UPDATE "Verification" SET "expiresAt" = $1 WHERE "identifier" = $2', [
      new Date(0),
      `sign-in-otp-${expiredEmail}`
    ])
    assert.equal((await request('/sign-in/email-otp', { email: expiredEmail, otp: expiredCode })).status, 400)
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
