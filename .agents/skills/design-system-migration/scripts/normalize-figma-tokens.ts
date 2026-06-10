import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname } from "node:path";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

type NormalizedToken = {
  name: string;
  path: string[];
  category: string;
  tailwindPath: string[];
  value: JsonValue;
  type: string;
  source: string;
};

type UnmappedToken = {
  path: string;
  value: JsonValue;
  reason: string;
};

type TokenSource = {
  path: string;
  kind: "figma-mcp-variables";
};

const inputPriority: TokenSource[] = [
  { path: "design-system/tokens/figma/variables.raw.json", kind: "figma-mcp-variables" },
];
const outputPath = "design-system/tokens/normalized/tokens.json";
const docsPath = "design-system/docs/tokens.md";
const unmappedPath = "design-system/reports/tokens/unmapped-tokens.json";

const metadataKeys = new Set(["$type", "type", "$description", "description", "$extensions", "extensions"]);
const valueKeys = ["$value", "value"];

/**
 * JSON 값이 object record인지 확인합니다.
 */
function isRecord(value: JsonValue): value is { [key: string]: JsonValue } {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * Figma token path segment를 Tailwind token 이름에 맞는 kebab-case로 정규화합니다.
 */
function toKebabCase(value: string): string {
  return value
    .replace(/^\$/, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[\s_/]+/g, "-")
    .replace(/[^a-zA-Z0-9.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

/**
 * Figma variable name의 `/`, `.`, 공백 구분자를 normalized path 배열로 변환합니다.
 */
function pathFromName(value: string): string[] {
  return value.split(/[./]+/).flatMap((segment) => segment.split("/")).map(toKebabCase).filter(Boolean);
}

/**
 * token 값, 명시 타입, path 이름을 함께 보고 design token type을 추론합니다.
 */
function inferType(path: string[], value: JsonValue, explicitType?: string): string {
  if (explicitType) return explicitType.replace(/^\$/, "").toLowerCase();
  const joined = path.join(".");
  if (typeof value === "string" && /^(#|rgb\(|rgba\(|hsl\(|hsla\()/i.test(value)) return "color";
  if (/color|colour|fill|stroke/i.test(joined)) return "color";
  if (/radius|radii|border-radius/i.test(joined)) return "borderRadius";
  if (/spacing|space|gap|padding|margin/i.test(joined)) return "spacing";
  if (/font-size/i.test(joined)) return "fontSize";
  if (/line-height/i.test(joined)) return "lineHeight";
  if (/font-family|font/i.test(joined)) return "fontFamily";
  if (/shadow|elevation/i.test(joined)) return "boxShadow";
  if (/opacity|alpha/i.test(joined)) return "opacity";
  if (/z-index|zindex/i.test(joined)) return "zIndex";
  if (typeof value === "string" && /^-?\d+(\.\d+)?(px|rem|em)$/.test(value)) return "dimension";
  return "unknown";
}

/**
 * token type과 path를 Tailwind theme category로 매핑합니다.
 */
function categoryFor(type: string, path: string[]): string | null {
  const first = path[0]?.toLowerCase() ?? "";
  const normalizedType = type.toLowerCase();
  if (["color", "colors"].includes(normalizedType) || ["color", "colors"].includes(first)) return "colors";
  if (["spacing", "space", "dimension"].includes(normalizedType) || ["spacing", "space"].includes(first)) return "spacing";
  if (["borderradius", "radius", "radii"].includes(normalizedType) || ["radius", "radii"].includes(first)) return "borderRadius";
  if (["fontfamily"].includes(normalizedType) || path.join(".").toLowerCase().includes("font-family")) return "fontFamily";
  if (["fontsize"].includes(normalizedType) || path.join(".").toLowerCase().includes("font-size")) return "fontSize";
  if (["lineheight"].includes(normalizedType) || path.join(".").toLowerCase().includes("line-height")) return "lineHeight";
  if (["boxshadow", "shadow", "elevation"].includes(normalizedType) || ["shadow", "elevation"].includes(first)) return "boxShadow";
  if (["opacity", "alpha"].includes(normalizedType) || ["opacity", "alpha"].includes(first)) return "opacity";
  if (["zindex", "z-index"].includes(normalizedType) || ["zindex", "z-index"].includes(first)) return "zIndex";
  return null;
}

/**
 * normalized path 앞에 Tailwind category를 붙이고 중복 category segment를 제거합니다.
 */
function tailwindPathFor(category: string, path: string[]): string[] {
  const cleaned = path.map(toKebabCase).filter(Boolean);
  const aliasesByCategory: Record<string, string[]> = {
    borderRadius: ["border-radius", "radius", "radii"],
    boxShadow: ["box-shadow", "shadow", "elevation"],
    colors: ["color", "colors", "fill", "stroke"],
    fontFamily: ["font", "font-family", "typography-font-family"],
    fontSize: ["font-size", "typography-font-size"],
    lineHeight: ["line-height", "typography-line-height"],
    opacity: ["opacity", "alpha"],
    spacing: ["spacing", "space", "dimension"],
    zIndex: ["z-index", "zindex"],
  };
  const categoryAliases = new Set([
    category.toLowerCase(),
    category.toLowerCase().replace(/[A-Z]/g, (match) => `-${match.toLowerCase()}`),
    ...(aliasesByCategory[category] ?? []),
  ]);
  const withoutCategory = cleaned.filter((segment, index) => index !== 0 || !categoryAliases.has(segment));
  return [category, ...withoutCategory];
}

/**
 * deterministic sort에 사용할 token/report key를 만듭니다.
 */
function sortKey(item: { name?: string; path?: string | string[] }): string {
  if (typeof item.name === "string") return item.name;
  if (Array.isArray(item.path)) return item.path.join(".");
  return item.path ?? "";
}

/**
 * token과 report 배열을 이름/path 기준으로 안정 정렬합니다.
 */
function sortByName<T extends { name?: string; path?: string | string[] }>(items: T[]): T[] {
  return [...items].sort((a, b) => sortKey(a).localeCompare(sortKey(b)));
}

/**
 * `$value`와 `value` 양쪽 token format에서 실제 token 값을 꺼냅니다.
 */
function extractTokenValue(record: { [key: string]: JsonValue }): JsonValue | undefined {
  for (const key of valueKeys) {
    if (key in record) return record[key];
  }
  return undefined;
}

/**
 * array 형태의 MCP/token export를 normalized token 목록으로 수집합니다.
 */
function collectFromArray(rawTokens: JsonValue[], tokens: NormalizedToken[], unmapped: UnmappedToken[]): void {
  for (const item of rawTokens) {
    if (!isRecord(item) || typeof item.name !== "string") {
      unmapped.push({ path: "array-item", value: item, reason: "Array token must be an object with a string name." });
      continue;
    }
    const path = pathFromName(item.name);
    const value = "value" in item ? item.value : item.$value;
    if (value === undefined) {
      unmapped.push({ path: item.name, value: item, reason: "Token is missing value or $value." });
      continue;
    }
    addToken(path, value, typeof item.type === "string" ? item.type : undefined, tokens, unmapped, item.name);
  }
}

/**
 * name-value map 형태의 MCP variables/styles 응답을 normalized token 목록으로 수집합니다.
 */
function collectFromNameValueMap(
  record: { [key: string]: JsonValue },
  tokens: NormalizedToken[],
  unmapped: UnmappedToken[],
  sourcePrefix: string,
): void {
  for (const [name, value] of Object.entries(record).sort(([a], [b]) => a.localeCompare(b))) {
    if (metadataKeys.has(name)) continue;
    if (isRecord(value) && ("value" in value || "$value" in value)) {
      const tokenValue = extractTokenValue(value);
      if (tokenValue === undefined) {
        unmapped.push({ path: name, value, reason: "MCP variable object is missing value or $value." });
        continue;
      }
      const explicitType = typeof value.type === "string" ? value.type : typeof value.$type === "string" ? value.$type : undefined;
      addToken(pathFromName(name), tokenValue, explicitType, tokens, unmapped, `${sourcePrefix}:${name}`);
      continue;
    }
    if (!isRecord(value) && !Array.isArray(value)) {
      addToken(pathFromName(name), value, undefined, tokens, unmapped, `${sourcePrefix}:${name}`);
    } else {
      walk(value, pathFromName(name), undefined, tokens, unmapped);
    }
  }
}

/**
 * Figma MCP 응답에서 variables/styles wrapper를 제거합니다.
 */
function unwrapMcpVariables(raw: JsonValue): JsonValue {
  if (!isRecord(raw)) return raw;
  for (const key of ["variables", "variableDefs", "variableDefinitions", "styles"]) {
    const value = raw[key];
    if (value !== undefined) return value;
  }
  return raw;
}

/**
 * 하나의 token 후보를 Tailwind category로 매핑하고, 실패하면 unmapped report에 남깁니다.
 */
function addToken(
  path: string[],
  value: JsonValue,
  explicitType: string | undefined,
  tokens: NormalizedToken[],
  unmapped: UnmappedToken[],
  source: string,
): void {
  const type = inferType(path, value, explicitType);
  const category = categoryFor(type, path);
  const normalizedPath = path.map(toKebabCase).filter(Boolean);
  if (!category) {
    unmapped.push({ path: normalizedPath.join("."), value, reason: `Could not map token type "${type}" to a Tailwind theme category.` });
    return;
  }
  tokens.push({
    name: normalizedPath.join("."),
    path: normalizedPath,
    category,
    tailwindPath: tailwindPathFor(category, normalizedPath),
    value,
    type,
    source,
  });
}

/**
 * 중첩 token tree를 재귀적으로 순회하며 token 후보를 수집합니다.
 */
function walk(value: JsonValue, path: string[], inheritedType: string | undefined, tokens: NormalizedToken[], unmapped: UnmappedToken[]): void {
  if (Array.isArray(value)) {
    collectFromArray(value, tokens, unmapped);
    return;
  }
  if (!isRecord(value)) {
    addToken(path, value, inheritedType, tokens, unmapped, path.join("."));
    return;
  }

  const recordValue = extractTokenValue(value);
  const explicitType = typeof value.$type === "string" ? value.$type : typeof value.type === "string" ? value.type : inheritedType;
  if (recordValue !== undefined) {
    addToken(path, recordValue, explicitType, tokens, unmapped, path.join("."));
    return;
  }

  for (const [key, child] of Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) {
    if (metadataKeys.has(key)) continue;
    walk(child, [...path, ...pathFromName(key)], explicitType, tokens, unmapped);
  }
}

/**
 * normalized token 결과를 사람이 검토하기 쉬운 markdown table로 만듭니다.
 */
function tokenMarkdown(tokens: NormalizedToken[], unmapped: UnmappedToken[], source: TokenSource): string {
  const rows = sortByName(tokens)
    .map((token) => `| ${token.name} | ${token.category} | \`${token.tailwindPath.join(".")}\` | \`${String(token.value)}\` |`)
    .join("\n");

  return [
    "# Normalized Design Tokens",
    "",
    `Generated from \`${source.path}\` (${source.kind}).`,
    "",
    "| Token | Category | Tailwind path | Value |",
    "| --- | --- | --- | --- |",
    rows || "| _None_ | _None_ | _None_ | _None_ |",
    "",
    `Unmapped token count: ${unmapped.length}`,
    "",
  ].join("\n");
}

/**
 * JSON 파일을 쓰기 전에 부모 디렉터리를 생성하고 trailing newline을 보장합니다.
 */
async function writeJson(filePath: string, value: unknown): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

/**
 * 현재 하네스가 인정하는 authoritative Figma MCP raw dump를 선택합니다.
 */
function selectInputSource(): TokenSource {
  const source = inputPriority.find((candidate) => existsSync(candidate.path));
  if (!source) {
    throw new Error(
      "No Figma MCP variables dump found. Expected design-system/tokens/figma/variables.raw.json. This harness requires Figma MCP access.",
    );
  }
  return source;
}

/**
 * Figma MCP raw dump를 normalized token, unmapped report, 선택적 token 문서로 변환합니다.
 */
async function main(): Promise<void> {
  const emitDocs = process.argv.includes("--emit-docs");
  const source = selectInputSource();
  const raw = JSON.parse(await readFile(source.path, "utf8")) as JsonValue;
  const sourceRaw = unwrapMcpVariables(raw);
  const tokens: NormalizedToken[] = [];
  const unmapped: UnmappedToken[] = [];
  if (isRecord(sourceRaw) && !extractTokenValue(sourceRaw)) {
    collectFromNameValueMap(sourceRaw, tokens, unmapped, source.path);
  } else {
    walk(sourceRaw, [], undefined, tokens, unmapped);
  }

  const normalized = {
    $schema: "https://codex.local/schemas/normalized-design-tokens.schema.json",
    generatedAt: "deterministic",
    source,
    tokens: sortByName(tokens),
  };

  await writeJson(outputPath, normalized);
  await writeJson(unmappedPath, sortByName(unmapped));
  if (emitDocs) {
    await mkdir(dirname(docsPath), { recursive: true });
    await writeFile(docsPath, tokenMarkdown(tokens, unmapped, source));
  }
  console.log(`Normalized ${tokens.length} tokens from ${source.path}. Unmapped: ${unmapped.length}.`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
