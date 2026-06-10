import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, dirname, extname, join, normalize } from "node:path";

import { isPathInside, loadDesignSystemConfig } from "./design-system-config.js";

export type StyleViolation = {
  filePath: string;
  line: number;
  kind: "hardcoded-color" | "tailwind-default-palette" | "hardcoded-px";
  value: string;
};

export type MissingStory = {
  componentPath: string;
  expected: string[];
};

const sourceExtensions = new Set([".ts", ".tsx", ".js", ".jsx"]);
const defaultPalettePattern =
  /\b(?:bg|text|border|ring|from|via|to|fill|stroke|decoration|outline)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
const hexPattern = /#[0-9a-fA-F]{3,8}\b/g;
const colorFunctionPattern = /\b(?:rgb|rgba|hsl|hsla)\([^)]*\)/g;
const directPxPattern = /(?<![\w-])-?\d+(?:\.\d+)?px\b/g;

/**
 * 디렉터리 안의 파일을 재귀적으로 수집합니다.
 */
async function listRecursive(dir: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = join(dir, entry.name);
      return entry.isDirectory() ? listRecursive(fullPath) : [fullPath];
    }),
  );
  return files.flat().sort((a, b) => a.localeCompare(b));
}

/**
 * audit 대상이 되는 component source 파일인지 판정합니다.
 */
function shouldInspectSource(filePath: string, componentDir: string): boolean {
  const normalized = normalize(filePath);
  const ext = extname(normalized);
  if (!sourceExtensions.has(ext)) return false;
  if (!isPathInside(normalized, componentDir)) return false;
  if (/\.(stories|test|spec)\.[tj]sx?$/.test(normalized)) return false;
  if (basename(normalized) === "index.ts") return false;
  return true;
}

/**
 * import, comment처럼 style violation으로 오인하기 쉬운 줄을 제외합니다.
 */
function isIgnorableLine(line: string): boolean {
  const trimmed = line.trim();
  return trimmed.startsWith("//") || trimmed.startsWith("*") || trimmed.startsWith("import ");
}

/**
 * 한 줄에서 정규식에 매칭된 값을 모두 수집합니다.
 */
function collectMatches(pattern: RegExp, line: string): string[] {
  return [...line.matchAll(pattern)].map((match) => match[0]);
}

/**
 * component 코드에서 token migration 원칙을 깨는 hardcoded style 사용을 찾습니다.
 */
export async function collectStyleViolations(paths?: string[]): Promise<StyleViolation[]> {
  const { componentDir } = await loadDesignSystemConfig();
  const sourcePaths = paths?.length ? paths : await listRecursive(componentDir);
  const files = sourcePaths.filter((filePath) => shouldInspectSource(filePath, componentDir));
  const violations: StyleViolation[] = [];

  for (const filePath of files) {
    const lines = (await readFile(filePath, "utf8")).split("\n");
    lines.forEach((line, index) => {
      if (isIgnorableLine(line)) return;
      const lineNumber = index + 1;

      for (const value of collectMatches(hexPattern, line)) {
        violations.push({ filePath, line: lineNumber, kind: "hardcoded-color", value });
      }
      for (const value of collectMatches(colorFunctionPattern, line)) {
        violations.push({ filePath, line: lineNumber, kind: "hardcoded-color", value });
      }
      for (const value of collectMatches(defaultPalettePattern, line)) {
        violations.push({ filePath, line: lineNumber, kind: "tailwind-default-palette", value });
      }
      for (const value of collectMatches(directPxPattern, line)) {
        if (value === "1px") continue;
        violations.push({ filePath, line: lineNumber, kind: "hardcoded-px", value });
      }
    });
  }

  return violations.sort((a, b) => `${a.filePath}:${a.line}`.localeCompare(`${b.filePath}:${b.line}`));
}

/**
 * component 파일명 기준으로 허용 가능한 Storybook story 파일 후보를 만듭니다.
 */
function storyCandidates(componentPath: string): string[] {
  const dir = dirname(componentPath);
  const name = basename(componentPath, extname(componentPath));
  return [join(dir, `${name}.stories.tsx`), join("stories", `${name}.stories.tsx`)];
}

/**
 * component 파일에 대응하는 Storybook story가 누락되었는지 검사합니다.
 */
export async function findMissingStories(paths?: string[]): Promise<MissingStory[]> {
  const { componentDir } = await loadDesignSystemConfig();
  const sourcePaths = paths?.length ? paths : await listRecursive(componentDir);
  const componentFiles = sourcePaths.filter((filePath) => shouldInspectSource(filePath, componentDir));

  return componentFiles
    .map((componentPath) => ({ componentPath, expected: storyCandidates(componentPath) }))
    .filter((item) => item.expected.every((storyPath) => !existsSync(storyPath)))
    .sort((a, b) => a.componentPath.localeCompare(b.componentPath));
}
