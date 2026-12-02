# @next-content-cms/db-mongodb

Lazy MongoDB database adapter for Next Content CMS.

## Installation

```sh
npm install @next-content-cms/db-mongodb @next-content-cms/core
```

These commands apply after the first public release. Before publication, use the workspace's packed tarballs.

## Usage

```ts
import { mongodbAdapter } from '@next-content-cms/db-mongodb';

const database = mongodbAdapter({
  uri: process.env.MONGODB_URI ?? '',
  databaseName: process.env.MONGODB_DATABASE ?? '',
});
```

Importing configuration does not connect to MongoDB. Connections are opened on demand. Keep credentials server-side. Tests use isolated real MongoDB instances. Existing installations from the previous product namespace require an explicit internal collection migration; package renaming does not migrate data.

## Compatibility

Node.js >=22.23.4. Tested baseline: Node.js 22.23.4, Next.js 16.4.6, React / React DOM 19.3.1. UI packages declare the supported React peer ranges; the Next adapter declares its Next peer range. TypeScript declarations accompany compiled library exports.

## License

MIT. See the included LICENSE file for the original attribution and terms.
