import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

type Args = {
  component?: string;
  figmaUrl?: string;
  input?: string;
  out?: string;
  shadcn?: string;
  cvaName?: string;
  storyRender?: "children" | "selfClosing";
};

type ComponentSpec = {
  component: string;
  description: string;
  figma: {
    componentName: string;
    url?: string;
    nodeId?: string;
    source?: string;
  };
  target?: {
    shadcn?: string;
    cvaName?: string;
  };
  base: string[];
  variants: Record<string, Record<string, string[]>>;
  compoundVariants: Array<Record<string, unknown>>;
  defaultVariants: Record<string, string | boolean>;
  story?: {
    children?: string;
    renderKind?: "children" | "selfClosing";
  };
  unmapped: Array<{ path: string; reason: string; value?: unknown }>;
};

const defaultInputDir = "design-system/components/figma";
const defaultOutputDir = "design-system/components";
const styleKeys = new Set([
  "absoluteBoundingBox",
  "backgroundColor",
  "boundVariables",
  "componentPropertyDefinitions",
  "constraints",
  "cornerRadius",
  "cornerSmoothing",
  "effects",
  "fills",
  "gridStyleId",
  "itemSpacing",
  "layoutAlign",
  "layoutGrow",
  "layoutMode",
  "layoutSizingHorizontal",
  "layoutSizingVertical",
  "lineHeight",
  "opacity",
  "paddingBottom",
  "paddingLeft",
  "paddingRight",
  "paddingTop",
  "primaryAxisAlignItems",
  "strokes",
  "strokeWeight",
  "style",
  "styles",
  "textStyleId",
]);

/**
 * CLI 인자에서 Figma MCP raw dump 경로와 출력 component spec 경로를 읽습니다.
 */
function parseArgs(argv: string[]): Args {
  const args: Args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item === "--component") args.component = argv[index + 1];
    if (item === "--figma-url") args.figmaUrl = argv[index + 1];
    if (item === "--input") args.input = argv[index + 1];
    if (item === "--out") args.out = argv[index + 1];
    if (item === "--shadcn") args.shadcn = argv[index + 1];
    if (item === "--cva-name") args.cvaName = argv[index + 1];
    if (item === "--story-render") {
      const next = argv[index + 1];
      if (next === "children" || next === "selfClosing") args.storyRender = next;
    }
  }
  return args;
}

/**
 * 알 수 없는 JSON 값이 object record인지 확인합니다.
 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

/**
 * component 이름을 React component에 맞는 PascalCase로 변환합니다.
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
 * component 이름을 파일명에 맞는 kebab-case로 변환합니다.
 */
function toKebabCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

/**
 * Figma URL에서 node id를 추출합니다.
 */
function nodeIdFromUrl(figmaUrl: string | undefined): string | undefined {
  if (!figmaUrl) return undefined;
  try {
    const url = new URL(figmaUrl);
    return url.searchParams.get("node-id")?.replace("-", ":");
  } catch {
    return undefined;
  }
}

/**
 * Figma MCP 응답에서 실제 node payload로 보이는 object를 꺼냅니다.
 */
function unwrapNode(raw: JsonValue): JsonValue {
  if (!isRecord(raw)) return raw;
  for (const key of ["node", "component", "design", "metadata"]) {
    const value = raw[key];
    if (value !== undefined) return value as JsonValue;
  }
  return raw;
}

/**
 * MCP raw node에서 component 이름 후보를 찾습니다.
 */
function componentName(raw: JsonValue, args: Args): string {
  if (args.component) return toPascalCase(args.component);
  const node = unwrapNode(raw);
  if (isRecord(node) && typeof node.name === "string") return toPascalCase(node.name);
  if (isRecord(raw) && typeof raw.name === "string") return toPascalCase(raw.name);
  throw new Error("Provide --component ComponentName because the Figma MCP dump does not include a readable node name.");
}

