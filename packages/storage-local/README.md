# @next-content-cms/storage-local

Persistent filesystem media storage adapter for Next Content CMS.

## Installation

```sh
npm install @next-content-cms/storage-local
```

These commands apply after the first public release. Before publication, use the workspace's packed tarballs.

## Usage

```ts
import { localStorage } from '@next-content-cms/storage-local';

const storage = localStorage({
  directory: '/absolute/path/to/persistent/media',
  persistent: true,
});
```

Use an absolute path on your operating system. Production requires an explicitly persistent volume. Uploaded media is runtime data and is excluded from deployment tracing. Ephemeral serverless storage is not a persistent media backend.

## Compatibility

Node.js >=22.23.4. Tested baseline: Node.js 22.23.4, Next.js 16.4.6, React / React DOM 19.3.1. UI packages declare the supported React peer ranges; the Next adapter declares its Next peer range. TypeScript declarations accompany compiled library exports.

## License

MIT. See the included LICENSE file for the original attribution and terms.
