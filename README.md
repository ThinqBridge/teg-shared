# ThinqBridge

## Local development with Nx

Install the Node workspaces and sync the Python service:

```sh
npm install
cd service && uv sync && cd ..
```

The root npm overrides patch transitive dependencies pinned by the Prisma and Nx
tooling; review them when upgrading those tools.

Configure Doppler for each project as described below, and install the Temporal
CLI. From the repository root, start the app, API, service, Temporal server, and
worker together:

```sh
npm run dev
```

The existing `npm run dev:app`, `dev:api`, `dev:service`, `dev:temporal`, and
`dev:worker` scripts start individual tasks. The worker waits for Temporal to
be healthy. The app and service development scripts free ports 3000 and 8000,
respectively, before starting.

Run individual checks with Nx, for example:

```sh
npx nx run api:build
npx nx run api:typecheck
npx nx run app:lint
npx nx run service:test
```

For authentication tests, run this from `api` to use its database and Redis
configuration:

```sh
doppler run -- ../node_modules/.bin/nx run api:test
```

`npx nx show projects` lists projects. The app depends on API types, so API
changes also affect the app. The API build is cached locally; dev servers,
environment-sensitive app builds, and database-dependent tests are not cached.
The existing commands in each project continue to work without Nx.

## Authentication

Better Auth handles email-code login, passkeys, and database-backed sessions.
Registration collects first name, last name, and email, then verifies a six-digit
code before creating an account. Existing users can sign in by email code or by
a previously registered passkey. The dashboard is protected by a server-side
tRPC session check. Profile names and passkeys can be managed under Dashboard >
Settings, accessible from the account menu at the bottom of the left navigation.

Configure these values directly in the API's Doppler project (`api-thinqbridge`,
config `dev`):

| Variable          | Development value or requirement                                              |
| ----------------- | ----------------------------------------------------------------------------- |
| `DATABASE_URL`    | PostgreSQL connection URL                                                     |
| `PORT`            | `4000`                                                                        |
| `AUTH_URL`        | `http://localhost:4000` (API origin)                                          |
| `APP_URL`         | `http://localhost:3000` (web app origin)                                      |
| `ALLOWED_ORIGINS` | `http://localhost:3000`                                                       |
| `AUTH_SECRET`     | A stable, cryptographically random secret of at least 32 characters           |
| `COOKIE_SECRET`   | Existing cookie-parser secret                                                 |
| `RESEND_API_KEY`  | Resend API key                                                                |
| `EMAIL_FROM`      | A sender on a verified Resend domain, e.g. `ThinqBridge <signin@example.com>` |

In the app's Doppler project (`app-thinqbridge`, config `dev`), set
`VITE_API_URL=http://localhost:4000`. Never put email credentials or `AUTH_SECRET`
in a `VITE_` variable. Missing email settings fail closed with a service-unavailable
response; login codes are never returned to the browser or written to logs.

The auth models are in [api/src/prisma/contracts/user.prisma](api/src/prisma/contracts/user.prisma).
The authentication migration replaces the former **test User table and deletes
its rows**, creates User/Session/Account/Verification/Passkey storage, and leaves
Project unchanged. It has already been applied to the configured local database.
For other databases:

```sh
cd api
npm run prisma:generate
npm run prisma:migrate
```

For an empty database, use `npm run prisma:init`. Do not run Better Auth's
separate migration CLI: Prisma owns the schema and its migration history.

Login codes are hashed, expire after five minutes, and allow three verification
attempts. Code delivery and verification are rate limited. Sessions use HttpOnly
cookies, expire after seven days, and are revoked at logout. Passkey registration
requires a session, and assertions require user verification.

Production must use HTTPS and a stable `AUTH_SECRET`. Host the web app and API
on the same site (for example, `app.example.com` and `api.example.com`) or proxy
the API behind the web app so SameSite cookies can be sent. Set `APP_URL` to the
web origin used for WebAuthn; changing its hostname changes the passkey RP ID.
If deployed behind a proxy, configure Express's trusted proxy setting for the
specific proxy so rate limiting can identify client IPs safely.

## tRPC

The Express API exposes tRPC at `/api/trpc` (and `/trpc` for existing clients).
The React app uses tRPC v11's
TanStack Query integration and imports `AppRouter` as a type only, so server
code is not bundled into the browser.

