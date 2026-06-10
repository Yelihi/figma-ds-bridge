import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { basename, dirname, join } from "node:path";

type CvaConfig = {
  component: string;
  description: string;
  figma: { componentName: string };
  target?: {
    shadcn?: string;
    cvaName?: string;
  };
  base: string[];
  variants: Record<string, Record<string, string[]>>;
  compoundVariants: Array<Record<string, unknown>>;
  defaultVariants: Record<string, string | boolean>;
  unmapped: Array<{ path: string; reason: string; value?: unknown }>;
  story?: {
    children?: string;
    renderKind?: "children" | "selfClosing";
  };
};

const jsonDir = "design-system/components";
const outputDir = "design-system/generated/cva";
const reportDir = "design-system/reports/components";

/**
 * 파일명이나 Figma component 이름을 React component 이름으로 쓰기 좋은 PascalCase로 변환합니다.
 */
function toPascalCase(value: string): string {
  return value
    .replace(/\.[^.]+$/, "")
    .split(/[^a-zA-Z0-9]+/)
    .filter(Boolean)
    .map((part) => `${part.charAt(0).toUpperCase()}${part.slice(1)}`)
    .join("");
}

/**
 * component 이름을 generated CVA config 파일명으로 쓰기 좋은 kebab-case로 변환합니다.
 */
function toKebabCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

/**
 * class 배열의 중복을 제거하되 원래 순서를 보존합니다.
 *
 * Tailwind class는 뒤에 오는 class가 앞의 class를 덮는 경우가 있으므로
 * alphabetic sort를 하면 실제 시각 결과가 바뀔 수 있습니다.
 */
function uniqueStable(values: string[]): string[] {
  return values.filter((value, index) => values.indexOf(value) === index);
}

/**
 * class 배열을 안전하게 정규화합니다.
 *
 * 잘못된 값은 throw하지 않고 `unmapped`에 기록해 migration report에서 리뷰할 수 있게 합니다.
 */
function normalizeClassArray(value: unknown, path: string, unmapped: CvaConfig["unmapped"]): string[] {
  if (!Array.isArray(value)) {
    unmapped.push({ path, reason: "Expected an array of Tailwind class strings.", value });
    return [];
  }
  const classes = value.filter((item): item is string => typeof item === "string");
  if (classes.length !== value.length) {
    unmapped.push({ path, reason: "Class array contained non-string values. Non-string values were ignored.", value });
  }
  return classes;
}

/**
 * variants object를 CVA가 사용할 수 있는 class array map으로 정규화합니다.
 */
function normalizeVariants(value: unknown, unmapped: CvaConfig["unmapped"]): Record<string, Record<string, string[]>> {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    if (value !== undefined) unmapped.push({ path: "variants", reason: "Expected variants to be an object.", value });
    return {};
  }

  const output: Record<string, Record<string, string[]>> = {};
  for (const [variantName, options] of Object.entries(value)) {
    if (!options || typeof options !== "object" || Array.isArray(options)) {
      unmapped.push({ path: `variants.${variantName}`, reason: "Expected variant group to be an object.", value: options });
      continue;
    }
    output[variantName] = {};
    for (const [optionName, classes] of Object.entries(options)) {
      output[variantName][optionName] = normalizeClassArray(classes, `variants.${variantName}.${optionName}`, unmapped);
    }
  }
  return output;
}

/**
 * MCP-derived component spec을 CVA config 계약으로 정규화합니다.
 *
 * 이 스크립트는 Figma raw node의 fill, stroke, auto-layout 값을 감으로
 * Tailwind class로 변환하지 않습니다. `design-system/components/*.json`에는
 * MCP로 읽은 component 구조를 바탕으로 확정된 `base`, `variants`, `unmapped`
 * 정보가 들어와야 합니다. 즉 이 단계는 “Figma spec에서 도출된 class mapping을
 * CVA JSON으로 안정화하는 단계”입니다.
 */
function normalizeConfig(value: unknown, sourceFileName: string): CvaConfig {
  const record = value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  const component = typeof record.component === "string" ? record.component : toPascalCase(sourceFileName);
  const unmapped = Array.isArray(record.unmapped) ? [...(record.unmapped as CvaConfig["unmapped"])] : [];
  return {
    component,
    description: typeof record.description === "string" ? record.description : `${component} component migrated from Figma Design System.`,
    figma:
      record.figma && typeof record.figma === "object" && "componentName" in record.figma
        ? (record.figma as { componentName: string })
        : { componentName: component },
    target:
      record.target && typeof record.target === "object" && !Array.isArray(record.target)
        ? (record.target as CvaConfig["target"])
        : undefined,
    base: normalizeClassArray(record.base, "base", unmapped),
    variants: normalizeVariants(record.variants, unmapped),
    compoundVariants: Array.isArray(record.compoundVariants) ? (record.compoundVariants as Array<Record<string, unknown>>) : [],
    defaultVariants:
      record.defaultVariants && typeof record.defaultVariants === "object" && !Array.isArray(record.defaultVariants)
        ? (record.defaultVariants as Record<string, string | boolean>)
        : {},
    unmapped,
    story:
      record.story && typeof record.story === "object" && !Array.isArray(record.story)
        ? (record.story as CvaConfig["story"])
        : undefined,
  };
}

/**
 * CVA config를 deterministic하게 정리합니다.
 *
 * 파일 처리와 object key는 안정화하되 class 배열의 순서는 보존합니다.
 * class 순서는 CSS 충돌 해결에 의미가 있기 때문입니다.
 */
function stableConfig(config: CvaConfig): CvaConfig {
  return {
    ...config,
    base: uniqueStable(config.base),
    variants: Object.fromEntries(
      Object.entries(config.variants).map(([name, options]) => [
        name,
        Object.fromEntries(Object.entries(options).map(([option, classes]) => [option, uniqueStable(classes)])),
      ]),
    ),
    unmapped: config.unmapped,
  };
}

/**
 * 특정 디렉터리에서 지정 확장자의 파일만 안정적인 순서로 가져옵니다.
 */
async function listFiles(dir: string, extension: string): Promise<string[]> {
  if (!existsSync(dir)) return [];
  const entries = await readdir(dir);
  return entries.filter((entry) => entry.endsWith(extension)).sort((a, b) => a.localeCompare(b));
}

/**
 * JSON 파일을 쓰기 전에 부모 디렉터리를 생성하고 trailing newline을 보장합니다.
 */
async function writeJson(filePath: string, value: unknown): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

/**
 * 모든 component spec을 읽어 CVA config와 component별 report를 생성합니다.
 */
async function main(): Promise<void> {
  const configs: CvaConfig[] = [];
  for (const fileName of await listFiles(jsonDir, ".json")) {
    const raw = JSON.parse(await readFile(join(jsonDir, fileName), "utf8"));
    configs.push(normalizeConfig(raw, fileName));
  }

  for (const config of configs.sort((a, b) => a.component.localeCompare(b.component))) {
    const stable = stableConfig(config);
    const kebab = toKebabCase(stable.component);
    await writeJson(join(outputDir, `${kebab}.cva.json`), stable);
    await writeJson(join(reportDir, `${kebab}-cva-report.json`), {
      component: stable.component,
      baseClassCount: stable.base.length,
      variantGroups: Object.keys(stable.variants),
      unmapped: stable.unmapped,
    });
  }

  console.log(`Generated ${configs.length} CVA config file(s).`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
