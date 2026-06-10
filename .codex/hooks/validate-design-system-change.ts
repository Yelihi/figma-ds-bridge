import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const watchedPrefixes = [
  "components/",
  "components/ui/",
  "src/components/",
  "design-system/",
];

const watchedExact = new Set([
  "tailwind.config.js",
  "tailwind.config.cjs",
  "tailwind.config.mjs",
  "tailwind.config.ts",
  "app/globals.css",
  "src/app/globals.css",
  "styles/globals.css",
  "src/styles/globals.css",
]);

const changedPaths = process.argv.slice(2);
const shouldValidate =
  changedPaths.length === 0 ||
  changedPaths.some((filePath) => watchedExact.has(filePath) || watchedPrefixes.some((prefix) => filePath.startsWith(prefix)));

if (!shouldValidate) {
  process.exit(0);
}

if (!existsSync("package.json")) {
  console.error("Design system validation skipped: package.json was not found.");
  process.exit(1);
}

const runner = existsSync("pnpm-lock.yaml") ? "pnpm" : "npm";
const args = runner === "pnpm" ? ["ds:validate"] : ["run", "ds:validate"];
const result = spawnSync(runner, args, { stdio: "inherit" });

process.exit(result.status ?? 1);
