# @next-content-cms/page-builder

Optional visual editor and separate public renderer for Next Content CMS.

## Installation

```sh
npm install @next-content-cms/page-builder
```

These commands apply after the first public release. Before publication, use the workspace's packed tarballs.

## Usage

```ts
// Collection configuration
import { builderField } from '@next-content-cms/page-builder';

const fields = [{ name: 'title', type: 'text', required: true }, builderField()];
```

Register BuilderField from @next-content-cms/page-builder/editor in the admin field component map under pageBuilder, and pass that map to createAdminPage. Import @next-content-cms/page-builder/styles.css in the admin layout. The client entry also loads editor/module styles before lazy editor chunks. Public rendering is exposed separately through @next-content-cms/page-builder/renderer; do not import editor code into public routes.

## Compatibility

Node.js >=22.23.4. Tested baseline: Node.js 22.23.4, Next.js 16.4.6, React / React DOM 19.3.1. UI packages declare the supported React peer ranges; the Next adapter declares its Next peer range. TypeScript declarations accompany compiled library exports.

## License

MIT. See the included LICENSE file for the original attribution and terms.
