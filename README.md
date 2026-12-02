# Next Content CMS

A reusable, TypeScript-first CMS for existing Next.js App Router applications. The host keeps its layouts and public routes; the CMS mounts through three route files and separately packaged server, admin and page-builder components.

Includes collections, validation, access policies, drafts/publication, version history, local password authentication or Microsoft Entra SSO, media storage and an optional visual page builder. Authentication modes are mutually exclusive. The interface uses neutral surfaces and a configurable accent, without organization-specific branding.

## Packages

| Package | Responsibility |
| --- | --- |
| `@next-content-cms/core` | Configuration, content operations and access policies |
| `@next-content-cms/next` | Next.js admin and REST integration |
| `@next-content-cms/admin` | Admin UI and styles |
| `@next-content-cms/db-mongodb` | MongoDB adapter |
| `@next-content-cms/storage-local` | Persistent local media adapter |
| `@next-content-cms/page-builder` | Visual editor and public renderer |
| `@next-content-cms/cli` | `next-content-cms` installation and diagnostics command |

These packages are local workspace artifacts; they have not been published or reserved on npm. See [publishing preparation](docs/PUBLISHING.md), [contributing](CONTRIBUTING.md) and [security reports](SECURITY.md).

## Development

Compatibility baseline: Node.js 22.23.4, Next.js 16.4.6, React 19.3.1 and pnpm 11.25.0. Select the Node version recorded in `.nvmrc`, then run `pnpm install`, `pnpm build`, and `pnpm dev`. Open `/admin` for the CMS. See [verification](docs/verification.md) for checked flows and limits. On Windows, use `corepack.cmd pnpm` when pnpm is not on PATH.

Configure the playground's ignored server environment with `MONGODB_URI` and `MONGODB_DATABASE`, then open `/admin`. See [installation](docs/installation.md), [integration scope](docs/scope.md), [architecture](docs/architecture.md) and [verification](docs/verification.md).

Package imports and CLI-generated files use the new name. Existing installations need the explicit [rename migration](docs/rename-migration.md); changing a package name does not migrate a database or an installed application's routes.
