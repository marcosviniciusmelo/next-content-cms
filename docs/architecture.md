# Architecture (M0)

## Baseline

The repository began as a planning document only. The initial workspace uses `core`, `next`, `db-mongodb`, `admin`, and `cli`; optional subsystems remain internal until their contracts warrant extraction. The Next.js playground is an integration fixture, not the source of published package APIs.

## Dependencies

```text
db-mongodb -> core
admin -> core (browser-safe contracts)
next -> core, admin
cli -> public package contracts
consumer -> published packages
```

Core owns config, schemas, domain errors, operations, access checks, hooks and adapter contracts. Concrete storage belongs in adapters. REST and Local API must converge on core operations. The request identity/capabilities are scoped to each call; immutable config/pools may be process scoped.

For M2 local authentication, `core/auth` constructs immutable request contexts and orchestrates Argon2id password verification through explicit MongoDB adapter capabilities. MongoDB stores user password hashes, opaque-session hashes/expiry and database-backed login counters; no raw credential, session token or identity is process-global. HTTP cookie/CSRF mapping remains in the Next adapter work.

## Next.js integration

A consumer receives three CMS route entries: `(cms)/admin/layout.tsx`, `(cms)/admin/[[...segments]]/page.tsx`, and `(cms)/api/cms/[[...segments]]/route.ts`. The admin catch-all renders views through package code. The API catch-all exports supported methods through a Node.js handler. Existing root layouts are inherited; route groups do not isolate global styles or auth providers. Public page rendering stays opt-in.

## Runtime and boundaries

Database connections are created lazily through an injected adapter. Importing config or a package must not connect. Browser-safe exports contain types/serializable config only; server secrets and MongoDB driver modules cannot flow through client entry points. Admin and future editor code are optional and do not enter public route bundles.

## Initial limitation

M1 implements configuration validation, lazy MongoDB connectivity, public admin foundation rendering, generic HTTP liveness, CLI installation and diagnostics. Authentication, collection operations and persistent CMS content behavior remain M2+. See installation.md and verification.md for the tested baseline and evidence.
