import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { flattenTokenMap, readJsonFile, stableStringify, type JsonValue } from "./json-utils.js";

type Args = {
  current: string;
  next?: string;
};

const jsonReportPath = "design-system/reports/tokens/figma-token-diff.json";
const markdownReportPath = "design-system/reports/tokens/figma-token-diff.md";

/**
 * 현재 dump와 최신 dump 경로를 CLI 인자에서 읽습니다.
 */
function parseArgs(argv: string[]): Args {
  const args: Args = { current: "design-system/tokens/figma/variables.raw.json" };
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item === "--current") args.current = argv[index + 1] ?? args.current;
    if (item === "--next") args.next = argv[index + 1];
  }
  return args;
}

/**
 * 현재 token map과 최신 token map을 비교해 added/removed/changed token을 계산합니다.
 */
function diffMaps(current: Map<string, JsonValue>, next: Map<string, JsonValue>) {
  const added = [...next.entries()]
    .filter(([name]) => !current.has(name))
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const removed = [...current.entries()]
    .filter(([name]) => !next.has(name))
    .map(([name, value]) => ({ name, value }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const changed = [...next.entries()]
    .filter(([name, value]) => current.has(name) && stableStringify(current.get(name)) !== stableStringify(value))
    .map(([name, nextValue]) => ({ name, currentValue: current.get(name), nextValue }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { added, removed, changed };
}

/**
 * token diff 결과를 리뷰 가능한 markdown report로 변환합니다.
 */
function markdown(report: ReturnType<typeof diffMaps>, currentPath: string, nextPath: string): string {
  return [
    "# Figma Token Diff",
    "",
    `- Current: \`${currentPath}\``,
    `- Next: \`${nextPath}\``,
    `- Added: ${report.added.length}`,
    `- Removed: ${report.removed.length}`,
    `- Changed: ${report.changed.length}`,
    "",
    "## Added",
    "",
    report.added.length ? report.added.map((item) => `- \`${item.name}\`: \`${String(item.value)}\``).join("\n") : "- None",
    "",
    "## Removed",
    "",
    report.removed.length ? report.removed.map((item) => `- \`${item.name}\`: \`${String(item.value)}\``).join("\n") : "- None",
    "",
    "## Changed",
    "",
    report.changed.length
      ? report.changed.map((item) => `- \`${item.name}\`: \`${String(item.currentValue)}\` -> \`${String(item.nextValue)}\``).join("\n")
      : "- None",
    "",
  ].join("\n");
}

/**
 * JSON report와 markdown report를 함께 씁니다.
 */
async function writeReports(value: unknown, markdownValue: string): Promise<void> {
  await mkdir(dirname(jsonReportPath), { recursive: true });
  await writeFile(jsonReportPath, `${JSON.stringify(value, null, 2)}\n`);
  await writeFile(markdownReportPath, markdownValue);
}

/**
 * Figma MCP로 새로 받은 variables dump와 현재 dump를 비교합니다.
 */
async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (!args.next) {
    throw new Error("Provide --next path/to/latest-figma-variables.raw.json. Read the latest dump with Figma MCP first.");
  }

  const current = flattenTokenMap(await readJsonFile(args.current));
  const next = flattenTokenMap(await readJsonFile(args.next));
  const diff = diffMaps(current, next);
  const report = {
    current: args.current,
    next: args.next,
    currentCount: current.size,
    nextCount: next.size,
    ...diff,
  };

  await writeReports(report, markdown(diff, args.current, args.next));
  console.log(`Generated Figma token diff. Added: ${diff.added.length}. Removed: ${diff.removed.length}. Changed: ${diff.changed.length}.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
