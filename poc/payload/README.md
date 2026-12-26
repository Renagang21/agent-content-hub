# SourceZio — independent Payload POC

Technical proof of concept for SourceZio (sourcezio.com), a content-provider and resource discovery service separate from O4O.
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
  - Resources are listed newest registration first. RSS batches are stored oldest
    article first so that the latest article leads the results.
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
  the service does not fetch original article bodies or grant a content license.

## Stage 4 — publisher-authorized RSS metadata ingestion

This stage adds a private **기사 자동 연동** (RSS feed) collection to the existing
Payload admin, while keeping the Stage 3 MCP route, four read-only tools, SDK,
and technical-key format unchanged. SourceZio branding is applied to the public
web interface; the Stage 3 MCP technical identity is intentionally unchanged.

1. An approved publisher signs in at /admin and requests an RSS feed. Enter the
   direct public HTTPS RSS URL, consent to provide metadata, choose the default
   access condition (unknown by default), optionally opt in to short descriptions,
   and choose draft or auto-publication of new items. No per-article manual entry.
2. The operator verifies publisher authority and the specific feed and approves
   the request. Feed URL, publisher origin and import settings cannot then be
   edited in place. If settings need changing, revoke/disable and request a new
   configuration. No feed has permission to authorize another publisher.
3. Network fetches are **off by default**. Only after written authorization and
   review, enable `SOURCEZIO_ENABLE_RSS_FETCH=true` in the isolated test environment.
   An operator can invoke `POST /api/feed-sync` with its normal Payload login JWT
   and JSON `{"id":123}` (replace with the approved feed ID).
4. A local POC administrator may instead run `npm run sync:feeds -- --id 123` or
   `npm run sync:feeds -- --all` (maximum 100 eligible feeds per run, sequential).
   These commands use the existing local PostgreSQL database and opt-in flag.
   A real scheduler, alerting, and production worker are **not configured**.
5. Repeated imports skip duplicate URLs, existing manual records, other feeds'
   items and withdrawn records. Existing imported titles/metadata can update;
   manually chosen resource status and access condition are preserved. Missing
   from the limited RSS window does not mean deletion. Withdraw instead of deleting
   imported records. A disabled feed or revoked consent hides its linked metadata
   from public REST/web/MCP; active publishers may restore consent deliberately.
6. Only title and original link are required; optional date, author, category and
   authorized short plain summaries (maximum 280 characters) are supported. No
   article body storage, AI-generated summaries, external article scraping, paid
   content retrieval or content-licensing claim.

For the POC, only RSS 2.0, UTF-8, direct HTTPS port 443 and article URLs on the exact
publisher HTTPS origin are accepted. Atom, HTTP-only legacy feeds, redirects,
alternate article hostnames, compressed responses and production job scheduling
require a subsequent compatibility/security review. Fetching is bounded, rejects
non-public DNS results, pins the resolved address for TLS, and parses XML without
DTD/entities. No actual publisher endpoint was collected for this test.

See [Stage 4 development and validation](docs/VALIDATION-STAGE4-2026-12-23.md)
and [independent agent review preparation](docs/SOURCEZIO-AGENT-REVIEW-PREP.md).
SourceZio repository visibility and source merge do not constitute production
readiness. Existing O4O repositories and databases
are out of scope. No billing, licensing, revenue sharing or new MCP commands.

## Verification and limitations

See [Stage 2 validation](docs/VALIDATION-STAGE2-2026-12-23.md) and [Stage 3 validation](docs/VALIDATION-STAGE3-2026-12-23.md). This is still a
local proof of concept; do not expose or deploy it publicly. Provider scoping uses
Payload Access callbacks instead of adding a second tenancy model. Self-registration
does not yet verify email, prove website ownership, rate-limit requests or invite
staff. The admin interface is stock Payload; key issuance via the authenticated HTTP endpoint and revocation via Local API were tested. The admin key workflow is not yet verified visually. Public web search shows the
first 20 results per type; JSON/MCP support bounded pagination. The test uses
fictitious data and an isolated native PostgreSQL cluster; Windows Docker Desktop,
live deployment and external AI-platform connection are not verified. The
isolated production build and initial migration against a new test database
passed, including 75 production-mode checks. The plugin-related high advisories were resolved by removal and SDK migration. Existing moderate esbuild/drizzle-kit advisories, remaining security review and production deployment checks are still pending. No O4O data or containers are used. Never commit .env or keys.

For the separately configured, access-restricted pilot deployment, see
[SourceZio pilot deployment](docs/SOURCEZIO-PILOT-DEPLOYMENT.md).
