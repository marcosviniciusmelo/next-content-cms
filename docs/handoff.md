# Compatibility handoff — 2026-11-24

## Current task — 2026-12-02: generic product rename

Product name: **Next Content CMS**. Package scope/imports: `@next-content-cms/*`; CLI: `next-content-cms`; metadata directory: `.next-content-cms`; scoped styles: `ncc-*`; generic test variables: `CMS_TEST_*`. Repository scripts now validate the workspace manifest rather than require a company-specific folder basename. Physical workspace path is unchanged; no sibling application or live database was modified. Original copyright attribution remains intact.

Replaced product branding in admin, sign-in, documentation, OpenAPI, generated code, examples and tests. Replaced brand-red builder defaults with indigo and made dark admin surface tokens grayscale. Accent colors are overridable via `--cms-accent` / `--cms-accent-hover` (and `--cms-accent-text` for text contrast). Preserved the existing exclusive password/Entra and automatic SSO work; no live identity-provider verification is claimed.

Updated workspace dependencies through `pnpm install` and rebuilt all eight package/app targets from source on Node 22.23.4. Moved the foreign consumer `package-lock.json` and stale archive into ignored `.artifacts/legacy`. These artifacts were preserved rather than presented as current distributables. The active workspace lock is `pnpm-lock.yaml`.

Breaking rename boundaries are documented in `docs/rename-migration.md`: cookies/preferences reset, database system collection prefixes and installer ownership hashes require explicit handling for an existing installation. No automatic migration or npm publication is implied.

Checks so far: `pnpm install` passed; `pnpm build` passed (eight uncached tasks); `pnpm typecheck` passed (seven tasks); `pnpm test` passed (38 tests); `pnpm test:mongodb` passed; production `pnpm test:runtime` passed including generic branding, light/dark screenshots, grayscale dark surface, login/content CRUD and styled page builder save/reload. Evidence is in `.artifacts/generic-*.log`; login screenshots were visually inspected.

An additional mocked OIDC check exposed a pre-existing fixture inconsistency: expected CMS groups were not declared in Entra `groupMappings`. Added explicit group mappings to the test configuration without changing authorization behavior; `pnpm test:oidc` then passed (`.artifacts/generic-oidc.log`). The final dark-accent contrast adjustment rebuilt successfully. Both external npm consumers passed: `app` without Cache Components and `src/app` with Cache Components + Partial Prefetching, basePath and custom mounts (`.artifacts/generic-consumers.log`, `.artifacts/consumer-results.json`). Production browser verification was repeated after the contrast change and passed.

## Open-source/npm preparation — 2026-12-02

User requested npm/open-source preparation and asked for naming suggestions. Recommended GitHub repository basename `next-content-cms` and npm organization `@next-content-cms`. No real account/repository URL was supplied. npm web pages for the proposed organization/package were inaccessible during read-only checking; availability and ownership are unverified. Nothing was registered, created remotely or published.

Added descriptions, keywords, `engines.node >=22.23.4`, explicit public registry/access and conventional main/types entries where root exports exist. Added seven package READMEs, root license matching existing MIT attribution, CONTRIBUTING and SECURITY guidance, and `docs/publishing.md`. Did not substitute an invented copyright owner or public URL. Workspace root/playground remain private. `.npmrc` and tarballs are ignored.

Added `release:repository` to configure real GitHub metadata across root/seven packages, `release:check` as a strict publish-readiness gate, `release:check:local` for preparation with pending metadata reported, and `release:pack` to build/pack/inspect actual archives. `pnpm release:pack` passed: eight uncached build targets and seven archives in `.artifacts/release`, including README/LICENSE, without private/runtime filenames or unresolved workspace/file/link runtime dependency protocols (`.artifacts/release-pack.log`, `.artifacts/release/manifest.json`).

Strict `pnpm release:check` exits 1 as designed solely because repository/directory/homepage/issues fields are not configured (`.artifacts/release-check.log`). This is a publication blocker, not a failed build. `pnpm release:check:local` passed with those fields reported pending (`.artifacts/release-check-local.log`). Final `pnpm test` passed 40 tests with zero failures. Release-tool regression checks cover missing metadata, metadata configuration, missing exported build files and rejection of credential-bearing URLs without changing files (`.artifacts/generic-unit.log`).

