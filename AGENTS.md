# Repository instructions

Next Content CMS is a reusable package-based CMS for existing Next.js applications. Phase 1 provides integration and diagnostics; do not confuse it with the later authenticated content engine.

Read docs/context.md, docs/handoff.md and the current task in docs/implementation-plan.md before changes. Preserve the three-file CMS mount and server/client boundaries described in docs/scope.md. Do not mark a milestone complete without its exit evidence. Record exact checks, failures and the next action in docs/handoff.md. Do not expose credentials in source, logs or client exports.

Use `pnpm install`, `pnpm build`, `pnpm typecheck`, `pnpm test`, `pnpm test:mongodb`, `pnpm test:consumers`. Build before tests that import package dist outputs. The MongoDB test launches an isolated real server; consumer tests use temporary external npm installations. Use `pnpm dev` for the playground after building packages. See docs/installation.md for compatibility and docs/verification.md for evidence. Keep docs/context.md and docs/handoff.md current at task boundaries. Read nested AGENTS.md files before changing their directory contents.
