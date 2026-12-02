# Contributing

Use Node.js 22.23.4 and the pnpm version declared in `package.json`. Keep server-only configuration, identity data and database credentials out of browser exports. Preserve the three-file CMS mount in existing Next.js hosts.

```sh
pnpm install --frozen-lockfile
pnpm build
pnpm typecheck
pnpm test
pnpm test:mongodb
pnpm test:oidc
pnpm test:consumers
pnpm exec playwright install chromium
pnpm test:runtime
```

Build before tests importing package dist. MongoDB tests launch isolated real processes; consumer checks install local tarballs into temporary external npm projects. Tests must not require a real Entra tenant or production credentials. Keep changes focused, document public contract changes and include relevant success/failure coverage.

See [publishing](docs/PUBLISHING.md) for release checks and [scope](docs/scope.md) for integration boundaries. Do not commit `.env`, uploads, tokens, test databases or `.artifacts`.
