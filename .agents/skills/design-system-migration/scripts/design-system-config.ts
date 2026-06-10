import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, normalize } from "node:path";

type JsonRecord = Record<string, unknown>;

export type DesignSystemConfig = {
  componentDir: string;
};

/**
 * 알 수 없는 JSON 값이 object record인지 확인합니다.
 */
function isRecord(value: unknown): value is JsonRecord {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * JSON 설정 파일을 읽습니다. 파일이 없으면 null을 반환해 fallback 경로를 계속 탐색합니다.
 */
async function readJson(filePath: string): Promise<unknown | null> {
  if (!existsSync(filePath)) return null;
  return JSON.parse(await readFile(filePath, "utf8"));
}

/**
 * shadcn alias(`@/components/ui`)를 repository-local 상대 경로로 변환합니다.
 */
function aliasToPath(value: string): string {
  return normalize(value.replace(/^@\//, "").replace(/^\.\//, "").replace(/^\/+/, ""));
}

/**
 * 설정 object에서 비어 있지 않은 문자열 필드만 읽습니다.
 */
function readString(record: JsonRecord, key: string): string | null {
  const value = record[key];
  return typeof value === "string" && value.trim() ? value : null;
}

/**
 * shadcn `components.json`의 aliases.ui 또는 aliases.components를 기준으로 UI component 경로를 찾습니다.
 */
async function componentDirFromShadcn(cwd: string): Promise<string | null> {
  const raw = await readJson(join(cwd, "components.json"));
  if (!isRecord(raw) || !isRecord(raw.aliases)) return null;

  const uiAlias = readString(raw.aliases, "ui");
  if (uiAlias) return aliasToPath(uiAlias);

  const componentsAlias = readString(raw.aliases, "components");
  if (componentsAlias) return normalize(join(aliasToPath(componentsAlias), "ui"));

  return null;
}

/**
 * 하네스 전용 `design-system.config.json`에서 component 출력 경로 override를 찾습니다.
 */
async function componentDirFromLocalConfig(cwd: string): Promise<string | null> {
  const raw = await readJson(join(cwd, "design-system.config.json"));
  if (!isRecord(raw)) return null;

  const direct = readString(raw, "componentDir") ?? readString(raw, "componentOutputDir");
  if (direct) return aliasToPath(direct);

  if (isRecord(raw.components)) {
    const ui = readString(raw.components, "ui");
    if (ui) return aliasToPath(ui);
  }

  return null;
}

/**
 * design-system migration scripts가 공유하는 경로 설정을 로드합니다.
 *
 * 우선순위는 shadcn `components.json` → `design-system.config.json` → `components/ui` fallback입니다.
 */
export async function loadDesignSystemConfig(cwd = process.cwd()): Promise<DesignSystemConfig> {
  const componentDir = (await componentDirFromShadcn(cwd)) ?? (await componentDirFromLocalConfig(cwd)) ?? "components/ui";
  return { componentDir };
}

/**
 * 한 경로가 다른 경로 내부에 있는지 확인합니다.
 */
export function isPathInside(childPath: string, parentPath: string): boolean {
  const normalizedChild = normalize(childPath);
  const normalizedParent = normalize(parentPath);
  return normalizedChild === normalizedParent || normalizedChild.startsWith(`${normalizedParent}/`);
}
