# SourceZio isolated pilot deployment

The public repository is not a running service. This runbook prepares a separate
SourceZio test deployment; it does not authorize production launch, paid resources,
changes to O4O, DNS changes, or external Agent submissions.

## Prerequisites

- Dedicated server/container account and database. Never reuse the O4O database,
  project, credentials or volumes. The Docker files are a portable candidate and
  must be validated on the chosen host before opening any public endpoint.
- New, empty PostgreSQL 17 database. Initial migration is for a new database only.
  If a previous development schema already exists, back up and plan a migration
  rather than applying the initial migration blindly. Do not use reset/fresh.
- Exact HTTPS origin and reverse proxy/TLS; proxy must preserve the intended Host
  header. Start with an access-restricted pilot endpoint. Do not route visitors
  to the service before migration, administrator bootstrap, security and access
  checks are complete. Production email provisioning, ownership verification,
  rate limiting, operational monitoring, remaining moderate advisories, proper
  mail adapter and abuse controls remain public-launch gates.
- Generate a dedicated URL-safe hexadecimal database password and a >=32-character
  random Payload secret. Store both in a private secrets manager or ignored
  `.env.deploy`, never in GitHub, build arguments, logs or chats.

## Docker pilot (server with Docker Compose)

From `poc/payload`, create local private `.env.deploy` containing the variable
names below; placeholder values are illustrative only and must be replaced.

```dotenv
SOURCEZIO_POSTGRES_PASSWORD=REPLACE_WITH_RANDOM_HEX
SOURCEZIO_PAYLOAD_SECRET=REPLACE_WITH_RANDOM_SECRET
SOURCEZIO_PUBLIC_ORIGIN=https://sourcezio.com
```

Validate configuration without printing credentials; do not expose database ports.

```sh
docker compose --env-file .env.deploy -f compose.deploy.yml config --quiet
docker compose --env-file .env.deploy -f compose.deploy.yml build app
docker compose --env-file .env.deploy -f compose.deploy.yml up -d postgres
docker compose --env-file .env.deploy -f compose.deploy.yml run --rm app npm run payload -- migrate
```

Set `ACH_OPERATOR_EMAIL` and `ACH_OPERATOR_PASSWORD` (16+ characters) using
private environment input on the target host and run the initial bootstrap once,
before starting the web service. Do not share the actual values.

```sh
docker compose --env-file .env.deploy -f compose.deploy.yml run --rm \
  -e ACH_OPERATOR_EMAIL -e ACH_OPERATOR_PASSWORD app node --import tsx scripts/bootstrap.ts
unset ACH_OPERATOR_EMAIL ACH_OPERATOR_PASSWORD
docker compose --env-file .env.deploy -f compose.deploy.yml up -d app
```

The app binds only to server loopback port 3013. Configure a restricted TLS proxy
after validating local health, login, role isolation, public discovery, MCP key
issuance/revocation, and denied anonymous MCP requests. Keep RSS network import
off until a specific publisher is authorized and verified. A paid cloud resource
or domain change requires an agreed deployment target.

Stop app and database with `docker compose ... stop` if necessary. Do not delete
the volume; configure database backups and verify restores in a test database.

## Node server alternative

Use the pinned compatible Node.js version, `npm ci`, and `npm run build` with
non-secret placeholders or approved build-time environment. With actual runtime
secrets injected and `NODE_ENV=production`, run `npm run payload -- migrate`
against a dedicated empty database; then run `node --import tsx scripts/bootstrap.ts`
with private one-time administrator credentials. Remove administrator password
from the process environment before running `npm start` on a private network.
Do not switch to the development schema-push path in production.

## Verification before opening

1. Check real HTTPS origin, proxy Host headers, endpoint reachability and TLS.
2. Check private database network and empty/new schema, successful migration,
   backup/restore, and operator bootstrap. The initial migration must be run before
   the first HTTP request, never automatically on each startup.
3. Confirm no default or fixture user, no public secrets, no pending or revoked
   materials visible, and no unauthorized article-body ingestion.
4. Confirm four SourceZio MCP read tools and key security, not O4O tools. Agent
   platform compatibility and review are separate tests.
5. Keep pilot restricted until explicit approval of public-launch gates.

## Isolated release validation — 2026-12-23

- Production Next build, TypeScript and ESLint: PASS.
- `npm run test:poc -- --production`: **75 checks PASS, exit 0**, using a newly
  created native PostgreSQL 17.12 database, checked-in initial migration (with
  idempotent repeat application), initial operator bootstrap, actual Next
  production server, and a loopback-only simulated reverse proxy preserving
  the production Host. All 72 existing business/security/MCP/RSS checks passed
  plus 3 migration/bootstrap checks. This tests application behavior, not real
  HTTPS transport; no public server or actual publisher feed was contacted.
- Compose YAML syntax and the loopback/private-DB settings checked using a local
  parser. Docker daemon/CLI and a cloud deployment target are not available in
  the test workspace. Actual container image build, Compose execution, TLS,
  target-specific secrets, real production DB and operational checks remain.
- Previously reported five moderate dependency advisories remain; no lockfile
  or MCP implementation changes in this deployment-preparation branch.
