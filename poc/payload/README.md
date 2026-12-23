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
   http://localhost:3013/admin. The operator can approve applications submitted at /register, manage organizations
   and provision additional accounts manually. Public search works without login.
   The dedicated discovery API is described below.
5. Stop the server, then `docker compose stop postgres` when done. Do not use
   volume deletion commands on existing data.

## Stage 2 — business onboarding and discovery

- Visit `/register` as a content business. A valid request creates a pending business
  and provider account in one transaction. Duplicate registration cannot leave an
  orphan business. The operator approves the business in Payload Admin. Pending and
  disabled businesses cannot create, update or delete resources.
- Sign in at `/admin`. An approved provider can register, edit, publish and withdraw
  its own resource metadata only. Generic consumers do not need accounts.
- Public homepage keyword search and stable JSON DTO endpoints:
  - `GET /api/discovery/providers?q=...&category=news&page=1&limit=20`
  - `GET /api/discovery/provider?id=...`
  - `GET /api/discovery/resources?q=...&providerId=...&type=article&language=ko&accessCondition=free`
  - `GET /api/discovery/resource?id=...`
- Stage 3 replaces the official Payload MCP plugin with the official MCP TypeScript SDK
  1.32.3 and Zod 4.6.7 because the plugin pins vulnerable Zod v3.
  `POST /api/mcp` uses stateless Streamable HTTP with JSON responses. Only four
  read-only tools: search_providers, get_provider, search_resources, get_resource.
  No generic collection CRUD. All tools call the public-only discovery queries.
- Technical keys are non-user records in Agent Keys. Issue using authenticated
  operator `POST /api/agent-key-issue` with JSON `{"label":"integration","days":90}`
  and an operator's Payload login token. Store the returned token securely; it is
  returned once, not stored in plaintext. The record holds only a keyed digest;
  keys expire and may be revoked by disabling them in Payload Admin. Providers
  cannot issue keys; even an operator-issued key is not an operator login.
- Registration (16 KiB) and MCP (32 KiB) limit actual input bytes before parsing.
  MCP rejects cross-origin requests. A public deployment must explicitly configure
  its exact HTTPS origin using ACH_PUBLIC_ORIGIN, configure matching reverse-proxy
  Host, and use TLS. Loopback-only development works without it.
- Telemetry is disabled for Payload and Next.js in the isolated smoke test.
- Resource metadata links to the original source and describes access conditions;
  the service does not fetch original content or grant a content license.

## Verification and limitations

See [Stage 2 validation](docs/VALIDATION-STAGE2-2026-12-23.md) and [Stage 3 validation](docs/VALIDATION-STAGE3-2026-12-23.md). This is still a
local proof of concept; do not expose or deploy it publicly. Provider scoping uses
Payload Access callbacks instead of adding a second tenancy model. Self-registration
does not yet verify email, prove website ownership, rate-limit requests or invite
staff. The admin interface is stock Payload; key issuance via the authenticated HTTP endpoint and revocation via Local API were tested. The admin key workflow is not yet verified visually. Public web search shows the
first 20 results per type; JSON/MCP support bounded pagination. The test uses
fictitious data and an isolated native PostgreSQL cluster; Windows Docker Desktop,
the production build and migrations, and external AI-platform connection are not
verified. The plugin-related high advisories were resolved by removal and SDK migration. Existing moderate esbuild/drizzle-kit advisories, remaining security review and production deployment checks are still pending. No O4O data or containers are used. Never commit .env or keys.
