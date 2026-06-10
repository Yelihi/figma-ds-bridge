import { readFile } from "node:fs/promises";

export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/**
 * 알 수 없는 JSON 값이 object record인지 확인합니다.
 */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * JSON 파일을 읽고 parse합니다.
 */
export async function readJsonFile(filePath: string): Promise<JsonValue> {
  return JSON.parse(await readFile(filePath, "utf8")) as JsonValue;
}

/**
 * object key를 정렬해 diff가 안정적인 JSON-compatible 값을 만듭니다.
 */
export function stable(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(stable);
  if (!isRecord(value)) return value;
  return Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([key, child]) => [key, stable(child)]));
}

/**
 * deterministic report 작성을 위해 stable 정렬된 JSON 문자열을 만듭니다.
 */
export function stableStringify(value: unknown): string {
  return JSON.stringify(stable(value));
}

/**
 * Figma MCP 응답에서 variables/styles wrapper를 제거하고 실제 token map을 꺼냅니다.
 */
export function unwrapMcpVariables(raw: JsonValue): JsonValue {
  if (!isRecord(raw)) return raw;
  for (const key of ["variables", "variableDefs", "variableDefinitions", "styles"]) {
    const value = raw[key];
    if (value !== undefined) return value as JsonValue;
  }
  return raw;
}

/**
 * 중첩 record를 dot-path map으로 평탄화합니다.
 */
function flattenRecord(value: JsonValue, path: string[], output: Map<string, JsonValue>): void {
  if (Array.isArray(value) || !isRecord(value)) {
    output.set(path.join("/"), value);
    return;
  }

  const valueCandidate = value.value ?? value.$value;
  if (valueCandidate !== undefined) {
    output.set(path.join("/"), valueCandidate as JsonValue);
    return;
  }

  for (const [key, child] of Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) {
    if (["source", "$type", "type", "$description", "description", "$extensions", "extensions"].includes(key)) continue;
    flattenRecord(child as JsonValue, [...path, key], output);
  }
}

/**
 * Figma token dump를 비교 가능한 dot-path map으로 변환합니다.
 */
export function flattenTokenMap(raw: JsonValue): Map<string, JsonValue> {
  const unwrapped = unwrapMcpVariables(raw);
  const output = new Map<string, JsonValue>();

  if (Array.isArray(unwrapped)) {
    for (const item of unwrapped) {
      if (isRecord(item) && typeof item.name === "string") {
        const value = item.value ?? item.$value;
        if (value !== undefined) output.set(item.name, value as JsonValue);
      }
    }
    return output;
  }

  if (isRecord(unwrapped)) {
    for (const [key, value] of Object.entries(unwrapped).sort(([a], [b]) => a.localeCompare(b))) {
      if (key === "source") continue;
      flattenRecord(value as JsonValue, [key], output);
    }
  }

  return output;
}
