# Engels–Stahler deployment instructions

## GitHub Pages release verification

A local build and a successful `git push` do not prove that the public family site has updated. Never report a deployment as live until the cache-busted public HTML matches the generated local HTML.

After changing the archive or site:

1. Build both editions from this directory.
   ```bash
   research/.venv/bin/python build.py
   research/.venv/bin/python public_site.py
   ```
2. Commit and push the generated files from `sites/github-pages`.
3. Record the pushed commit.
   ```bash
   git -C sites/github-pages rev-parse HEAD
   git -C sites/github-pages ls-remote origin refs/heads/main
   ```
4. Fetch the public page with a fresh query string and no-cache header. Do not use a cached browser tab as deployment evidence.
   ```bash
   check="$(date +%s)-$(git -C sites/github-pages rev-parse --short HEAD)"
   curl -L --fail --silent --show-error -H 'Cache-Control: no-cache' \
     "https://dengels0070.github.io/engels-stahler/index.html?check=$check" \
     -o /tmp/engels-stahler-live.html
   sha256sum /tmp/engels-stahler-live.html sites/github-pages/index.html
   ```
5. Treat the deployment as complete only when the two SHA-256 hashes are identical. Retry for up to 90 seconds because GitHub Pages propagation can lag behind the push. If the hashes differ, say that the push succeeded but the public deployment is still pending.
6. Run a public smoke check for every change-specific marker and for removed UI text. For this archive, the check must include the new FamilySearch IDs when those records were changed and must confirm that `Research leads` and `research-leads` are absent from the live HTML and `app.js`.

The generated page must include an `engels-build` meta marker and content-hashed query strings for `app.js` and `style.css`. A fixed asset version can leave an already-open browser on an older bundle. If the marker or asset hash does not change after a content update, stop and fix `public_site.py` before publishing.

When a change adds or reconnects family members, verify the rendered fan chart in Chrome as well as the HTML JSON. The expected names must be visibly present in the chart or in the intended search/profile surface. Record the visible labels in the release check. Presence of a person ID in `index.html` alone does not prove that the person is connected to the visible tree.

A `git push` receipt, a changed `Last-Modified` header, or a successful local build alone is insufficient evidence of a live update.
