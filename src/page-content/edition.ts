import { readFileSync } from "node:fs";

export const { build }: { build: string } = JSON.parse(readFileSync("public/version.json", "utf8"));
