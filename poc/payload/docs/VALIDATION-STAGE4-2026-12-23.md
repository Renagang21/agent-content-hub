# SourceZio Stage 4 — RSS metadata onboarding and isolated validation

Date: 2026-12-23 KST. Separate repository: Renagang21/agent-content-hub.
Base: verified Stage 3 `9f3c5ecfca98ad75cf10fe98812873dc05e8b693`.
Work branch: `feature/sourcezio-rss-ingestion`. Isolated validation preceded the
user-authorized merge. No production deployment, DNS change or external app
submission performed during validation. O4O is out of scope.

## Work order and result

| Scope | Implemented |
|---|---|
| SourceZio identity | Public web title/name, Korean access labels, Korean RSS registration form in stock Payload admin |
| Existing SaaS website | Provider requests exact RSS URL; provider origin derived from existing official HTTPS site; operator approval and explicit consent |
| Automatic metadata import | RSS 2.0, title/link required, optional permissioned short description, source date/author/category; draft or explicit auto-publish |
| Updating and deduplication | Provider+original URL hash unique for imported records; duplicate input and existing manual URL skipped, no deletion merely because a feed window changes |
| Control of public visibility | Existing provider approval; feed approval/consent; per-article draft/published/withdrawn and access condition; imported withdrawals retained |
| Agent integration | Existing four read-only MCP tools use the same public discovery path; no RSS-management tool and no new key or transport logic |
| Job entry | Operator-only bounded HTTP sync and explicit local worker command; live fetch disabled by default; no recurring scheduler installed |

## Isolated verification (final code)

- `npm run typecheck` PASS.
- `npm run lint` PASS.
- `NEXT_TELEMETRY_DISABLED=1 npm run test:poc -- --http` PASS:
  **72 checks** (52 inherited Stage 3 checks + 20 new checks), actual PostgreSQL 17.12,
  Next development server and MCP SDK client. Includes real authenticated HTTP
  provider feed submission, pending approval, Korean admin creation page rendering,
  anonymous feed settings denial, sync endpoint authorization/opt-in, source
  ownership, optional descriptions, metadata sanitization, DNS validation
  rejecting private/mixed addresses, DTD/malformed/oversize XML rejection,
  repeat sync, updates preserving article status/access condition, manual/duplicate/
  off-origin link skips, withdrawal tombstone, draft/auto-publish distinctions,
  consent revocation and feed suspension across public discovery and real MCP.
- `npm run build` (existing Next webpack build script) PASS with
  isolated placeholder environment (Webpack reported unspecified warnings;
  no production database was connected or migrated). Static pages generated and
  dynamic admin/API/MCP routes compiled.
- `npm audit --omit=dev`: critical 0, high 0, moderate 5, low 0. Same five advisories
  as Stage 3 (esbuild/drizzle-kit dependency chain); nonzero audit exit is expected
  until addressed/reviewed. sax/ipaddr.js pinned versions already existed in Payload
  dependency tree; no new high/critical results.
- `npm ci --dry-run --offline --ignore-scripts --no-audit --no-fund` PASS.
  The Stage 3 lockfile tree is byte-for-byte identical after removing only the
  two added direct root dependency entries (sax and ipaddr.js); the existing
  dependencies and MCP transitive package versions/placements are unchanged.
- The MCP server definition, technical-key implementation, endpoint route,
  and AgentKeys collection files match Stage 3 Git blob hashes. Input schemas
  and tool count unchanged. Public response adds optional source metadata and
  nullable description for title/link-only articles.

All data, accounts, feed XML and hosts used for sync were fictitious test fixtures.
No request to actual newspapers or Agent platforms was made. DNS security tests
inject answers, not actual external DNS or network responses; live HTTPS transport
has not been tested against an authorized publisher. Admin form HTTP rendering
and HTTP submission tested; interactive browser workflow still to verify.

## Safety / operating decisions

- No article-body fetch, storage, replication or AI-powered text generation.
  Metadata descriptions are off by default; if opted in, only short plain text
  (max 280 chars) is stored; HTML and long descriptions omitted, not truncated.
- HTTPS-only public feed endpoints, default port, direct nonredirect uncompressed
  responses, DNS public-only validation/pinned TLS lookup, 10-second deadline,
  2 MiB limit, 200-item and 32-level XML constraints. Article links must match
  exact publisher HTTPS origin. Legacy HTTP/Atom/alternate hosts need review.
- Manual explicit review is required before the feed is approved. Normal business
  account ownership verification remains a production blocker. No automatic reuse
  of Naver credentials or partner feed configuration.
- Synchronization runs inside a DB transaction; imported resource unique identity
  protects duplicate insertion. A concurrent conflicting run may fail/rollback;
  cross-worker concurrency stress tests, retry/monitoring and independent scheduler
  remain pending. Existing manual article URL equality is exact; variants with
  tracking parameters or historical HTTP links are not automatically merged.
- Consent revocation hides imported metadata; deliberate reconsent may restore
  previously published nonwithdrawn metadata. An explicitly withdrawn article is
  not automatically republished. Manual edits to imported title/summary may be
  overwritten by the next sync; manual publication and access condition remain.
- No billing, AI usage fee, commission or content-license/revenue-share implementation.
  These are separate business decisions. See SOURCEZIO-AGENT-REVIEW-PREP.md.

## Next decision gates

1. Select one explicitly consenting publisher and inspect its actual SaaS/RSS,
   supported HTTPS/metadata/URL characteristics, and rights. Dry-run preview and
   live feed pull in isolated environment after authorization.
2. Verify interactive provider and operator workflows, scheduling and monitoring,
   rate limits, DNS/network security and supported feed formats. Production
   migration and existing DB compatibility; email/identity verification, key
   rotation, remaining advisories, Windows/Docker and operational hardening.
3. Only after separate approval, production deployment TLS/domain configuration
   and track-specific MCP review as SourceZio, independent of all O4O apps.
