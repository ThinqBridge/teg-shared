import { ipKeyGenerator } from 'express-rate-limit'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { once } from 'node:events'
import { test } from 'node:test'

const redisURL = process.env.TEST_REDIS_URL ?? process.env.REDIS_URL
assert.ok(redisURL, 'TEST_REDIS_URL or REDIS_URL is required for rate limit tests.')

process.env.ALLOWED_ORIGINS = 'https://app.example.com'
process.env.APP_URL = 'https://app.example.com'
process.env.AUTH_SECRET = 'test-secret-with-at-least-32-characters'
process.env.AUTH_URL = 'https://app.example.com'
process.env.COOKIE_SECRET = 'test-cookie-secret'
process.env.DATABASE_URL = 'postgresql://test:test@localhost:5432/test'
process.env.MODEL_ACCESS_KEY = 'test'
process.env.NODE_ENV = 'test'
process.env.PORT = '4000'
process.env.REDIS_URL = redisURL
process.env.VERCEL = '1'
delete process.env.TRUSTED_PROXIES

const { default: app } = await import('./index.mts')
const { rateLimitRedis } = await import('./rate-limit')

test('Vercel rate limits use the last X-Forwarded-For address and group IPv6 subnets', async () => {
  const subnet = randomBytes(2).toString('hex')
  const first = `2001:db8:${subnet}:1200::1`
  const sameSubnet = `2001:db8:${subnet}:1200::2`
  const other = `2001:db8:${subnet}:1300::1`
  const server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const errors: unknown[] = []
  const originalError = console.error
  console.error = (...args: unknown[]) => {
    errors.push(...args)
    originalError(...args)
  }

  try {
    const address = server.address()
    assert.ok(address && typeof address !== 'string')
    for (const [ip, remaining] of [[first, '99'], [sameSubnet, '98'], [other, '99']] as const) {
      const response = await fetch(`http://127.0.0.1:${address.port}/api/health`, {
        headers: { forwarded: 'for=203.0.113.1', 'x-forwarded-for': `198.51.100.1, ${ip}` }
      })
      assert.equal(response.status, 200)
      assert.equal(response.headers.get('ratelimit-remaining'), remaining)
    }
    assert.ok(!errors.some((error) => error instanceof Error && 'code' in error && error.code === 'ERR_ERL_FORWARDED_HEADER'))
  } finally {
    console.error = originalError
    await new Promise<void>((resolve, reject) => server.close((error) => error ? reject(error) : resolve()))
    await rateLimitRedis.del([`thinqBridge:api:${ipKeyGenerator(first)}`, `thinqBridge:api:${ipKeyGenerator(other)}`])
    await rateLimitRedis.quit()
  }
})
