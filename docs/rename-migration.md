# Next Content CMS rename

The project is now product-neutral. This is a breaking package/namespace rename, not an in-place database migration. No external application or database was modified.

| Previous identifier | Current identifier |
| --- | --- |
| J&J CMS | Next Content CMS |
| `@jnjcms/*` | `@next-content-cms/*` |
| `jnjcms` command | `next-content-cms` |
| `.jnjcms/` installation metadata | `.next-content-cms/` |
| `jnj-*` CSS classes / variables | `ncc-*` |
| `jnjcms_*` session cookies | `next-content-cms_*` |
| `_jnjcms_*` internal MongoDB collections | `_next-content-cms_*` |
| `JNJ_TEST_*` test variables | `CMS_TEST_*` |

For new installations, build and pack the workspace packages, then use the renamed CLI and imports. Tarballs are named `next-content-cms-<package>-<version>.tgz`. Default `/admin` and `/api/cms` mounts remain unchanged. The physical workspace directory can retain any name.

For existing installations, back up configuration, metadata and database first. Update all package dependencies/imports together, CSS overrides, script invocations and custom component registries. Session cookies and browser preference keys have changed; users must sign in again and may need to reselect theme/preferences.

Internal MongoDB collections contain users, sessions, OIDC state, identity links, revisions and other system records. On an existing database, plan an offline rename of collections with the old prefix to the new prefix, checking for destination collisions and preserving indexes. Content collection slugs remain unchanged. Do not point a new installation at an unmigrated database and assume old identities/history have moved automatically.

Installer metadata contains file ownership hashes. Renaming the metadata directory alone does not update those hashes when imports or generated headers change. Do not run `init --apply` over a customized legacy mount; reconcile generated files and ownership metadata as a separate migration. No automatic legacy migration is claimed here.

The previous consumer-only npm lockfile and source archive were preserved under ignored `.artifacts/legacy/`; pnpm is the workspace's package manager. Historical handoff and verification records retain their original names as evidence. Original license attribution remains intact.