Next owner action: create/select the real GitHub repository and npm account/organization, review the original MIT attribution/distribution rights, run `pnpm release:repository <real URL>`, then strict release checks. Review version `0.4.45` versus the desired first public version, configure npm authentication or trusted publishing, and authorize the actual publication separately. Real registry installation, provenance and live Entra remain unverified.

Release-workflow follow-up: synchronized Changesets configuration and root release scripts are now present. `pnpm changeset` creates package change records, `pnpm version-packages` updates synchronized package versions/changelogs, `pnpm lint` rejects legacy brand identifiers in active source, `pnpm release` runs validation plus a pnpm dry run, and `pnpm release:publish` is the explicit real publication command. No real npm publication was run.

Final 2026-12-02 release-preparation checks:
- `pnpm lint` passed.
- `pnpm build` passed eight workspace targets with Cache Components and Partial Prefetching.
- `pnpm typecheck` passed seven typecheck tasks.
- `pnpm test` passed 40 tests.
- `pnpm test:oidc` passed the mocked OIDC suite.
- `pnpm test:mongodb` passed the isolated real MongoDB suite.
- `pnpm test:consumers` passed both external root `app` and `src/app` + basePath/custom-mount fixtures using packed tarballs.
- `pnpm release:pack` passed and generated seven tarballs in `.artifacts/release`.
- Local release contracts pass; strict `pnpm release:check` remains blocked by intentionally missing public repository metadata.
- Changesets is configured with fixed synchronized versions for all seven public packages.

The remainder of this document is historical compatibility evidence, retaining the identifiers used when those checks originally ran.

Target: Node.js 22.23.4 / Next.js 16.4.6 / React 19.3.1.

Initial findings: required planning documents and `apps/playground` were missing; there is no `.git` directory. System Node is 24.18.0, pnpm is 11.25.0. `pnpm install` passed. Initial `pnpm build` passed via seven Turbo cache hits, which is not fresh target-runtime evidence. Official Node 22.23.4 Windows x64 binary downloaded into ignored `.artifacts/runtime/node-v22.23.4` and reports the requested version.

## Changes and evidence

- Restored minimal `apps/playground`, three CMS routes, documentation and `.nvmrc`; installed workspace dependencies. System Node was not replaced. The downloaded target binary matched official SHA256 `dccc52de28d8df2ee22d2062424f8c563070d95d8ad70c54c4bf01d590dec14f`.
- Reproduced the user's exact Cache Components failure in both admin page and API route (`.artifacts/cache-components-before.log`). Removed explicit `runtime` from generated routes and fixture. Node remains the framework default. Admin content now calls `connection()` beneath a package-owned Suspense boundary before params/cookies/auth/database access. No session/permission caching was added.
- Playground enables `cacheComponents` and `partialPrefetching`. Initial target build without these flags passed; builds with both flags also passed without database credentials at build time.
- Storage runtime file accesses carry Turbopack ignore annotations, excluding uploaded volume contents from deployment tracing. All four initial dynamic filesystem tracing warnings disappeared; runtime storage security/media checks still passed.
- Page builder client entry eagerly imports global/module CSS; installer puts the global stylesheet in the admin layout. Added a real Pages collection and registry to the playground for browser verification. Mount remains three files.
- Builder build exposed a Turbopack panic generating source maps: `invalid utf-8 sequence ... index 8106`. Found one Windows-1252 multiplication-sign byte in `packages/page-builder/src/workspace.tsx`, normalized to UTF-8 and rebuilt successfully. `.artifacts/builder-utf8-before.log` preserves the failure. Added package-source UTF-8 regression test.
- Consumer runner resolves npm/pnpm from PATH on Windows while keeping the selected Node executable. Default bundler is now Turbopack. The maintained matrix covers Cache Components off (`app`) and on with Partial Prefetching (`src/app` + basePath/custom mounts). Streamed admin not-found responses are validated by `noindex` because HTTP 200 may already have been committed; REST still requires HTTP 404.

## Checks

