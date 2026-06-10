import { mkdir, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join, relative, sep } from "node:path";
import * as ts from "typescript";
import { loadDesignSystemConfig } from "./design-system-config.js";

type CvaConfig = {
  component: string;
  description: string;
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

type Args = {
  component?: string;
  config?: string;
  apply: boolean;
};

const cvaDir = "design-system/generated/cva";
const reportDir = "design-system/reports/components";

/**
 * CLI 인자를 해석합니다.
 *
 * 이 스크립트는 기본적으로 기존 shadcn/ui-compatible 파일을 직접 생성하지 않습니다.
 * `--apply`가 있어도 대상 파일 안에서 CVA 선언을 안전하게 찾은 경우에만 교체합니다.
 */
function parseArgs(argv: string[]): Args {
  const args: Args = { apply: false };
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (item === "--apply") args.apply = true;
    if (item === "--component") args.component = argv[index + 1];
    if (item === "--config") args.config = argv[index + 1];
  }
  return args;
}

/**
 * 컴포넌트 이름을 파일명과 shadcn command에서 쓰기 좋은 kebab-case로 변환합니다.
 */
function toKebabCase(value: string): string {
  return value
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase();
}

/**
 * CVA base class 배열을 class-variance-authority가 기대하는 문자열 인자로 직렬화합니다.
 *
 * class 순서는 Tailwind 충돌 해결에 영향을 줄 수 있으므로 입력 순서를 유지합니다.
 */
function quoteClassList(classes: string[]): string {
  return JSON.stringify(classes.join(" "));
}

/**
 * CVA JSON config를 TypeScript 코드 조각으로 변환합니다.
 *
 * 이 함수는 기존 컴포넌트의 public API나 JSX를 만들지 않고, 오직 `cva(...)`
 * 선언부만 생성합니다. 실제 컴포넌트 scaffold는 shadcn CLI가 담당합니다.
 */
function serializeCva(config: CvaConfig, exported: boolean, variableName: string): string {
  const variants = Object.fromEntries(
    Object.entries(config.variants).map(([variantName, options]) => [
      variantName,
      Object.fromEntries(Object.entries(options).map(([optionName, classes]) => [optionName, classes.join(" ")])),
    ]),
  );
  const exportPrefix = exported ? "export " : "";

  return [
    `${exportPrefix}const ${variableName} = cva(`,
    `  ${quoteClassList(config.base)},`,
    "  {",
    `    variants: ${JSON.stringify(variants, null, 6).replace(/\n/g, "\n    ")},`,
    `    compoundVariants: ${JSON.stringify(config.compoundVariants, null, 6).replace(/\n/g, "\n    ")},`,
    `    defaultVariants: ${JSON.stringify(config.defaultVariants, null, 6).replace(/\n/g, "\n    ")}`,
    "  }",
    ");",
  ].join("\n");
}

/**
 * Storybook 후보 파일을 생성합니다.
 *
 * 컴포넌트별 DOM element나 props를 추측하지 않기 위해 Button 전용 `disabled`,
 * `asChild` 같은 케이스는 만들지 않습니다. Figma spec 또는 개발자가 제공한
 * `story.children` 값만 기본 children으로 사용합니다.
 */