/**
 * Figma componentPropertyDefinitions에서 CVA variant group 후보를 추출합니다.
 *
 * 여기서는 option 이름만 만들고 class는 비워 둡니다. 실제 class mapping은
 * Tailwind theme 적용 후 Codex/개발자가 spec을 확정해야 합니다.
 */
function variantsFromComponentProperties(raw: JsonValue): {
  variants: Record<string, Record<string, string[]>>;
  defaultVariants: Record<string, string | boolean>;
} {
  const node = unwrapNode(raw);
  const definitions = isRecord(node) ? node.componentPropertyDefinitions : undefined;
  const variants: Record<string, Record<string, string[]>> = {};
  const defaultVariants: Record<string, string | boolean> = {};
  if (!isRecord(definitions)) return { variants, defaultVariants };

  for (const [name, definition] of Object.entries(definitions)) {
    if (!isRecord(definition)) continue;
    const type = typeof definition.type === "string" ? definition.type.toUpperCase() : "";
    if (type === "VARIANT" && Array.isArray(definition.variantOptions)) {
      const options = definition.variantOptions.filter((item): item is string => typeof item === "string");
      variants[name] = Object.fromEntries(options.map((option) => [option, []]));
      if (options[0]) defaultVariants[name] = options[0];
    }
    if (type === "BOOLEAN") {
      variants[name] = { true: [], false: [] };
      defaultVariants[name] = false;
    }
  }

  return { variants, defaultVariants };
}

/**
 * Figma component set child 이름에서 `Size=sm, State=hover` 형태의 variant pair를 추출합니다.
 */
function parseVariantPairsFromName(name: string): Array<[string, string]> {
  return name
    .split(",")
    .map((part) => part.trim())
    .flatMap((part) => {
      const match = /^([^=]+)=(.+)$/.exec(part);
      if (!match) return [];
      return [[match[1].trim(), match[2].trim()] as [string, string]];
    })
    .filter(([key, value]) => key.length > 0 && value.length > 0);
}

/**
 * Figma component set children 이름을 fallback source로 사용해 variant group 후보를 추출합니다.
 *
 * MCP 응답에 `componentPropertyDefinitions`가 없거나 비어 있는 경우에도,
 * component set child 이름이 `Variant=Primary, Size=Md`처럼 되어 있으면
 * CVA variant skeleton을 만들 수 있습니다.
 */
function variantsFromChildNames(raw: JsonValue): {
  variants: Record<string, Record<string, string[]>>;
  defaultVariants: Record<string, string | boolean>;
} {
  const node = unwrapNode(raw);
  const children = isRecord(node) && Array.isArray(node.children) ? node.children : [];
  const variants: Record<string, Record<string, string[]>> = {};
  const defaultVariants: Record<string, string | boolean> = {};

  for (const child of children) {
    if (!isRecord(child) || typeof child.name !== "string") continue;
    for (const [groupName, optionName] of parseVariantPairsFromName(child.name)) {
      variants[groupName] ??= {};
      variants[groupName][optionName] ??= [];
      defaultVariants[groupName] ??= optionName;
    }
  }

  return { variants, defaultVariants };
}

/**
 * primary component property definitions와 child-name fallback을 병합합니다.
 */
function collectVariantSkeleton(raw: JsonValue): {
  variants: Record<string, Record<string, string[]>>;
  defaultVariants: Record<string, string | boolean>;
} {
  const fromDefinitions = variantsFromComponentProperties(raw);
  const fromChildren = variantsFromChildNames(raw);
  return {
    variants: { ...fromChildren.variants, ...fromDefinitions.variants },
    defaultVariants: { ...fromChildren.defaultVariants, ...fromDefinitions.defaultVariants },
  };
}

/**
 * style 관련 leaf 값을 unmapped report entry로 수집합니다.
 */
