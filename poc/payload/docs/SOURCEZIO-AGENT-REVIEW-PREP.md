# SourceZio independent AI-agent review preparation

## Product boundary

- Product: SourceZio (sourcezio.com, purchased). Repository:
  Renagang21/agent-content-hub. No O4O branding, accounts, tools, data or review
  submissions should be bundled into its review.
- Customers/accounts: approved professional content businesses and operators.
  AI agents use read-only technical integration credentials, not a publisher login.
- Purpose: discover specialized content providers and permitted article metadata,
  including original URLs. The existing publisher site and Naver relationship
  remain intact. The AI agent may follow source links under each publisher's
  existing access and usage conditions. SourceZio does not host the original article
  body, give a license to use protected content, guarantee exposure, or perform
  publisher management in the AI conversation.
- No general-purpose LLM inference is run by SourceZio. No external AI API cost
  or monetization is assumed. The business assumption is no recurring platform
  connection fee; individual platform fees, licensing terms, possible content
  compensation and revenue sharing require commercial confirmation.

## Existing MCP integration to retain

| Tool | SourceZio use case |
|---|---|
| search_providers | Find relevant approved specialized publishers/content businesses |
| get_provider | Retrieve profile and official website |
| search_resources | Find relevant public content metadata with filters |
| get_resource | Retrieve specific metadata and original source URL |

Four tools, scoped only to SourceZio discovery; do not import an O4O tool portfolio. The Stage 3
SDK server definition, stateless transport, names, input schemas, read-only
annotations, technical key issuance and revocation remain byte-for-byte unchanged
in Stage 4. The public discovery data now supports title/URL-only articles,
nullable description and optional source date/author/category. RSS management,
sync, account approval, writes and payments are intentionally not MCP tools.

The public-facing SourceZio brand has been selected. The Stage 3 technical MCP
server identity remains unchanged during this regression cycle. Before an
independent platform submission, review whether product-specific display metadata
(name, logo, description, review account and policy links) should be updated
without changing the stable tool names and authentication. Do not submit a
different service's credentials, name, screenshots, or test results.

## Independent target tracks (not yet submitted or approved)

ChatGPT, Gemini, Claude, Meta Muse, Kakao 모두의 AI/PlayMCP, Pickle and other
relevant agent platforms. Check the actual platform's current developer and
integration requirements independently before applying; generic MCP protocol
compatibility does not imply approval. Do not infer content compensation or
monthly fees from tool registration.

## Evidence and remaining blockers

- Verify public content discovery on representative publisher fixtures;
  approved/disabled/withdrawn/draft filters and source URL, language, access
  condition; private feed IDs, account info, key hash and raw body must not leak.
- Preserve a minimal, accurate four-tool catalog. Test actual external client for
  each platform, including key handling, safe errors, pagination and consent
  revocation, only after DNS/TLS, deploy and credentials approved.
- Supply SourceZio-specific product introduction, application and privacy terms,
  contact, data provenance and copyright/usage policy, screenshots, example user
  prompts, review credentials and test evidence. Do not assume existing O4O
  artifacts meet these requirements.
- Review platform compatibility (particularly auth and remote MCP support),
  domain/production security, approved publisher test data, abuse/rate limits,
  lifecycle, production schema migration and operational monitoring. External
  review and deployment must follow separate approval.
