import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";

import { readJsonFile, stableStringify } from "./json-utils.js";

type Args = {
  component?: string;
  current?: string;
  next?: string;
};

const jsonReportPath = "design-system/reports/components/component-spec-diff.json";
const markdownReportPath = "design-system/reports/components/component-spec-diff.md";

/**
 * component 이름을 spec 파일명으로 쓰기 좋은 kebab-case로 변환합니다.
 */
function toKebabCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

/**
 * 비교할 current/next component spec 경로를 CLI 인자에서 읽습니다.
 */
function parseArgs(argv: string[]): Args {
  const args: Args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item === "--component") args.component = argv[index + 1];
    if (item === "--current") args.current = argv[index + 1];
    if (item === "--next") args.next = argv[index + 1];
  }
  return args;
}

/**
 * component spec JSON을 field path 단위로 평탄화합니다.
 */
function flatten(value: unknown, path: string[], output: Map<string, string>): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => flatten(item, [...path, String(index)], output));
    return;
  }
  if (value && typeof value === "object") {
    for (const [key, child] of Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) {
      flatten(child, [...path, key], output);
    }
    return;
  }
  output.set(path.join("."), stableStringify(value));
}

/**
 * 현재 component spec과 최신 component spec의 field-level diff를 계산합니다.
 */
function diffSpecs(current: Map<string, string>, next: Map<string, string>) {
  const added = [...next.entries()].filter(([path]) => !current.has(path)).map(([path, value]) => ({ path, value }));
  const removed = [...current.entries()].filter(([path]) => !next.has(path)).map(([path, value]) => ({ path, value }));
  const changed = [...next.entries()]
    .filter(([path, value]) => current.has(path) && current.get(path) !== value)
    .map(([path, nextValue]) => ({ path, currentValue: current.get(path), nextValue }));
  return {
    added: added.sort((a, b) => a.path.localeCompare(b.path)),
    removed: removed.sort((a, b) => a.path.localeCompare(b.path)),
    changed: changed.sort((a, b) => a.path.localeCompare(b.path)),
  };
}

/**
 * component spec diff 결과를 리뷰 가능한 markdown report로 변환합니다.
 */
function markdown(report: ReturnType<typeof diffSpecs>, currentPath: string, nextPath: string): string {
  return [
    "# Component Spec Diff",
    "",
    `- Current: \`${currentPath}\``,
    `- Next: \`${nextPath}\``,
    `- Added fields: ${report.added.length}`,
    `- Removed fields: ${report.removed.length}`,
    `- Changed fields: ${report.changed.length}`,
    "",
    "## Changed",
    "",
    report.changed.length
      ? report.changed.map((item) => `- \`${item.path}\`: \`${item.currentValue}\` -> \`${item.nextValue}\``).join("\n")
      : "- None",
    "",
    "## Added",
    "",
    report.added.length ? report.added.map((item) => `- \`${item.path}\`: \`${item.value}\``).join("\n") : "- None",
    "",
    "## Removed",
    "",
    report.removed.length ? report.removed.map((item) => `- \`${item.path}\`: \`${item.value}\``).join("\n") : "- None",
    "",
  ].join("\n");
}

/**
 * Figma MCP로 새로 받은 component spec과 현재 spec을 비교합니다.
 */
async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const current = args.current ?? (args.component ? `design-system/components/${toKebabCase(args.component)}.json` : undefined);
  if (!current || !args.next) {
    throw new Error("Provide --component Button --next path/to/latest-button.json or --current path --next path.");
  }

  const currentMap = new Map<string, string>();
  const nextMap = new Map<string, string>();
  flatten(await readJsonFile(current), [], currentMap);
  flatten(await readJsonFile(args.next), [], nextMap);
  const diff = diffSpecs(currentMap, nextMap);
  const report = {
    current,
    next: args.next,
    currentFieldCount: currentMap.size,
    nextFieldCount: nextMap.size,
    ...diff,
  };

  await mkdir(dirname(jsonReportPath), { recursive: true });
  await writeFile(jsonReportPath, `${JSON.stringify(report, null, 2)}\n`);
  await writeFile(markdownReportPath, markdown(diff, current, args.next));
  console.log(`Generated component spec diff. Added: ${diff.added.length}. Removed: ${diff.removed.length}. Changed: ${diff.changed.length}.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
