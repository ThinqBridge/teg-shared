# Feed and Article Extraction API

The stateless service reads RSS/Atom feeds and extracts article text and metadata
with newspaper4k. It does not connect to PostgreSQL, Redis, or Temporal. The API
owns Temporal workflows and all Prisma database writes.

## Run

```sh
uv sync
doppler run -- uv run service
```

The Flask application factory is in `src/app`; parsing and extraction live under
`src/feed` and `src/article`. `PORT` defaults to `8000` when unset; the local
development script explicitly uses `8000`, matching the API's default `SERVICE_URL`.
Do not use port `6000`: Node's Fetch implementation blocks it as an unsafe port.

Set `ALLOWED_ORIGINS` in the service's Doppler config to a comma-separated list of exact browser origins. For local development:

```sh
doppler secrets set ALLOWED_ORIGINS='http://localhost:3000,http://localhost:3001' --project service-thinqbridge --config dev
```

Use the deployed frontend's exact origin in each deployment config; do not use `*`. If unset, browser cross-origin requests are not allowed. Credentials are disabled and only `GET` is permitted cross-origin.

## Endpoints

- `GET /health` checks service availability.
- `GET /feeds/parse?url=https%3A%2F%2Fexample.org%2Frss` fetches and parses an RSS or Atom feed.
- `GET /articles/extract?url=https%3A%2F%2Fexample.org%2Farticle`
  fetches an article and extracts its title, text, SHA-256 content hash, description,
  author, publication, language, image URL, and publication date.

Each endpoint is also available with the `/service` prefix for the shared Vercel domain.

Feed URLs must use HTTP or HTTPS and resolve only to public IP addresses. Up to
five redirects are followed, with each destination validated. Requests time out
after 10 seconds, and responses are limited to 2 MB. Relative entry URLs are
resolved against the final feed URL.

The parse response includes `title`, `description`, `link`, `updated`, and an `entries` array with `id`, `title`, `link`, `published`, and `summary` fields.

Article responses are limited to 5 MB. HTTP redirects are limited to five hops,
with each destination checked for public addresses. Newspaper4k parses only the
downloaded HTML; image downloads, meta-refresh, and read-more fetching are disabled.
Empty/non-article pages return an explicit 422 response. NLP and automatic
summarisation are not enabled, so no NLTK data download is required.

## Test

```sh
uv run pytest
```
