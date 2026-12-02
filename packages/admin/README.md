# @next-content-cms/admin

React administration components and scoped styles for Next Content CMS.

## Installation

```sh
npm install @next-content-cms/admin
```

These commands apply after the first public release. Before publication, use the workspace's packed tarballs.

## Usage

```ts
import { AdminLayout } from '@next-content-cms/admin';
import '@next-content-cms/admin/styles.css';

export default AdminLayout;
```

For a Next.js integration, use the CLI or @next-content-cms/next/admin. Browser components are exposed through @next-content-cms/admin/client; serializable contracts through @next-content-cms/admin/types. Customize the accent with --cms-accent, --cms-accent-hover and --cms-accent-text on .ncc-admin.

## Compatibility

Node.js >=22.23.4. Tested baseline: Node.js 22.23.4, Next.js 16.4.6, React / React DOM 19.3.1. UI packages declare the supported React peer ranges; the Next adapter declares its Next peer range. TypeScript declarations accompany compiled library exports.

## License

MIT. See the included LICENSE file for the original attribution and terms.
