# teg-shared

## tRPC

The Express API exposes tRPC at `/trpc`. The React app uses tRPC v11's
TanStack Query integration and imports `AppRouter` as a type only, so server
code is not bundled into the browser.

Install dependencies in both packages:

```sh
npm --prefix api install
npm --prefix app install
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

Open http://localhost:3000. The app calls the `health` procedure and displays
the API status, with loading and error states.

Add procedures to [api/src/router.ts](api/src/router.ts), using `router` and
`publicProcedure` from [api/src/trpc.ts](api/src/trpc.ts). Express requests and
responses are available through the procedure context. Procedures are public;
add authentication middleware before exposing protected data.

Use typed queries in React:

```tsx
const trpc = useTRPC();
const health = useQuery(trpc.health.queryOptions());
```

The `useTRPC` hook comes from [app/src/trpc.ts](app/src/trpc.ts); `useQuery`
comes from `@tanstack/react-query`. The providers are configured in
[app/src/Providers.tsx](app/src/Providers.tsx). For mutations, use
`useMutation(trpc.yourProcedure.mutationOptions())`.

## Verification

```sh
npm --prefix api run typecheck
npm --prefix api run build
npm --prefix app run lint
npm --prefix app run build
```
