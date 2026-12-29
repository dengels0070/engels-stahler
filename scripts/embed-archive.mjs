import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";

// Keep the existing research tools' #archive contract without also shipping a
// second copy through the React Server Components payload on every page load.
const path = "out/index.html";
const html = await readFile(path, "utf8");
const archive = await readFile("archive.json", "utf8");
JSON.parse(archive);
assert.equal(html.split("</head>").length, 2);
assert(!html.includes('id="archive"'));
const script = '<script id="archive" type="application/json">' + archive.replaceAll("<", "\\u003c") + "</script>";
await writeFile(
  path,
  html.replace("</head>", () => script + "</head>"),
);

const { build } = JSON.parse(await readFile("out/version.json", "utf8"));
assert(html.includes(`name="engels-build" content="${build}"`));
for (const file of ["app.js", "style.css"]) assert(html.includes(`${file}?v=${build}`));
