# Integration scope

CMS integration adds exactly three route entries beneath the host App Router: `(cms)/admin/layout.tsx`, `(cms)/admin/[[...segments]]/page.tsx` and `(cms)/api/cms/[[...segments]]/route.ts`. The host owns its root layout, providers and public routes. Custom views and field components use registries, rather than extra CMS routes.

Keep database adapters, credentials and server configuration outside client exports. Server-only Next entry points must retain `server-only`. Pass only serializable data and registered client component references across the server/client boundary. Database connections are lazy; builds must not require live production credentials or a database.

The snapshot includes functionality beyond Phase 1. Its presence is not evidence that later milestones or production readiness have been verified.
