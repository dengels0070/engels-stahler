# Engels & Stahler

A family history in records, photographs and stories.

https://dengels0070.github.io/engels-stahler/

## How the site runs

This repository holds the static site published by GitHub Pages. The family tree uses the Next.js App Router, React and TypeScript. The editable application and the private family archive are maintained separately.

- [index.html](index.html) contains the public archive and loads the application.
- [Compiled assets](_next/static/chunks/) contain the interactive charts, expandable branches, profiles and record viewer.
- [app.js](app.js) helps older tabs recover after a release. [version.json](version.json) identifies the current build.