Install the Node workspace dependencies from the repository root:

```sh
npm install
```

Configure the existing Doppler environments:

- API: `PORT` (for example, `4000`), `ALLOWED_ORIGINS=http://localhost:3000`,
  `COOKIE_SECRET`, and `DATABASE_URL`.
- App: `VITE_API_URL=http://localhost:4000` (the API base URL, without `/trpc`).

Run each command in a separate terminal:

```sh
npm --prefix api run dev
npm --prefix app run dev
```

Open http://localhost:3000 to sign in or create an account.

## Vercel Deployment

The root `vercel.json` defines the app, API, and Python service in one Vercel
project. The Node projects share the root npm workspace and lockfile, so the
app's API type imports are available before its build. The app builds to `dist`,
while the API and Python service run as Vercel Functions. Vercel bundles the API
from its TypeScript entrypoint; `npm start` uses the locally built ES module.

For `app.thinqbridge.com`, configure:

- `VITE_API_URL`, `APP_URL`, and `AUTH_URL`: `https://app.thinqbridge.com`
  (the origin, without `/api`).
- `ALLOWED_ORIGINS` for the API and service: `https://app.thinqbridge.com`.
- `SERVICE_URL`: `https://app.thinqbridge.com/service`, including in the
  separate Temporal worker's environment.

The API health endpoint is `/api/health`; tRPC is at `/api/trpc` and
authentication at `/api/auth`. The public Python service exposes
`/service/health`, `/service/feeds/parse`, and `/service/articles/extract`.
These service endpoints are not authenticated.

Also configure `PORT`, `AUTH_SECRET`, `COOKIE_SECRET`, `DATABASE_URL`, and
`REDIS_URL`; configure `RESEND_API_KEY` and `EMAIL_FROM` if email login is enabled.

On Vercel, the API trusts one proxy hop and uses Vercel's `X-Forwarded-For`
client IP for rate limits. Leave `TRUSTED_PROXIES` unset unless you have
configured and verified a different trusted proxy topology.

Enable Vercel system environment variables and set the production `DATABASE_URL`
to the production database. After building the API, production deployments run
`prisma db migrate --no-interactive` against that database. Preview deployments
do not migrate. A missing target environment or production database URL, or a
failed migration, fails the build.

Migrations run during the build, before the deployment is live. A later build
failure or rollback does not undo them, so use backwards-compatible migrations
and coordinate concurrent production deployments.

The Temporal worker is a continuously polling process and is not hosted by these
Vercel Functions. Deploy it on a worker-capable host and configure it
with the API's Temporal settings and the same database/service connectivity.

Add procedures to [api/src/trpc/router.ts](api/src/trpc/router.ts), using `router`,
`publicProcedure`, and `protectedProcedure` from [api/src/trpc/index.ts](api/src/trpc/index.ts).
The procedure context includes Express requests/responses and the validated
session. Use `protectedProcedure` for authenticated data.

Use typed queries in React:

```tsx
const trpc = useTRPC();
const health = useQuery(trpc.health.queryOptions());
```

The `useTRPC` hook comes from [app/src/trpc/index.ts](app/src/trpc/index.ts); `useQuery`
comes from `@tanstack/react-query`. The providers are configured in
[app/src/trpc/Providers.tsx](app/src/trpc/Providers.tsx). For mutations, use
`useMutation(trpc.yourProcedure.mutationOptions())`.

The API uses the PostgreSQL adapter rather than Better Auth's Prisma adapter,
which does not yet support this repository's Prisma 8 prerelease. The root
`.npmrc` ignores the unused optional Prisma peer; `temporal-polyfill` is declared
explicitly so Prisma's runtime peer remains available.

## Verification

```sh
npm --prefix api run typecheck
npm --prefix api run build
npm --prefix app run lint
npm --prefix app run build
cd api
doppler run -- npm test
```

Authentication tests create and remove a uniquely named PostgreSQL schema. They
never send real email or change application tables. Set `TEST_DATABASE_URL` to
use a separate test database; otherwise the API's `DATABASE_URL` is used with
isolated test tables. The test database role needs schema creation permission.
Without either URL, the integration suite is skipped.
