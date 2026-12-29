# Engels & Stahler

[Explore the family tree](https://dengels0070.github.io/engels-stahler/) · [Deployment history](https://github.com/dengels0070/engels-stahler/actions/workflows/pages.yml)

## Frontend

This repository contains the editable Next.js App Router application. React and TypeScript power the charts, searchable branches and record viewer.

- [Application entry point](src/app/page.tsx) and [view navigation](src/components/family-app.tsx)
- [Fan chart and pedigree](src/components/chart.tsx), [expandable branches](src/components/branches.tsx) and [profiles](src/components/panel.tsx)
- [Archive indexing](src/lib/archive.ts) and [shareable links](src/lib/links.ts)
- [Public media and shared styles](public/)

## Run locally

Use the Node version in `.node-version` and the pnpm version in `package.json`. Run `pnpm install --frozen-lockfile`, then `pnpm dev`. Open [the local tree](http://127.0.0.1:3000/engels-stahler/).

Run `pnpm build` followed by `pnpm test:export` with Google Chrome installed to test the static export. The test serves local files through Playwright.

## Publish

Every push to `main` runs the [Pages workflow](.github/workflows/pages.yml). It checks the code, builds the static export, tests it in desktop and mobile Chrome, publishes only `out/`, then compares the live homepage with the tested HTML. To roll back a change, revert its commit on `main`.

The app builds from the already public `archive.json` and `public/` assets. The archive is embedded once in the page. Keep private originals, research files and the offline edition outside this repository. Only bring in updates that have passed the separate local privacy review.
