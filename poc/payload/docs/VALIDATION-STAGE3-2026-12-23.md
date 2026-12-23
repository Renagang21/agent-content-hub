# ACH Stage 3 — MCP security remediation

Date: 2026-12-23 KST. Isolated POC verified; production still NO-GO.

## Decision

The prior Payload MCP plugin worked but had two high-severity npm audit entries due to its Zod v3 dependency (GHSA-mrhx-c7xc-m3w5). The latest available plugin 3.97.0 still requires Zod ^3.25.50. Replace the plugin only, retaining Payload CMS/Next/PostgreSQL and the existing four public discovery tools. Official MCP SDK 1.32.3 accepts Zod v4; use Zod 4.6.7. No forced overrides.

- The same `POST /api/mcp` endpoint now implements stateless Streamable HTTP using official SDK's WebStandardStreamableHTTPServerTransport and JSON response mode.
- Agent Keys is a separate non-authenticated collection. A generated 256-bit secret is returned once through the operator-only issuance endpoint, stored only as a keyed SHA-256 digest, has 90-day default expiry, and is revocable by disabling the record. No technical key can act as a Payload operator account.
- All four tool definitions advertise read-only intent and call the existing anonymous public DTO queries. No generic CMS commands.
- MCP enforces 32 KiB streamed-body limit, JSON media type, single request object and origin/host checks. Registration enforces 16 KiB before buffering the whole body. Development allows only loopback; production MCP requires a configured exact HTTPS origin and matching Host.
- Existing provider accounts, approval, resource authorization, REST discovery, and public pages remain intact.
- Naming proposal documented separately; no branding change until user selects name.

## Verification

`npm run typecheck` PASS; `npm run lint` PASS; `NEXT_TELEMETRY_DISABLED=1 npm run test:poc -- --http` PASS **52 checks** on real isolated PostgreSQL 17.12 and Next development server. Includes 46 prior functional checks and six additional checks: direct issuer bypass denial, expiration denial, chunked input bound, operator-only HTTP issuance, foreign Origin rejection, oversized MCP request rejection. Actual official SDK client connected and exercised all tools; technical key does not read drafts or private users via REST; revoked key rejected. All test data and credentials are fictitious/ephemeral. No O4O changes.

`npm audit --omit=dev`: critical 0, high 0, moderate 5, low 0. High advisories resolved. Remaining moderate chain relates to drizzle-kit/esbuild, requires release review. No production claim.

## Remaining

Confirm production build and versioned migrations; resolve/review moderate dependencies; harden email verification/recovery, abuse/rate limits, identity verification, operational controls and key-rotation UX. Existing Stage 2 plugin keys are obsolete and must be reissued if adopting an existing database; never run automatic schema sync against production. POC tests used fresh temporary DB only. HTTPS/DNS, Windows Docker Desktop and actual ChatGPT/other external-agent connection not yet verified. No production deployment or merge.
