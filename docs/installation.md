# Compatibility and local development

The target baseline is Node.js 22.23.4, pnpm 11.25.0, Next.js 16.4.6 and React / React DOM 19.3.1. `.nvmrc` records the target Node. Select that version before running checks; changing this file does not change a machine's global Node installation. Next's installed package declares Node >=20.9.0, but that declaration alone is not runtime validation.

Run `pnpm install`, `pnpm build`, `pnpm typecheck`, `pnpm test`, `pnpm test:mongodb`, `pnpm test:consumers`, then `pnpm test:runtime`. The browser check requires Playwright Chromium (`pnpm exec playwright install chromium`). Build before tests that import package dist or start the production playground. Consumer tests install packed packages into temporary external npm projects and build with Turbopack; set `CMS_TEST_WEBPACK=1` to check Webpack separately.

Run `pnpm dev` after building packages. Configure `MONGODB_URI` and `MONGODB_DATABASE` in the playground's ignored `.env.local` or server environment. Local development supports initial user setup through `/admin`; production requires operator bootstrap. Never use production database credentials for these tests. MongoDB/browser tests start isolated real MongoDB processes.

Optional local media requires `CMS_MEDIA_DIR`, an absolute path to a persistent runtime volume. Uploaded content is deliberately excluded from static deployment tracing; provision and back up the volume independently. Ephemeral/serverless filesystems are not persistent media storage.

Keep exactly the three CMS route entries described in [scope](scope.md). Server config imports `server-only`; database and credentials must not enter browser exports. Host routes retain their root layout. There is no static-export deployment support for these dynamic routes.

## Cache Components

`cacheComponents: true` rejects explicit segment configuration such as `export const runtime = 'nodejs'`, even though Node is the default. Generated CMS pages and handlers therefore omit this export. `createAdminPage` owns a Suspense boundary and calls `connection()` before request data and database access. Keep authentication and permissions uncached. The playground also enables `partialPrefetching: true`, as recommended by Next 16.4.6.

For an already-installed CMS, updating package code alone does not edit your existing route files. Remove the old `runtime` declaration from both CMS `page.tsx` and `route.ts`, then update/rebuild `@next-content-cms/next` and `@next-content-cms/cli` from this source. Preserve any customized imports and registries; the installer intentionally refuses to overwrite modified installations. No fourth `loading.tsx` route entry is required. Retain the default Node deployment; Edge is unsupported by the database and local storage adapters.

Suspense streams the admin response. Unknown admin paths still render Next's not-found UI and `noindex`, but may use HTTP 200 if response headers were already committed. Unknown REST endpoints continue returning HTTP 404.

## Page builder styles and prerendering

The client editor entry imports its global and module CSS before the lazy editor loads. The installer also places the public builder stylesheet import in the persistent admin layout, outside the request-dependent page. Existing installations should keep `import '@next-content-cms/page-builder/styles.css'` alongside the admin stylesheet in their CMS `layout.tsx` and use the rebuilt page-builder package. The module stylesheet is copied into `dist/visual/admin` during the package build and included in the packed `dist` directory.

The CMS page now suspends before awaiting params, cookies or database operations and explicitly enters request time with `connection()`. Do not work around blocking prerender errors by caching session data or adding incompatible route flags. Host root layouts, metadata and public pages still need their own request-data boundaries if they access cookies, headers or uncached data outside the CMS subtree.

The restored playground is a minimal integration fixture, not a reconstruction of the absent historical rich-text, tenant, extension and builder fixtures used by the legacy `test:ui` suite. Use `test:runtime` for the production browser compatibility check. See [verification](verification.md) for actual evidence and limits.
