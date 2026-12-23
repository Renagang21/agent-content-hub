# ACH stage 2 — self-registration, public discovery, read-only MCP

Date: 2026-12-23 (KST). Status: isolated POC verified; production NO-GO.

## Architecture

- Payload 3.97.0, Next 16.4.6, PostgreSQL 17.12 native embedded POC instance.
- `@payloadcms/plugin-mcp` 3.97.0 (MIT), MCP SDK 1.32.0 (MIT; protocol test client), Zod 3.25.76 (MIT).
- Provider application creates a pending Providers row and its provider-role Users row in a single transaction.
- Provider can sign in pending, but approval is operator-only. Resource write access requires approved provider and ownership. Disabled providers lose publication visibility and write rights.
- Public JSON and MCP endpoints share public DTO projection and bounded search params. The generic Payload API remains separately permissioned.
- MCP administrative key collection is operator-only. No subscription/member account for an AI agent; technical key is needed for MCP and not for public REST.
- Four custom read-only tools: search_providers, get_provider, search_resources, get_resource. No collection/global CRUD, prompts, experimental configuration or admin capabilities.
- Payload telemetry disabled in config, Next telemetry disabled for test and env example.

## Executed checks

`npm run typecheck`, `npm run lint`, `npm run test:poc -- --http` (with NEXT_TELEMETRY_DISABLED=1).

The smoke test executed 46 checks, including the previous 19 and 27 expanded checks:

- PostgreSQL startup, schema and fixture creation; operator/provider login.
- Anonymous access control, cross-provider isolation, withdrawal, disabled provider visibility and write denial.
- Pending application, login, role injection and invalid website denial, duplicate email failure and transaction rollback, self-approval denial, operator approval and publication.
- Search filtering, query bounds, rejection of arbitrary filters, approved/public-only detail.
- Actual HTTP registration, public REST, provider login, admin login page, public search page.
- Operator-only technical key issuance, invalid/missing/revoked key denial.
- Actual MCP SDK Streamable HTTP negotiation, listing exactly four tools and successful calls to all four.
- Operator-associated technical key cannot see either provider's draft. The key cannot read a private operator account using the generic REST API.

The test uses only fake business and resource records and randomly generated credentials and removes its temporary DB. No existing Docker container or O4O resource accessed.

## Security status and next work

`npm audit --omit=dev`: critical 0, high 2, moderate 5. High results come from Zod below 4.6.6 (GHSA-mrhx-c7xc-m3w5) and dependent Payload MCP plugin; the plugin currently requires Zod v3, and npm reports no automatic fix. The moderate results are the pre-existing drizzle-kit/esbuild chain. Do not deploy this combination. Evaluate a supported remediation or a direct official MCP SDK implementation with patched schema validation before public exposure. No automatic force upgrades.

Additional production requirements: email verification/recovery, business identity approval process, server-side request size/rate controls (application endpoint currently has only basic size checks), reliable key issuance UX and rotation/audit, production migrations and build, deployment environment secrets, external HTTPS/MCP compatibility, real business onboarding/operational tests, dependency and license review. Validate Windows Docker Desktop separately. Keep stock Payload Admin and the existing provider ACL model unless a later requirement justifies the multi-tenant plugin.

Reference: https://payloadcms.com/docs/plugins/mcp ; https://payloadcms.com/docs/database/transactions ; https://github.com/advisories/GHSA-mrhx-c7xc-m3w5
