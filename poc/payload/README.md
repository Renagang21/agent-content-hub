# Agent Content Hub — Payload installation POC

Private technical proof of concept for content-provider and resource discovery.
It is not production software. The scaffold was generated with the official Payload
3.97.0 blank template, with PostgreSQL chosen as the database.

## Reproduce the test

Requirements: Node.js 24.22.3+ within the supported 24.x range, npm, and (for the
manual local development flow) Docker Desktop. The embedded PostgreSQL package is
a test-only optional route bundled in devDependencies; it is not a production DB.

```sh
npm ci
npm run typecheck
npm run test:poc
npm run test:poc -- --http
```

The POC smoke test creates a temporary native PostgreSQL 17.12 cluster on loopback
port 55433, generates isolated random credentials, seeds two fictitious providers,
tests authentication and ownership, and closes/removes the cluster. The --http
option also starts Next.js on loopback 3013 for REST and admin/login page checks.
Make sure both ports are free. For Docker-based development use the separate flow
below, not concurrently with the embedded test on the same port. To override the
test ports, set ACH_POC_PORT and ACH_WEB_PORT.

## Docker Desktop / local development

1. Copy .env.example to .env and replace all placeholder secrets. Ensure DATABASE_URL
   contains the same URL-safe password as POSTGRES_PASSWORD. Set PAYLOAD_SECRET to
   a securely random value of at least 32 characters.
2. Run `docker compose up -d postgres`. The dedicated Compose project
   agent-content-hub-poc binds port 55433 on 127.0.0.1; it does not use O4O's database,
   containers or volumes. Verify that PostgreSQL is healthy.
3. Before starting the web server, set private ACH_OPERATOR_EMAIL and
   ACH_OPERATOR_PASSWORD (at least 16 characters), run `npm run bootstrap`, then
   remove the bootstrap password from the private environment/file. Bootstrap
   creates an operator only when the user table is empty; never expose a fresh
   uninitialized instance publicly.
4. Run `npm run dev -- --hostname 127.0.0.1 --port 3013`, open
   http://localhost:3013/admin. The operator provisions the test provider/member
   account. The public homepage and /api/providers, /api/resources work anonymously.
5. Stop the server, then `docker compose stop postgres` when done. Do not use
   volume deletion commands on existing data.

## Scope and status

- Payload/Next and built-in authentication/admin, Provider/User/Resource collections.
- Provider employee and separate operator accounts; no consumer or AI agent accounts.
- Provider-scoped authorization added using built-in Payload Access callbacks,
  not yet the official multi-tenant plugin. The production onboarding/approval
  UI and provider staff invitation are not implemented.
- Public resources are limited to published metadata of approved providers.
  Original content remains with the provider. No paid asset copying or delivery.
- No separate active production API, real MCP connector, indexing, app review,
  external provider onboarding, payment, final production schema migration, or public deployment.
- Docker Compose is a prepared local recipe; Docker was not available in the
  ChatGPT environment, so native PostgreSQL was tested instead.
- Test fixtures are fictitious and the temporary database is discarded. Do not commit .env.
- License and vulnerability review of all resolved packages remains required before shipping.
