# Compatibility verification — 2026-11-24

## Product rename verification — 2026-12-02

Product: Next Content CMS. Namespace: `@next-content-cms/*`. Checks use the isolated Node.js 22.23.4 Windows x64 binary with Next.js 16.4.6, React 19.3.1 and pnpm 11.25.0. Earlier records below retain their original identifiers and are historical, not evidence for the rename.

| Check | Rename evidence |
| --- | --- |
| `pnpm install` | Passed; pnpm regenerated workspace importer names and links |
| `pnpm build` | Eight targets passed; initial renamed build compiled all targets without cache. Final CSS contrast adjustment also rebuilt successfully (`.artifacts/generic-build.log`) |
| `pnpm typecheck` | Seven uncached tasks passed (`.artifacts/generic-typecheck.log`) |
| `pnpm test` | 40 passed, zero failures, including release-tool guard coverage (`.artifacts/generic-unit.log`) |
| `pnpm test:mongodb` | Real isolated MongoDB passed with renamed collection/cookie contracts (`.artifacts/generic-mongodb.log`) |
| `pnpm test:oidc` | Mocked provider checks passed for signature/issuer/audience/expiry/nonce/tenant, PKCE, state/replay and identity/group mapping. Fixture now explicitly declares the CMS group mappings it expects (`.artifacts/generic-oidc.log`) |
| `pnpm test:runtime` | Production Chromium passed generic branding, indigo sign-in button, grayscale dark surface, authentication, content operations and styled builder save/reload. Light/dark screenshots visually inspected (`.artifacts/generic-runtime.log`, `.artifacts/generic-login-light.png`, `.artifacts/generic-login-dark.png`) |

Both external npm consumers passed using the renamed packages: root `app` without Cache Components and `src/app` with Cache Components + Partial Prefetching, basePath/custom mounts (`.artifacts/generic-consumers.log`, `.artifacts/consumer-results.json`). No npm namespace reservation/publication, existing-database migration or live Microsoft tenant verification is claimed. See [rename migration](rename-migration.md) before upgrading an existing installation.

Open-source/npm preparation: `pnpm release:pack` passed the final full build and inspection of seven archives (`.artifacts/release-pack.log`, `.artifacts/release/manifest.json`). Strict `pnpm release:check` intentionally exits 1 until real public repository metadata is configured. See [publishing](PUBLISHING.md) and current handoff for the exact remaining owner actions.

Target checks run on Windows x64 with Node.js 22.23.4, Next.js 16.4.6, React 19.3.1 and pnpm 11.25.0. Node was selected by prepending `.artifacts/runtime/node-v22.23.4` to PATH for each command; the global Node installation remains 24.18.0. The official binary matched the SHA256 in the Node release manifest: `dccc52de28d8df2ee22d2062424f8c563070d95d8ad70c54c4bf01d590dec14f`.

| Check | Evidence |
| --- | --- |
| `pnpm install` | Passed after restoring playground; lockfile updated |
| `pnpm build --force` | Eight packages/apps built from source, including Next production Turbopack build; initially four dynamic filesystem tracing warnings |
| `pnpm build` after storage correction | Passed; storage and playground rebuilt; no filesystem tracing warnings (`.artifacts/build-node22.log`) |
| `pnpm typecheck` | Seven tasks passed, including generated Next route types (`.artifacts/typecheck-node22.log`) |
| `pnpm test` | 38 passed, zero failed, including source encoding regression (`.artifacts/unit-node22.log`) |
| `pnpm test:mongodb` | Passed real MongoDB connection, concurrent close/reconnect and sanitized failure checks (`.artifacts/mongodb-node22.log`) |
| `node --conditions=react-server tests/production-rest.integration.mjs` | Passed versions/restore, OpenAPI access, keys, globals, audit and media delivery (`.artifacts/production-rest-node22.log`) |
| `pnpm test:security` | Passed recovery/replay/session revocation, scoped keys, audit, MIME and storage traversal (`.artifacts/security-node22.log`) |
| Cache Components reproduction | Original explicit `runtime` exports failed in both page and API route exactly as reported (`.artifacts/cache-components-before.log`) |
| `pnpm build` with Cache Components + Partial Prefetching | Eight tasks passed after route exports and admin request boundary correction; admin partially prerendered, API dynamic; no database required at build time (`.artifacts/build-cache-components-node22.log`) |
| `pnpm test:runtime` before Cache Components | Chromium production SSR, hydration, login, create, publish, reload and logout passed with zero browser console or uncaught errors (`.artifacts/browser-node22.log`) |
| `pnpm test:runtime` with Cache Components + Partial Prefetching | Same production browser flow passed, including revoked session after logout and zero browser console / uncaught errors (`.artifacts/browser-cache-components-node22.log`) |
| Expanded production builder check | Passed editor open, computed module CSS (`position: fixed`, flex column), save, reload, persisted title and styled reopen. Screenshot visually inspected: `.artifacts/page-builder-cache-components.png` |
| `JNJ_TEST_DEV=1 pnpm test:runtime` | Passed same browser/builder flow against Next dev + Turbopack + Cache Components + Partial Prefetching; no captured blocking-prerender, hydration or browser runtime errors (`.artifacts/browser-dev-cache-components-node22.log`) |
| Builder UTF-8 failure and correction | Reproduced source-map panic with Windows-1252 byte in `workspace.tsx`; converted to UTF-8. Subsequent complete builder-enabled build passed (`.artifacts/builder-utf8-before.log`, `.artifacts/build-cache-components-node22.log`) |
| `pnpm test:consumers` baseline | Both external npm installations passed full existing consumer checks; command started before later fixes (`.artifacts/consumers-node22.log`, `.artifacts/consumer-results.json`) |
| Final packed consumer rechecks | Repacked corrected payloads into the same external npm installs, then rebuilt and checked host/admin/API render, public JS boundary, health, noindex/API 404. Root app passed with Cache Components off; src app passed with Cache Components + Partial Prefetching on, basePath/custom mounts (`.artifacts/consumer-final-root-node22.log`, `.artifacts/consumer-final-src-node22.log`). Exact commands and payload procedure in handoff |

Detailed consumer/browser outcomes and resolved intermediate failures are recorded in [handoff](handoff.md). No historical milestone or universal absence of runtime errors is claimed. Legacy extended UI tests require fixtures absent from the supplied snapshot. Linux, other browser engines, Entra against a live identity provider and a real deployment platform have not been validated here.

References: [Node 22.23.4 release](https://nodejs.org/en/blog/release/v22.23.4/), [Next server package boundaries](https://nextjs.org/docs/app/api-reference/config/next-config-js/serverExternalPackages), [Next upstream dynamic tracing discussion](https://github.com/vercel/next.js/issues/95125).
