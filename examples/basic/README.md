# Basic consumer example

The executable example is `apps/playground`: it consumes only public package exports and mounts the CMS through three files. Run `pnpm build` followed by `pnpm dev` from the repository root.

For a clean consumer without workspace links, run `pnpm test:consumers`. The script prints temporary fixture paths and builds both root-app and src-app applications from npm tarballs. It also demonstrates custom prefixes, basePath and public view registration without more App Router files. See `docs/installation.md` for manual and CLI setup.
