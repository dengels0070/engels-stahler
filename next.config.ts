import { readFileSync } from "node:fs";

import type { NextConfig } from "next";

const config: NextConfig = {
  output: "export",
  generateBuildId: async () => JSON.parse(readFileSync("public/version.json", "utf8")).build,
  basePath: "/engels-stahler",
  devIndicators: false,
  turbopack: { root: process.cwd() },
};

export default config;