function candidateStory(config: CvaConfig, targetPath: string): string {
  const component = config.component;
  const variantEntries = Object.entries(config.variants);
  const primaryVariant = variantEntries[0];
  const primaryOptions = primaryVariant ? Object.keys(primaryVariant[1]) : [];
  const defaultArgs = JSON.stringify(config.defaultVariants, null, 2).replace(/\n/g, "\n  ");
  const children = JSON.stringify(config.story?.children ?? component);
  const importPath = moduleSpecifier(reportDir, targetPath);
  const defaultRender =
    config.story?.renderKind === "selfClosing"
      ? `  render: (args) => <${component} {...args} />,`
      : `  render: (args) => <${component} {...args}>{${children}}</${component}>,`;
  const variantRender = (option: string): string =>
    config.story?.renderKind === "selfClosing"
      ? `      <${component} {...args} ${primaryVariant?.[0]}=${JSON.stringify(option)} />`
      : `      <${component} {...args} ${primaryVariant?.[0]}=${JSON.stringify(option)}>{${JSON.stringify(option)}}</${component}>`;

  return [
    "import type { Meta, StoryObj } from \"@storybook/react\";",
    "",
    `import { ${component} } from "${importPath}";`,
    "",
    "const meta = {",
    `  title: "UI/${component}",`,
    `  component: ${component},`,
    `  args: ${defaultArgs},`,
    `} satisfies Meta<typeof ${component}>;`,
    "",
    "export default meta;",
    "type Story = StoryObj<typeof meta>;",
    "",
    "export const Default: Story = {",
    defaultRender,
    "};",
    "",
    primaryVariant && primaryOptions.length
      ? [
          "export const Variants: Story = {",
          "  render: (args) => (",
          "    <div className=\"flex flex-wrap items-center gap-3\">",
          ...primaryOptions.map(variantRender),
          "    </div>",
          "  ),",
          "};",
          "",
        ].join("\n")
      : undefined,
  ]
    .filter((line): line is string => typeof line === "string")
    .join("\n");
}

/**
 * TypeScript AST에서 CVA variable statement를 찾습니다.
 *
 * regex 기반 치환은 중첩 괄호, 포맷 차이, 주석, compoundVariants가 복잡한 경우
 * 잘못된 범위를 교체할 수 있습니다. 여기서는 TypeScript parser로 `*Variants = cva(...)`
 * 형태의 변수 선언 statement를 찾아 그 statement만 교체합니다. shadcn 컴포넌트는
 * `buttonVariants`뿐 아니라 `navigationMenuTriggerStyle`처럼 다른 이름을 쓸 수
 * 있으므로 변수명 패턴이 아니라 initializer가 `cva(...)`인지로 판정합니다.
 */
function findCvaStatement(
  source: string,
  targetName?: string,
): { start: number; end: number; exported: boolean; variableName: string } | { reason: string } {
  const sourceFile = ts.createSourceFile("component.tsx", source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const matches: Array<{ start: number; end: number; exported: boolean; variableName: string }> = [];

  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement) || statement.declarationList.declarations.length !== 1) continue;
    const [declaration] = statement.declarationList.declarations;
    if (!ts.isIdentifier(declaration.name)) continue;
    if (targetName && declaration.name.text !== targetName) continue;
    const initializer = declaration.initializer;
    if (!initializer || !ts.isCallExpression(initializer)) continue;
    const expression = initializer.expression;
    if (!ts.isIdentifier(expression) || expression.text !== "cva") continue;
    const exported = statement.modifiers?.some((modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword) ?? false;
    matches.push({ start: statement.getStart(sourceFile), end: statement.getEnd(), exported, variableName: declaration.name.text });
  }

  if (matches.length === 0) {
    return {
      reason: targetName
        ? `No CVA declaration named "${targetName}" was found.`
        : "No CVA variants declaration was found. Run shadcn add first or add a cva(...) declaration.",
    };
  }
  if (matches.length > 1) {
    return { reason: "Multiple CVA declarations were found. Set target.cvaName in the CVA config to choose one." };
  }
  return matches[0];
}

/**
 * 기존 shadcn/ui-compatible 컴포넌트 파일 안의 CVA 선언만 교체합니다.
 *
 * 컴포넌트 JSX, props interface, `asChild`, 접근성 속성은 shadcn scaffold와
 * 개발자가 관리한다고 보고 건드리지 않습니다.
 */
function replaceExistingCva(source: string, config: CvaConfig): { source: string; patched: boolean; reason?: string } {
  const range = findCvaStatement(source, config.target?.cvaName);
  if ("reason" in range) return { source, patched: false, reason: range.reason };
  return { source: `${source.slice(0, range.start)}${serializeCva(config, range.exported, range.variableName)}${source.slice(range.end)}`, patched: true };
}

