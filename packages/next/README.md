# @next-content-cms/next

Server-only Next.js App Router integration for the admin page and REST API.

## Installation

```sh
npm install @next-content-cms/next @next-content-cms/core @next-content-cms/db-mongodb @next-content-cms/admin server-only
```

These commands apply after the first public release. Before publication, use the workspace's packed tarballs.

## Usage

```ts
import { createAdminPage } from '@next-content-cms/next/admin';
import config from './cms.config';

export default createAdminPage(config);
```

The mount consists of an admin layout, an optional catch-all admin page and a REST catch-all route. Import createRESTHandlers from @next-content-cms/next/rest for the API; @next-content-cms/next/server exports server configuration helpers. Use the default Node runtime. With Cache Components, do not export runtime or other incompatible segment flags. The package owns the admin Suspense/request boundary.

## Compatibility

Node.js >=22.23.4. Tested baseline: Node.js 22.23.4, Next.js 16.4.6, React / React DOM 19.3.1. UI packages declare the supported React peer ranges; the Next adapter declares its Next peer range. TypeScript declarations accompany compiled library exports.

## License

MIT. See the included LICENSE file for the original attribution and terms.
