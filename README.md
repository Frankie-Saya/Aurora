# Aurora Platform

Aurora is a portfolio project for a containerized, full-stack workspace. The current vertical slice includes a Bun and Hono API, PostgreSQL persistence, Redis-backed refresh sessions, a React portal, and Docker Compose for local development.

## Current structure

```text
apps/
  api/          Bun + Hono API, organized by bounded context
  web-react/    React portal and Nginx container
```

The API is organized into modules under `apps/api/src/modules`. The projects module separates domain mapping, repository contracts, PostgreSQL persistence, and HTTP transport. Shared database and cache connections live under `infrastructure`.

## Run locally

Requirements: Bun 1.5 and Docker Compose.

1. Copy `.env.example` to `.env` and set `JWT_SECRET` to a random value of at least 32 characters.
2. Start the stack with `docker compose up --build`.
3. Open the React portal at [http://localhost:8080](http://localhost:8080). The API is also reachable at [http://localhost:3000](http://localhost:3000).

Compose starts PostgreSQL, Redis, the API, and the React portal. The portal is served from Nginx and proxies `/api` to the API. The API runs database setup on startup. Local development credentials for PostgreSQL are defined in `docker-compose.yml`; replace them before using this configuration outside a local environment.

For API development outside Compose, start PostgreSQL and Redis, then run `bun install` and `bun run dev:api`. Run the React development server with `bun --cwd apps/web-react run dev`; the Vite proxy forwards `/api` and `/health` requests to the local API.

## API conventions

Versioned endpoints use `/api/v1`. Successful responses return a `data` object or array; errors return `{ "error": { "code": "...", "message": "..." } }`. Resource fields use camelCase in JSON. Authentication endpoints are:

| Method | Route | Purpose |
| --- | --- | --- |
| POST | `/api/v1/auth/register` | Create an account and start a session |
| POST | `/api/v1/auth/login` | Sign in |
| POST | `/api/v1/auth/refresh` | Rotate the refresh session and issue an access token |
| POST | `/api/v1/auth/logout` | Revoke the refresh session |
| GET | `/api/v1/me` | Return the authenticated account |

Protected requests send `Authorization: Bearer <accessToken>`. Access tokens are short lived. Refresh tokens are opaque, stored in an HTTP-only cookie, and backed by Redis with rotation on refresh. Project endpoints under `/api/v1/projects` are scoped to the authenticated owner. The admin user listing requires the `admin` role; a local admin can be promoted with `bun --cwd apps/api run promote-admin <email>`.

The authenticated account page supports a display name, phone number, and profile image URL. Phone numbers are profile details and are not used for SMS verification. Password changes require the current password and revoke refresh sessions. Two-factor authentication uses an authenticator app (TOTP); setup requires the current password, TOTP seeds are encrypted with `TOTP_ENCRYPTION_KEY`, and recovery codes are shown once when MFA is enabled. Use a distinct production secret for `TOTP_ENCRYPTION_KEY` and keep it in the deployment secret manager.

## CI and deployment direction

The GitHub Actions workflow installs dependencies, runs the existing Bun tests and type checks, builds the React client, and builds the API image. The API and React portal have separate Dockerfiles; Compose supplies PostgreSQL and Redis for local use.

Next implementation milestones are to make configuration and secrets deployment-ready, add production database migrations, and provide Kubernetes manifests or Helm packaging. AWS and Azure deployment targets can then supply managed PostgreSQL and Redis-compatible services without changing the domain modules.

## Configuration

See `.env.example` for API settings. Compose supplies container hostnames and ports for its internal network. Never commit real secrets or reuse the local Compose database password in a deployed environment.