function collectUnmappedStyles(value: JsonValue, path: string[], output: ComponentSpec["unmapped"]): void {
  if (path[0] === "source") return;
  if (Array.isArray(value)) {
    value.forEach((item, index) => collectUnmappedStyles(item, [...path, String(index)], output));
    return;
  }
  if (!isRecord(value)) {
    const isStylePath = path.some((segment) => styleKeys.has(segment));
    if (isStylePath) {
      output.push({
        path: path.join("."),
        reason: "Figma style value requires explicit Tailwind theme/CVA mapping.",
        value,
      });
    }
    return;
  }
  for (const [key, child] of Object.entries(value).sort(([a], [b]) => a.localeCompare(b))) {
    collectUnmappedStyles(child as JsonValue, [...path, key], output);
  }
}

/**
 * 중복 unmapped entry를 제거하고 path 기준으로 정렬합니다.
 */
function stableUnmapped(entries: ComponentSpec["unmapped"]): ComponentSpec["unmapped"] {
  const seen = new Set<string>();
  return entries
    .filter((entry) => {
      const key = `${entry.path}:${JSON.stringify(entry.value)}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * MCP raw node dump를 component spec skeleton으로 변환합니다.
 */
function componentSpec(raw: JsonValue, args: Args): ComponentSpec {
  const component = componentName(raw, args);
  const { variants, defaultVariants } = collectVariantSkeleton(raw);
  const unmapped: ComponentSpec["unmapped"] = [];
  collectUnmappedStyles(unwrapNode(raw), [], unmapped);

  return {
    component,
    description: `${component} component spec extracted from Figma MCP dump. Map classes before generating CVA.`,
    figma: {
      componentName: component,
      url: args.figmaUrl,
      nodeId: nodeIdFromUrl(args.figmaUrl),
      source: args.input,
    },
    target: args.shadcn || args.cvaName ? { shadcn: args.shadcn, cvaName: args.cvaName } : undefined,
    base: [],
    variants,
    compoundVariants: [],
    defaultVariants,
    story: { children: component, renderKind: args.storyRender ?? "children" },
    unmapped: stableUnmapped(unmapped),
  };
}

/**
 * JSON 파일을 쓰기 전에 부모 디렉터리를 생성합니다.
 */
async function writeJson(filePath: string, value: unknown): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

/**
 * Figma MCP raw component dump를 `design-system/components/*.json` spec으로 추출합니다.
 *
 * 전체 component migration 흐름은 다음과 같습니다.
 *
 * 1. 사용자가 Figma component URL을 전달합니다.
 * 2. Codex/Figma MCP가 node 정보를 추출합니다.
 * 3. MCP raw dump를 `design-system/components/figma/*.raw.json`에 저장합니다.
 * 4. 이 스크립트가 raw dump를 component spec JSON으로 정리합니다.
 * 5. 하네스/Codex가 shadcn 대상 component를 판단합니다.
 * 6. shadcn CLI로 component를 scaffold합니다.
 * 7. spec JSON을 CVA config로 변환합니다.
 * 8. 기존 shadcn component 내부의 `cva(...)` 설정만 patch합니다.
 * 9. Storybook 후보, 검증 결과, migration report를 생성합니다.
 *
 * 이 스크립트는 완성 React component 구현을 생성하지 않습니다. 또한 Figma style 값을
 * Tailwind class로 추측하지 않습니다. 매핑되지 않은 값은 `unmapped`에 남기고,
 * 이후 Tailwind theme 기준으로 사람이/Codex가 명시적으로 매핑해야 합니다.
 */
async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const component = args.component ? toPascalCase(args.component) : undefined;
  const input = args.input ?? (component ? join(defaultInputDir, `${toKebabCase(component)}.raw.json`) : undefined);
  if (!input) {
    throw new Error("Provide --component Button or --input design-system/components/figma/button.raw.json.");
  }
  const raw = JSON.parse(await readFile(input, "utf8")) as JsonValue;
  const spec = componentSpec(raw, { ...args, input });
  const output = args.out ?? join(defaultOutputDir, `${toKebabCase(spec.component)}.json`);
  await writeJson(output, spec);
  console.log(`Extracted ${spec.component} component spec. Unmapped style entries: ${spec.unmapped.length}. Output: ${output}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
