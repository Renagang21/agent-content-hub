# Payload installation POC — first validation, 2026-12-23

Scope: initial installation and core features. Not completion of IR-ACH-01's entire MCP/tenant POC.

Environment: Node.js 24.24.0, npm 11.21.3, stable Payload 3.97.0 (official scaffold),
Next.js 16.4.6, PostgreSQL 17.12 from embedded-postgres 17.12.0-beta.19 (dev-only),
native Linux x86_64. No Docker installed in this ChatGPT environment; user's Windows
PC Docker Desktop has existing O4O test containers. This POC uses a separate local DB.

## Results

- npm install succeeded.
- TypeScript tsc --noEmit: exit 0.
- npm run test:poc: 15 checks passed, exit 0.
- npm run test:poc -- --http: 19 checks passed, exit 0.
- PostgreSQL started on TCP loopback; initial Unix socket was denied by sandbox.
  Fixed test startup by setting unix_socket_directories='' (no public binding).
  Closed PostgreSQL connection pool before terminating the DB; repeat test passed.
- Checked DB initialization/schema creation, provider account password login, no anonymous
  account, scoped resource creation, anonymous read, cross-provider read/write/reassignment
  refusal, role escalation prevention, withdrawal, and provider disable.
- REST public query, provider REST login, /admin/login HTTP 200, public page rendering
  published resource without draft B were verified through HTTP.
- Temporary PostgreSQL cluster and random credentials are removed after each test.

## Remaining

- Actual Docker Desktop Compose execution on user's PC not performed.
- Provider self-registration/approval and staff invitation UX, official multi-tenant
  plugin comparison, full resource search, MCP read-only / actual external agent,
  production build/migration, full dependency license/security review: pending.
- No changes to O4O repositories, live DB or containers; no deployment/merge.

This POC was intentionally limited to validating the installation and core built-in access features.

## Final local retest

- Removed unnecessary rich-text/image and generic test packages; no content binary upload in this POC.
- Fixed template ESLint configuration for the installed Next.js flat configuration.
- Final typecheck and lint: exit 0; HTTP smoke: 19/19, exit 0.
- npm audit --omit=dev (final resolved tree) reported 0 critical, 0 high, 5 moderate
  (esbuild/drizzle-kit dependency chain including @payloadcms/db-postgres; no automatic
  fix was offered). This is not a production security approval. Further review and remediation
  are required before external exposure.
- The bootstrap command is a local initial-operator preparation helper; HTTP smoke provisions
  its own fixtures instead. Bootstrap CLI path and actual Docker startup remain to be tested.
