# @next-content-cms/cli

Install, diagnose and maintain Next Content CMS in an existing Next.js App Router application.

## Installation

```sh
npx @next-content-cms/cli help
```

These commands apply after the first public release. Before publication, use the workspace's packed tarballs.

## Usage

```sh
npx @next-content-cms/cli init
# Review the preview; apply only to the intended host application.
npx @next-content-cms/cli init --apply
npx @next-content-cms/cli doctor
```

init preserves host layouts and creates three CMS route entries, server configuration and ownership metadata under .next-content-cms. Configure MongoDB through ignored server environment files. Choose password authentication or Microsoft Entra, never both. The installer refuses to overwrite customized owned files. Existing legacy installations need a separate rename migration.

## Compatibility

Node.js >=22.23.4. Tested baseline: Node.js 22.23.4, Next.js 16.4.6, React / React DOM 19.3.1. UI packages declare the supported React peer ranges; the Next adapter declares its Next peer range. TypeScript declarations accompany compiled library exports.

## License

MIT. See the included LICENSE file for the original attribution and terms.
