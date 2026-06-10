import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { collectStyleViolations, findMissingStories } from "./design-system-audit.js";
import { loadDesignSystemConfig } from "./design-system-config.js";

type ValidationIssue = {
  path: string;
  message: string;
};

type CvaConfig = {
  component?: unknown;
  description?: unknown;
  figma?: unknown;
  base?: unknown;
  variants?: unknown;
  compoundVariants?: unknown;
  defaultVariants?: unknown;
  unmapped?: unknown;
};

const issues: ValidationIssue[] = [];

/**
 * validation 실패 항목을 누적합니다.
 */
function issue(path: string, message: string): void {
  issues.push({ path, message });
}

/**
 * 알 수 없는 값이 object record인지 확인합니다.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * JSON 파일을 안전하게 읽고, parse 실패를 validation issue로 기록합니다.
 */
async function readJson(path: string): Promise<unknown | null> {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch (error) {
    issue(path, `Invalid JSON: ${error instanceof Error ? error.message : String(error)}`);
    return null;
  }
}

/**
 * 특정 디렉터리에서 확장자가 일치하는 파일을 안정적인 순서로 가져옵니다.
 */
async function listFiles(dir: string, extension: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  return (await readdir(dir)).filter((entry) => entry.endsWith(extension)).sort((a, b) => a.localeCompare(b));
}

/**
 * CVA config의 class list 필드가 문자열 배열인지 확인합니다.
 */
function validateStringArray(path: string, value: unknown): void {
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
    issue(path, "Expected an array of strings.");
  }
}

/**
 * generated CVA config가 하네스 schema의 최소 계약을 만족하는지 검사합니다.
 */
function validateCvaConfig(path: string, config: CvaConfig): void {
  if (typeof config.component !== "string" || !/^[A-Z][A-Za-z0-9]*$/.test(config.component)) {
    issue(path, "component must be PascalCase.");
  }
  if (typeof config.description !== "string") issue(path, "description must be a string.");
  if (!isRecord(config.figma) || typeof config.figma.componentName !== "string") {
    issue(path, "figma.componentName must be a string.");
  }
  validateStringArray(`${path}:base`, config.base);

  if (!isRecord(config.variants)) {
    issue(path, "variants must be an object.");
  } else {
    for (const [variantName, options] of Object.entries(config.variants)) {
      if (!isRecord(options)) {
        issue(path, `variant group "${variantName}" must be an object.`);
        continue;
      }
      for (const [optionName, classes] of Object.entries(options)) {
        validateStringArray(`${path}:variants.${variantName}.${optionName}`, classes);
      }
    }
  }

  if (!Array.isArray(config.compoundVariants)) issue(path, "compoundVariants must be an array.");
  if (!isRecord(config.defaultVariants)) issue(path, "defaultVariants must be an object.");
  if (!Array.isArray(config.unmapped)) issue(path, "unmapped must be an array.");
}

/**
 * Figma raw dump, normalized token, unmapped token report의 관계를 검사합니다.
 */
async function validateTokens(): Promise<void> {
  const rawExists = existsSync("design-system/tokens/figma/variables.raw.json");
  const normalized = await readJson("design-system/tokens/normalized/tokens.json");
  if (!rawExists && normalized) {
    issue("design-system/tokens/normalized/tokens.json", "Normalized tokens exist but the required Figma MCP variables dump is missing.");
  }
  if (normalized) {
    if (!isRecord(normalized) || !Array.isArray(normalized.tokens)) {
      issue("design-system/tokens/normalized/tokens.json", "Expected a top-level tokens array.");
    }
    if (!existsSync("design-system/reports/tokens/unmapped-tokens.json")) {
      issue("design-system/reports/tokens/unmapped-tokens.json", "Token normalization must write an unmapped-token report.");
    }
  }
}

/**
 * normalized token이 있으면 Tailwind v4 generated CSS도 존재하는지 검사합니다.
 */
async function validateTailwindTheme(): Promise<void> {
  if (existsSync("design-system/tokens/normalized/tokens.json") && !existsSync("design-system/generated/tailwind-theme.css")) {
    issue("design-system/generated/tailwind-theme.css", "Tailwind v4 theme CSS must exist when normalized tokens exist.");
  }
}

/**
 * 모든 generated CVA JSON 파일의 구조를 검사합니다.
 */
async function validateCvaConfigs(): Promise<void> {
  for (const fileName of await listFiles("design-system/generated/cva", ".json")) {
    const path = join("design-system/generated/cva", fileName);
    const config = await readJson(path);
    if (config && isRecord(config)) {
      validateCvaConfig(path, config);
    } else if (config) {
      issue(path, "CVA config must be an object.");
    }
  }
}

/**
 * component migration story candidate와 patch report 산출물이 짝을 이루는지 검사합니다.
 */
async function validatePatchReports(): Promise<void> {
  const candidates = await listFiles("design-system/reports/components", ".candidate.tsx");
  for (const candidate of candidates) {
    const reportName = candidate.endsWith(".stories.candidate.tsx")
      ? candidate.replace(/\.stories\.candidate\.tsx$/, "-patch-report.md")
      : candidate.replace(/\.candidate\.tsx$/, "-patch-report.md");
    const report = join("design-system/reports/components", reportName);
    if (!existsSync(report)) {
      issue(report, "Component migration candidate artifact must have a patch report.");
    }
  }
}

/**
 * component 코드에서 hardcoded style과 Storybook story 누락을 검사합니다.
 */
async function validateComponentHygiene(): Promise<void> {
  const styleViolations = await collectStyleViolations();
  for (const item of styleViolations) {
    issue(item.filePath, `${item.kind}: ${item.value} at line ${item.line}. Use generated Tailwind theme tokens instead.`);
  }

  const missingStories = await findMissingStories();
  for (const item of missingStories) {
    issue(item.componentPath, `Missing Storybook story. Expected one of: ${item.expected.join(", ")}`);
  }
}

/**
 * design-system migration 산출물과 component hygiene을 한 번에 검증합니다.
 */
async function main(): Promise<void> {
  await loadDesignSystemConfig();
  await validateTokens();
  await validateTailwindTheme();
  await validateCvaConfigs();
  await validatePatchReports();
  await validateComponentHygiene();

  if (issues.length > 0) {
    console.error("Design system validation failed:");
    for (const item of issues) {
      console.error(`- ${item.path}: ${item.message}`);
    }
    process.exit(1);
  }

  console.log("Design system validation passed.");
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
