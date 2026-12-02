# @next-content-cms/core

Configuration, domain operations, field validation and authorization for Next Content CMS.

## Installation

```sh
npm install @next-content-cms/core @next-content-cms/db-mongodb
```

These commands apply after the first public release. Before publication, use the workspace's packed tarballs.

## Usage

```ts
import { defineConfig, getCMS } from '@next-content-cms/core';
import { mongodbAdapter } from '@next-content-cms/db-mongodb';

const config = defineConfig({
  database: mongodbAdapter({
    uri: process.env.MONGODB_URI ?? '',
    databaseName: process.env.MONGODB_DATABASE ?? '',
  }),
  collections: [{ slug: 'posts', fields: [{ name: 'title', type: 'text', required: true }] }],
});
const cms = getCMS(config);
```

Keep server configuration and database adapters out of client bundles. Public type contracts are available through @next-content-cms/core/types. Password authentication and Microsoft Entra SSO are mutually exclusive.

## Compatibility

Node.js >=22.23.4. Tested baseline: Node.js 22.23.4, Next.js 16.4.6, React / React DOM 19.3.1. UI packages declare the supported React peer ranges; the Next adapter declares its Next peer range. TypeScript declarations accompany compiled library exports.

## License

MIT. See the included LICENSE file for the original attribution and terms.