/**
 * 텍스트 파일을 쓰기 전에 부모 디렉터리를 생성합니다.
 */
async function writeText(filePath: string, value: string): Promise<void> {
  await mkdir(dirname(filePath), { recursive: true });
  await writeFile(filePath, value);
}

/**
 * `--component` 또는 `--config` 입력을 기준으로 CVA config 파일을 읽습니다.
 */
async function loadConfig(args: Args): Promise<{ config: CvaConfig; configPath: string; kebab: string }> {
  const component = args.component;
  const configPath = args.config ?? (component ? join(cvaDir, `${toKebabCase(component)}.cva.json`) : undefined);
  if (!configPath) {
    throw new Error("Provide --component Button or --config path/to/button.cva.json.");
  }
  const config = JSON.parse(await readFile(configPath, "utf8")) as CvaConfig;
  return { config, configPath, kebab: toKebabCase(config.component) };
}

/**
 * shadcn CLI로 먼저 생성해야 할 컴포넌트 이름을 결정합니다.
 */
function shadcnComponentName(config: CvaConfig, kebab: string): string {
  return config.target?.shadcn ?? kebab;
}

/**
 * reports 폴더에 생성되는 Storybook 후보에서 실제 component 파일을 import할 상대 경로를 계산합니다.
 */
function moduleSpecifier(fromDir: string, targetPath: string): string {
  const withoutExtension = targetPath.replace(/\.[tj]sx?$/, "");
  const normalized = relative(fromDir, withoutExtension).split(sep).join("/");
  return normalized.startsWith(".") ? normalized : `./${normalized}`;
}

/**
 * component patch report를 생성하고, `--apply`가 안전할 때만 기존 파일을 수정합니다.
 *
 * 대상 파일이 없으면 임의 React component를 만들지 않고 shadcn CLI 실행 안내를
 * report에 남깁니다. 이는 컴포넌트 element, props, 접근성 패턴을 추측하지 않기
 * 위한 의도적인 제약입니다.
 */
async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const { componentDir } = await loadDesignSystemConfig();
  const { config, configPath, kebab } = await loadConfig(args);
  const targetPath = join(componentDir, `${kebab}.tsx`);
  const reportPath = join(reportDir, `${kebab}-patch-report.md`);
  const storyCandidatePath = join(reportDir, `${kebab}.stories.candidate.tsx`);
  const existing = existsSync(targetPath) ? await readFile(targetPath, "utf8") : null;
  const patchResult = existing
    ? replaceExistingCva(existing, config)
    : {
        source: "",
        patched: false,
        reason: `Target component does not exist. Scaffold it first with: pnpm dlx shadcn@latest add ${shadcnComponentName(config, kebab)}`,
      };
  const action = args.apply && patchResult.patched ? "patched-existing-component" : "wrote-report-only";

  const report = [
    `# ${config.component} Migration Report`,
    "",
    `- Config: \`${configPath}\``,
    `- Target: \`${targetPath}\``,
    `- Action: \`${action}\``,
    `- Safe patch available: \`${patchResult.patched ? "yes" : "no"}\``,
    patchResult.reason ? `- Reason: ${patchResult.reason}` : undefined,
    !existing ? `- Suggested scaffold command: \`pnpm dlx shadcn@latest add ${shadcnComponentName(config, kebab)}\`` : undefined,
    `- Base class count: ${config.base.length}`,
    `- Variant groups: ${Object.keys(config.variants).join(", ") || "none"}`,
    `- Unmapped style count: ${config.unmapped.length}`,
    "",
    "## Unmapped",
    "",
    config.unmapped.length ? config.unmapped.map((item) => `- ${item.path}: ${item.reason}`).join("\n") : "- None",
    "",
  ]
    .filter((line): line is string => typeof line === "string")
    .join("\n");

  await writeText(reportPath, report);

  if (args.apply && patchResult.patched) {
    await writeText(targetPath, patchResult.source);
  }
  await writeText(storyCandidatePath, candidateStory(config, targetPath));

  console.log(`${config.component}: ${action}. Report: ${reportPath}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