- `pnpm install`: passed.
- `pnpm build --force`: eight tasks passed from source before Cache Components changes; initial storage tracing warnings subsequently fixed.
- `pnpm build`: eight tasks passed after request-boundary, CSS and UTF-8 corrections with Cache Components + Partial Prefetching, no build warnings (`.artifacts/build-cache-components-node22.log`).
- `pnpm typecheck`: seven tasks passed including Next type generation (`.artifacts/typecheck-node22.log`).
- `pnpm test`: 38 passed, zero failures, including installer compatibility/style placement and UTF-8 regression coverage (`.artifacts/unit-node22.log`).
- `pnpm test:mongodb`: passed isolated real MongoDB process, concurrency/reconnect/close, sanitized failures (`.artifacts/mongodb-node22.log`).
- `node --conditions=react-server tests/production-rest.integration.mjs`: passed versions/restore, OpenAPI permissions, keys, globals, audit and media (`.artifacts/production-rest-node22.log`).
- `pnpm test:security`: passed password reset/replay/revocation, API key scope, MIME, storage traversal and audit (`.artifacts/security-node22.log`).
- `pnpm test:runtime`: production Chromium SSR/hydration/login/create/publish/reload/logout passed before and after enabling Cache Components, with zero browser console/uncaught errors and post-logout session rejection. Expanded builder/style flow passed: open, computed fixed/flex-column styles, save, reload, persisted title, styled reopen and close (`.artifacts/browser-cache-components-node22.log`). Screenshot `.artifacts/page-builder-cache-components.png` was visually inspected.
- `JNJ_TEST_DEV=1 pnpm test:runtime`: same expanded browser flow passed against Next dev with Turbopack + Cache Components + Partial Prefetching; test rejects captured blocking-prerender, hydration and browser runtime errors (`.artifacts/browser-dev-cache-components-node22.log`).
- `pnpm test:consumers`: baseline external npm installations passed for both root `app` and `src/app` + basePath/custom mounts, including host routes, nested public views, health/methods/errors, public CSS/JS exclusions, secret canary and three-file mount (`.artifacts/consumers-node22.log`, `.artifacts/consumer-results.json`). This long-running command started before later source corrections, so its payload alone is baseline evidence.
- Repacked final `next`, `cli`, `page-builder`, `storage-local` payloads with pnpm and extracted those exact tarballs into the same isolated npm installations. Ran `node .artifacts/recheck-packed-consumer.mjs C:/Users/marco/AppData/Local/Temp/jnj-consumer-86BAdC root-app` and the equivalent `src-app` command under Node 22.23.4. Both passed fresh Turbopack production builds, host/admin/API rendering, nested view, health/no-store, admin noindex, API 404 and public JS/server-secret boundaries. Final root fixture uses Cache Components off; final src fixture uses Cache Components + Partial Prefetching on, custom mounts and `/portal` basePath (`.artifacts/consumer-final-root-node22.log`, `.artifacts/consumer-final-src-node22.log`). No further registry/npm dependency install was required because dependency declarations were unchanged.

## Failures and limits

Initial unit run before restoring playground dependencies: 35 passed / two module-resolution failures; final run passes all 38. First browser bootstrap timed out after MongoDB's default 10 seconds; fixture now allows 60 seconds. An initial browser login wait timed out under concurrent installation load; test now waits for and checks the login response. A later logout assertion expected a heading named `Sign in`, but actual UI heading is `Welcome back`; corrected the test to verify the sign-in control and HTTP 401 session state. Security test initially hit a MongoDB launch timeout; rerun passed.

No historical milestone is declared complete. Legacy extended UI fixtures, Linux, Firefox/WebKit, live Entra and a deployment platform remain unverified. Existing consumer route files are not automatically edited by a package update: remove old `runtime` exports and update package dist; move the builder stylesheet import into the CMS layout. Host root layouts/metadata outside the CMS need their own Suspense boundaries if they access uncached request data.

Repository compatibility corrections and the requested builder/prerender checks are complete for the tested Windows/Chromium flows. Next action for an existing consuming application: update the rebuilt CMS packages, remove legacy `runtime` exports from its two CMS route files, keep the builder CSS import in the admin layout, and rerun its own build/browser checks. Any blocking-prerender stack in its root layout or metadata outside the CMS boundary needs a separate host-level correction. See `docs/installation.md` for migration details; historical milestone status remains unknown.
