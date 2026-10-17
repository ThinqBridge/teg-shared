export function validateAuthTransport(options: {
  allowedOrigins?: string[]
  appURL: string
  baseURL: string
  production: boolean
}) {
  if (!options.production) return
  const urls = [options.appURL, options.baseURL, ...(options.allowedOrigins ?? [])]
  if (urls.some((url) => new URL(url).protocol !== 'https:')) {
    throw new Error('APP_URL, AUTH_URL, and ALLOWED_ORIGINS must use HTTPS in production.')
  }
}
