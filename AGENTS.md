# Family tree frontend

This is the public source repository. Keep the private archive, local export tools, credentials and unpublished media outside it. Use only the reviewed public edition for data updates. Review the staged diff before pushing.

Edit the application in `src/`. Run `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm format:check`, `pnpm build` and `pnpm test:export`. The export test uses Chrome. For family changes, check the visible names, links and uncertainty labels on both desktop and mobile. Preserve existing deep links.

Commit the source and approved inputs only. GitHub Actions publishes `out/` after tests pass on main. Check the deployment run and the public URL before reporting a release. Compare the cache-busted homepage SHA-256 with the build and check the affected interactions on the live site. Keep the build marker and versioned asset URLs in sync.
