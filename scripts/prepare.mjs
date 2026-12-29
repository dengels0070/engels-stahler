import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, writeFileSync } from "node:fs";

const archive = readFileSync("archive.json", "utf8");
const { people } = JSON.parse(archive);
assert(!/privatePortrait|data:image|file:\/\/|\/Users\/|Research leads|research-leads/i.test(archive), "Expected the public archive");
assert(!/\b\d{3}[- ]\d{2}[- ]\d{4}\b|\b\d{3}[- ]\d{3}[- ]\d{4}\b/.test(archive), "Check the archive for personal numbers");
assert.equal(people["1"].name, "Danny Engels");
assert(/^\d{4}$/.test(people["1"].birth), "Only a birth year belongs in the home profile");

const assets = ["app.js", "map.js", "style.css", "OFL.txt", "Engels-Stahler-Family.pdf", "fan.svg", "family-tree.png", "normal.ttf", "italic.ttf"];
const media = new Set(archive.match(/media\/[\w-]+\.(?:jpg|png)/g));
assert.deepEqual(
  readdirSync("public")
    .filter((name) => name !== "version.json")
    .toSorted(),
  [...assets, "media"].toSorted(),
);
assert.deepEqual(new Set(readdirSync("public/media").map((name) => "media/" + name)), media, "Public media must match the archive");

// Use the same edition ID locally and in Actions. Include assets whose URLs stay
// fixed so a photo change also triggers the stale-tab recovery code.
const hash = createHash("sha256");
const inputs = [
  "archive.json",
  "package.json",
  "pnpm-lock.yaml",
  "next.config.ts",
  "postcss.config.mjs",
  "tsconfig.json",
  "scripts/prepare.mjs",
  "scripts/embed-archive.mjs",
  ...readdirSync("src", { recursive: true }).map((name) => "src/" + name),
  ...[...assets, ...media].map((name) => "public/" + name),
];
for (const file of inputs.toSorted()) {
  const stat = lstatSync(file);
  if (stat.isDirectory()) continue;
  assert(stat.isFile(), "Expected a regular file at " + file);
  hash.update(file + "\0" + stat.size + "\0").update(readFileSync(file));
}
const build = hash.digest("hex").slice(0, 12);
writeFileSync("public/version.json", JSON.stringify({ build }) + "\n");
console.log("Public edition", build, media.size, "media files");
