# Feed Reader API

The service reads RSS and Atom feeds and returns normalized feed metadata and entries.

## Run

```sh
uv sync
doppler run -- uv run service
```

The Flask application factory is in `src/app`; feature routers and feed parsing live under `src/feed`. `PORT` controls the listening port and defaults to `8000` when unset. The current Doppler dev config sets `PORT=5000`, so the local API listens on `http://localhost:5000`.

Set `CORS_ALLOWED_ORIGINS` in the service's Doppler config to a comma-separated list of exact browser origins. For local development:

```sh
doppler secrets set CORS_ALLOWED_ORIGINS='http://localhost:3000,http://localhost:3001' --project service-thinqbridge --config dev
```

Use the deployed frontend's exact origin in each deployment config; do not use `*`. If unset, browser cross-origin requests are not allowed. Credentials are disabled and only `GET` is permitted cross-origin.

## Endpoints

- `GET /health` checks service availability.
- `GET /feeds/parse?url=https%3A%2F%2Fexample.org%2Frss` fetches and parses an RSS or Atom feed.

Feed URLs must use HTTP or HTTPS and resolve only to public IP addresses. Redirects are not followed, requests time out after 10 seconds, and responses are limited to 2 MB.

The parse response includes `title`, `description`, `link`, `updated`, and an `entries` array with `id`, `title`, `link`, `published`, and `summary` fields.

## Test

```sh
uv run pytest
```
