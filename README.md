# Figma Design System Migration Harness

이 저장소는 Figma Design System을 **Tailwind CSS v4 theme + CVA + shadcn/ui-compatible component** 구조로 옮기기 위한 Codex 하네스입니다.

현재 전제는 명확합니다.

```txt
Figma MCP 필수
```

이 하네스는 Figma URL만 보고 추측하거나, 스크린샷에서 색을 찍거나, 문서 표를 보고 임의로 토큰을 만드는 방식은 지원하지 않습니다. Figma MCP로 variables, styles, component node, layer tree, variant 정보를 구조화된 데이터로 읽은 뒤에만 migration을 진행합니다.

## 핵심 원칙

1. Figma MCP variables/styles가 token source입니다.
2. Figma token은 먼저 Tailwind v4 `@theme` 값이 됩니다.
3. Figma component variant는 CVA config가 됩니다.
4. CVA config를 shadcn/ui-compatible component에 적용합니다.
5. 기존 public API, `className`, `asChild`, 접근성 속성, TypeScript 타입을 최대한 보존합니다.
6. 매핑할 수 없는 값은 invent하지 않고 report에 남깁니다.
7. 변경 후에는 validation과 Storybook으로 확인합니다.

## 왜 Figma MCP가 필요한가

Figma URL은 “어느 파일/노드를 볼지” 알려주는 주소일 뿐입니다. 실제 migration에 필요한 값은 URL 안에 들어 있지 않습니다.

컴포넌트와 토큰 migration에는 아래 정보가 필요합니다.

- Figma variables/styles
- layer tree
- auto layout 방향, gap, padding, sizing
- fill, stroke, radius, shadow, opacity
- text style, font size, line height, weight
- component set variants
- boolean/text/instance swap props
- variable/style binding

MCP가 없으면 Codex는 눈으로 보고 추정해야 합니다. 이 프로젝트에서는 그 방식을 의도적으로 배제합니다.

## 지금까지의 설계 변화

처음에는 token export, markdown spec, visual candidate 같은 fallback도 고려했습니다. 하지만 검토 과정에서 “감으로 구현하지 않는 하네스”라는 목표를 위해 범위를 줄였습니다.

현재 설계는 다음과 같습니다.

```txt
Figma MCP
  -> variables/styles raw dump
  -> normalized tokens
  -> Tailwind v4 @theme CSS
  -> MCP-derived component specs
  -> CVA config
  -> shadcn/ui-compatible patch or candidate
  -> Storybook
  -> QA report / validation
```

## 전체 폴더 구조

```txt
.
├── AGENTS.md
├── LICENSE
├── README.md
├── install.sh
├── package.json
├── .github/
├── .codex/
├── .agents/
└── example/
```

### 루트 파일

| 파일 | 설명 |
|---|---|
| `README.md` | 이 문서입니다. 하네스의 목적, 구조, 사용법을 설명합니다. |
| `AGENTS.md` | Codex가 이 저장소에서 지켜야 할 design-system migration 규칙입니다. |
| `LICENSE` | MIT 라이선스입니다. |
| `install.sh` | 다른 프로젝트에 하네스를 설치하는 스크립트입니다. |
| `package.json` | 루트에서 하네스 스크립트를 실행하기 위한 `ds:*` 명령을 담고 있습니다. |
| `pnpm-lock.yaml` | 루트 하네스 실행에 필요한 dev dependency lockfile입니다. |

## `.github` 폴더

GitHub Actions 기반 검증 workflow를 담습니다.

| 파일 | 설명 |
|---|---|
| `.github/workflows/validate.yml` | PR과 `main`/`master` push에서 하네스 type-check, `ds:validate`, 예제 token generation, Next build, Storybook build를 실행합니다. |

이 검증은 husky보다 repository 공유에 맞춘 기본 장치입니다. 각 사용자의 로컬 환경에 hook 설치를 강제하지 않고, PR 단위로 같은 검증을 실행합니다.

## `.agents` 폴더

`.agents`는 Codex skill을 담는 폴더입니다. 이 저장소의 핵심 하네스는 여기에 있습니다.

```txt
.agents/skills/design-system-migration/
├── SKILL.md
├── assets/
├── references/
└── scripts/
```

### `.agents/skills/design-system-migration/SKILL.md`

Codex가 `design-system-migration` 작업을 할 때 가장 먼저 읽는 진입 문서입니다.

여기에는 다음 내용이 있습니다.

- MCP 필수 전제
- token migration 순서
- component migration 순서
- 금지 사항
- 실행 명령
- 참고해야 할 reference 문서 목록

### `.agents/skills/design-system-migration/assets`

스키마와 예제 데이터를 담습니다.

| 파일 | 설명 |
|---|---|
| `cva-component.schema.json` | CVA config JSON의 구조 계약입니다. |
| `button.cva.example.json` | Button component CVA config 예시입니다. |
| `figma-mcp-variables.example.json` | Figma MCP variables dump가 어떤 형태일 수 있는지 보여주는 예시입니다. |

### `.agents/skills/design-system-migration/references`

긴 설명과 세부 규칙을 분리한 문서 폴더입니다.

| 파일 | 설명 |
|---|---|
| `figma-mcp-setup.md` | 사용자가 Figma MCP를 연결하고 raw dump를 준비하는 방법을 설명합니다. |
| `design-system-migration-guide.md` | 전체 migration workflow와 산출물 규칙을 설명합니다. |
| `token-normalization-rules.md` | Figma MCP token을 Tailwind theme category로 분류하는 규칙입니다. |
| `cva-schema.md` | CVA config가 가져야 할 필드와 의미를 설명합니다. |
| `component-migration-workflow.md` | component URL을 MCP로 읽고 CVA/shadcn component로 옮기는 절차입니다. |
| `qa-report.md` | `pnpm ds:report`가 생성하는 QA report의 목적과 해석 방법입니다. |

### `.agents/skills/design-system-migration/scripts`

실제로 하네스 작업을 수행하는 TypeScript 스크립트입니다.

| 파일 | 역할 |
|---|---|
| `design-system-config.ts` | shadcn `components.json` 또는 `design-system.config.json`에서 component 경로를 해석합니다. |
| `design-system-audit.ts` | hardcoded style, Tailwind 기본 팔레트, story 누락 등을 검사하는 공통 audit helper입니다. |
| `normalize-figma-tokens.ts` | `design-system/tokens/figma/variables.raw.json`을 읽어 normalized token JSON을 생성합니다. |
| `generate-tailwind-theme.ts` | normalized token을 Tailwind v4 `@theme` CSS로 변환합니다. |
| `extract-figma-component-spec.ts` | Figma MCP component raw dump를 component spec skeleton으로 변환합니다. |
| `generate-cva-config.ts` | MCP-derived component spec JSON에서 CVA config를 생성합니다. |
| `patch-shadcn-component.ts` | CVA config를 기존 shadcn/ui-compatible component에 안전하게 적용하거나 candidate를 생성합니다. |
| `check-figma-token-updates.ts` | MCP로 새로 받은 variables dump와 현재 dump를 비교해 token diff report를 생성합니다. |
| `check-figma-component-updates.ts` | MCP로 새로 받은 component spec과 현재 spec을 비교해 component diff report를 생성합니다. |
| `generate-design-system-report.ts` | token/component/story/style 상태를 요약한 QA report를 생성합니다. |
| `validate-design-system.ts` | design-system 관련 산출물과 component hygiene을 검증합니다. |

## `.codex` 폴더

`.codex`는 Codex 실행 설정과 hook을 담습니다.

```txt
.codex/
├── config.toml
├── hooks.json
└── hooks/
```

### `.codex/config.toml`

하네스 설정입니다.

현재 주요 설정은 다음과 같습니다.

```toml
[skills]
local_paths = [".agents/skills"]

[design_system_migration]
figma_mcp_variables = "design-system/tokens/figma/variables.raw.json"
normalized_tokens = "design-system/tokens/normalized/tokens.json"
tailwind_theme = "design-system/generated/tailwind-theme.css"
cva_output_dir = "design-system/generated/cva"
component_json_dir = "design-system/components"
reports_dir = "design-system/reports"
validation_command = "pnpm ds:validate"
```

component output directory는 여기서 고정하지 않습니다. shadcn처럼 `components.json`을 우선 읽습니다.

### component 경로 해석 규칙

`components/ui` 경로는 하드코딩하지 않고 아래 순서로 해석합니다.

```txt
1. components.json aliases.ui
2. components.json aliases.components + /ui
3. design-system.config.json componentDir
4. design-system.config.json componentOutputDir
5. design-system.config.json components.ui
6. fallback components/ui
```

예를 들어 shadcn `components.json`이 이렇게 되어 있으면:

```json
{
  "aliases": {
    "components": "@/components",
    "ui": "@/components/ui"
  }
}
```

하네스는 component directory를 `components/ui`로 해석합니다.

다른 구조를 쓰고 싶다면 `design-system.config.json`을 둘 수 있습니다.

```json
{
  "componentDir": "src/components/ui"
}
```

### `.codex/hooks.json`

Codex hook 설정입니다.

현재 hook은 세 가지입니다.

| hook | 역할 |
|---|---|
| `validate-design-system-change` | `design-system/**`, component, Tailwind 설정 변경 후 `pnpm ds:validate`를 실행합니다. |
| `check-design-token-usage` | component 코드에서 hardcoded color, Tailwind 기본 팔레트, 직접 px 값을 감지합니다. |
| `check-story-exists` | component 파일에 대응하는 Storybook story가 있는지 확인합니다. |

### `.codex/hooks`

| 파일 | 설명 |
|---|---|
| `validate-design-system-change.ts` | 변경 경로가 design-system 관련이면 `ds:validate`를 실행합니다. |
| `check-design-token-usage.ts` | component 코드의 hardcoded style 사용을 검사합니다. |
| `check-story-exists.ts` | component story 누락을 검사합니다. |

## `example` 폴더

`example`은 하네스 검증용 Next.js 프로젝트입니다.

```txt
example/
├── app/
├── components.json
├── components/ui/
├── design-system/
├── stories/
├── package.json
└── README.md
```

예제 폴더의 자세한 실행 방법과 파일 설명은 `example/README.md`에 정리되어 있습니다.

### `example/package.json`

Next.js, Tailwind v4, Storybook, shadcn-style Button을 가진 예제 앱 설정입니다.

주요 명령:

```bash
pnpm ds:normalize-tokens
pnpm ds:generate-tailwind
pnpm ds:extract-component-spec -- --component Button --input design-system/components/figma/button.raw.json --figma-url <figma-node-url> --shadcn button
pnpm ds:generate-cva
pnpm ds:patch-component -- --component Button
pnpm ds:check-figma-updates -- --next design-system/tokens/figma/variables.next.raw.json
pnpm ds:check-component-updates -- --component Button --next design-system/components/button.next.json
pnpm ds:report
pnpm ds:validate
pnpm build
pnpm storybook
pnpm build-storybook
```

### `example/components.json`

shadcn 스타일 설정 파일입니다.

중요한 값:

```json
{
  "aliases": {
    "ui": "@/components/ui",
    "utils": "@/lib/utils"
  }
}
```

하네스는 이 값을 읽어 component patch 대상 경로를 결정합니다.

### `example/app/globals.css`

Tailwind v4와 generated theme를 연결합니다.

```css
@import "tailwindcss";
@import "../design-system/generated/tailwind-theme.css";
```

그 아래에는 shadcn semantic alias를 정의할 수 있습니다. 단, Figma token을 바로 `--primary`, `--background` 같은 shadcn 변수로 밀어 넣지 않고, 먼저 Tailwind theme token으로 만든 뒤 alias를 정의합니다.

### `example/components/ui/button.tsx`

shadcn/ui-compatible Button 예제입니다.

특징:

- `cva` 사용
- `asChild` 지원
- `className` 병합 보존
- `VariantProps` 타입 사용
- generated Tailwind token class 사용

### `example/stories/button.stories.tsx`

Button Storybook story입니다.

Story id는 다음과 같습니다.

```txt
ui-button--default
```

예전에 Storybook에서 `Couldn't find story matching 'ui-button--default'` 문제가 있었기 때문에, story title은 `UI/Button`으로 유지합니다.

## `example/design-system` 폴더

실제 migration 산출물이 모이는 곳입니다.

```txt
example/design-system/
├── docs/
├── generated/
├── reports/
└── tokens/
```

### `example/design-system/tokens`

token source와 normalized token이 들어갑니다.

| 파일 | 설명 |
|---|---|
| `tokens/figma/variables.raw.json` | Figma MCP variables/styles raw dump 위치입니다. private design-system 정보를 포함할 수 있으므로 gitignore 대상입니다. |
| `tokens/figma/variables.example.raw.json` | 예제 실행을 위한 MCP-shaped fixture입니다. clone 직후 예제를 실행할 때 `variables.raw.json`으로 복사합니다. |
| `tokens/normalized/tokens.json` | normalizer가 생성한 deterministic normalized token 목록입니다. |

### `example/design-system/generated`

코드에서 사용하는 generated output입니다.

| 파일 | 설명 |
|---|---|
| `generated/tailwind-theme.css` | Tailwind v4 `@theme` 파일입니다. 실제 앱이 import하는 핵심 output입니다. |

기본 lean mode에서는 `tailwind-theme.ts`, `tailwind-theme.json`을 생성하지 않습니다.

필요할 때만:

```bash
pnpm ds:generate-tailwind -- --emit-metadata
```

처럼 확장할 수 있도록 스크립트가 준비되어 있습니다.

### `example/design-system/reports`

검증과 QA 결과가 들어갑니다.

| 파일 | 설명 |
|---|---|
| `reports/tokens/unmapped-tokens.json` | Tailwind theme category로 매핑하지 못한 token 목록입니다. 현재 example은 빈 배열입니다. |
| `reports/qa/design-system-report.md` | `pnpm ds:report`가 생성한 QA snapshot입니다. |

component migration을 실행하면 아래 파일들이 추가될 수 있습니다.

```txt
design-system/reports/components/*.md
design-system/reports/components/*.stories.candidate.tsx
```

### `example/design-system/docs`

사람이 읽기 위한 보조 문서 output입니다.

| 파일 | 설명 |
|---|---|
| `docs/tokens.md` | normalized token을 markdown table로 정리한 문서입니다. 필수 runtime 파일은 아닙니다. |

## 설치 방법

다른 프로젝트에 이 하네스를 설치하려면:

```bash
./install.sh /path/to/target-project
```

설치 스크립트가 하는 일:

1. `.agents/skills/design-system-migration` 복사
2. `.codex` 설정과 hook 복사
3. 대상 프로젝트에 `AGENTS.md`가 없으면 생성
4. 대상 `package.json`에 `ds:*` scripts 추가
5. `design-system/tokens/figma`, `design-system/components`, `design-system/reports` 폴더 생성

설치 후 대상 프로젝트에서:

```bash
pnpm install
pnpm ds:validate
```

프로젝트에 `tsx`가 없다면 dev dependency로 추가해야 합니다.

## Figma MCP 준비

각 사용자는 자신의 Codex 환경에서 Figma MCP를 연결해야 합니다.

먼저 현재 인증 계정을 확인합니다.

```txt
Figma MCP whoami
```

필요 조건:

- 대상 Figma 파일 접근 권한
- MCP 호출 가능한 Figma plan/seat
- 큰 design system을 읽을 수 있는 충분한 quota

현재까지의 테스트에서 Starter + View seat는 MCP call limit 때문에 부족했습니다. 실사용에는 Dev 또는 Full seat가 있는 유료 plan을 권장합니다.

## Token Pipeline

1. Figma MCP로 variables/styles를 읽습니다.
2. raw 결과를 아래 경로에 저장합니다.

```txt
design-system/tokens/figma/variables.raw.json
```

3. token normalize를 실행합니다.

```bash
pnpm ds:normalize-tokens
```

4. Tailwind v4 theme를 생성합니다.

```bash
pnpm ds:generate-tailwind
```

5. 검증합니다.

```bash
pnpm ds:validate
```

산출물:

```txt
design-system/tokens/normalized/tokens.json
design-system/generated/tailwind-theme.css
design-system/reports/tokens/unmapped-tokens.json
```

## Component Pipeline

component는 한 번에 모두 옮기지 않고, 하나씩 진행합니다.

요약하면 이 하네스의 component migration은 다음 흐름입니다.

```txt
Figma component URL 전달
-> MCP로 node 정보 추출
-> raw dump 저장
-> 하네스가 component spec JSON 생성
-> 하네스/Codex가 shadcn 대상 component를 판단
-> shadcn CLI로 component scaffold
-> spec JSON을 CVA config로 변환
-> 기존 shadcn component 내부의 cva(...) 설정만 patch
-> Storybook 후보/검증/report 생성
```

하네스가 직접 “완성 React component 구현”을 생성하는 것은 아닙니다. shadcn에 있는 컴포넌트라면 먼저 `shadcn add button` 같은 방식으로 안전한 기본 구현을 만들고, 하네스는 그 안의 CVA 스타일 설정을 Figma spec 기반으로 바꿉니다.

shadcn에 없는 컴포넌트라면 하네스는 JSON spec, CVA config, report, Storybook 후보까지 만들 수 있습니다. 실제 React component 구조와 public API 확정은 개발자/Codex가 별도로 구현하고, 이후 그 파일 안에 `cva(...)`가 생기면 하네스가 patch할 수 있습니다.

1. 사용자로부터 Figma component node URL을 받습니다.
2. Codex가 Figma MCP로 node structure, variants, style binding을 읽습니다.
3. MCP raw component dump를 저장합니다.

```txt
design-system/components/figma/<component>.raw.json
```

4. raw dump에서 MCP-derived component spec skeleton을 생성합니다.

```bash
pnpm ds:extract-component-spec -- --component Button --input design-system/components/figma/button.raw.json --figma-url <figma-node-url> --shadcn button
```

한 파일 안에 `cva(...)` 선언이 여러 개 있는 shadcn component라면 spec의 `target.cvaName`에 교체할 CVA 변수명을 지정합니다. children을 받지 않는 component의 story 후보는 `story.renderKind`를 `selfClosing`으로 둡니다.

5. MCP-derived component spec을 검토하고 Tailwind theme 기준 class mapping을 채웁니다.

```txt
design-system/components/<component>.json
```

이 spec은 raw Figma layer dump 그 자체가 아니라, MCP로 읽은 Figma component 구조와 style binding을 Tailwind theme 기준으로 매핑한 결과입니다. 매핑할 수 없는 fill, stroke, spacing, variant style은 `unmapped`에 남겨야 하며, 스크립트가 값을 invent하지 않습니다.

6. CVA config를 생성합니다.

```bash
pnpm ds:generate-cva
```

`ds:generate-cva`는 `design-system/components/*.json`을 읽어 `design-system/generated/cva/*.cva.json`으로 안정화합니다. class 순서는 Tailwind 충돌 해결에 의미가 있으므로 보존합니다.

7. 대상 shadcn/ui-compatible component가 없다면 먼저 shadcn CLI로 scaffold합니다.

```bash
pnpm dlx shadcn@latest add button
```

8. component patch report를 생성합니다.

```bash
pnpm ds:patch-component -- --component Button
```

9. report를 검토한 뒤 안전할 때만 apply합니다.

```bash
pnpm ds:patch-component -- --component Button --apply
```

`ds:patch-component`는 component JSX, props interface, `asChild`, 접근성 패턴을 임의로 만들지 않습니다. 기존 shadcn component 파일 안에서 TypeScript AST로 `cva(...)` 선언만 찾아 교체합니다. 한 파일에 `cva(...)`가 여러 개 있으면 `target.cvaName`을 지정해야 합니다. 안전한 CVA 선언을 찾지 못하면 파일을 수정하지 않고 report에 이유를 남깁니다.

10. Storybook과 validation을 확인합니다.

```bash
pnpm ds:validate
pnpm build-storybook
```

## QA Report

현재 design-system 상태를 한 번에 보고 싶다면:

```bash
pnpm ds:report
```

출력:

```txt
design-system/reports/qa/design-system-report.md
```

포함 내용:

- component directory
- Figma MCP raw dump 존재 여부
- normalized token count
- unmapped token count
- Tailwind v4 theme CSS 존재 여부
- CVA config count
- hardcoded style violation count
- missing stories count
- token diff report 생성 여부
- component spec diff report 생성 여부

## Figma DS 업데이트 체크

현재 하네스는 Figma 파일을 백그라운드에서 자동 polling하지 않습니다. 대신 **Figma MCP로 최신 dump/spec를 다시 읽은 뒤 기존 파일과 비교**하는 방식으로 업데이트를 체크합니다.

이 방식은 의도적입니다.

- Figma MCP 호출은 사용자 계정, 권한, quota에 묶여 있습니다.
- Figma 원격 변경을 자동으로 감지하려면 별도 scheduler나 CI credential이 필요합니다.
- 이 저장소는 credential을 보관하지 않습니다.

### Token 업데이트 체크

1. Figma MCP로 최신 variables/styles를 다시 읽습니다.
2. 최신 결과를 임시 파일로 저장합니다.

```txt
design-system/tokens/figma/variables.next.raw.json
```

3. 현재 dump와 비교합니다.

```bash
pnpm ds:check-figma-updates -- --next design-system/tokens/figma/variables.next.raw.json
```

생성되는 report:

```txt
design-system/reports/tokens/figma-token-diff.json
design-system/reports/tokens/figma-token-diff.md
```

report에는 아래 항목이 들어갑니다.

- added token
- removed token
- changed token
- current token count
- next token count

4. 변경 내용을 검토한 뒤, 최신 dump를 현재 source로 승격합니다.

```bash
cp design-system/tokens/figma/variables.next.raw.json design-system/tokens/figma/variables.raw.json
pnpm ds:normalize-tokens
pnpm ds:generate-tailwind
pnpm ds:report
pnpm ds:validate
```

### Component 업데이트 체크

component도 같은 방식으로 비교합니다.

1. Figma MCP로 특정 component node를 다시 읽습니다.
2. 최신 component spec을 임시 파일로 저장합니다.

```txt
design-system/components/button.next.json
```

3. 현재 spec과 비교합니다.

```bash
pnpm ds:check-component-updates -- --component Button --next design-system/components/button.next.json
```

또는 current path를 직접 지정할 수 있습니다.

```bash
pnpm ds:check-component-updates -- --current design-system/components/button.json --next design-system/components/button.next.json
```

생성되는 report:

```txt
design-system/reports/components/component-spec-diff.json
design-system/reports/components/component-spec-diff.md
```

diff 검토 후 변경을 반영하려면:

```bash
cp design-system/components/button.next.json design-system/components/button.json
pnpm ds:generate-cva
pnpm ds:patch-component -- --component Button
pnpm ds:report
pnpm ds:validate
```

`--apply`는 patch report를 확인한 뒤 안전할 때만 사용합니다.

## Validation

```bash
pnpm ds:validate
```

검증 항목:

- MCP raw token dump 존재 여부
- normalized token JSON 구조
- unmapped token report 존재 여부
- Tailwind v4 generated CSS 존재 여부
- CVA config shape
- component candidate와 report 짝
- component 코드의 hardcoded style 사용
- component story 누락

## Wanted Design System 기준 메모

Wanted Design System Community를 기준으로 볼 때, Figma 내 source 영역은 대략 이렇게 나뉩니다.

```txt
Foundation
- atomic
- semantic
- typography
- grid

Theme
- icon
- logo

Element
- basic
- spacing
- decorate
```

하네스 기준:

- `Foundation / atomic`: primitive Tailwind theme token 후보
- `Foundation / semantic`: semantic token alias 후보
- `Foundation / typography`: font, text, leading, weight token
- `Foundation / grid`: screen, container, layout token
- `Theme / icon`, `logo`: theme token보다는 asset/component 영역
- `Element / basic`, `spacing`, `decorate`: 일부 token, 일부 component/CVA 영역

단, 이 분류도 MCP로 읽은 구조화된 값이 있을 때만 source로 인정합니다.

## 자주 쓰는 명령

루트에서:

```bash
pnpm ds:validate
```

example에서:

```bash
cd example
pnpm ds:normalize-tokens
pnpm ds:generate-tailwind
pnpm ds:extract-component-spec -- --component Button --input design-system/components/figma/button.raw.json --figma-url <figma-node-url> --shadcn button
pnpm ds:generate-cva
pnpm ds:patch-component -- --component Button
pnpm ds:check-figma-updates -- --next design-system/tokens/figma/variables.next.raw.json
pnpm ds:check-component-updates -- --component Button --next design-system/components/button.next.json
pnpm ds:report
pnpm ds:validate
pnpm build
pnpm storybook
pnpm build-storybook
```

## 하지 않는 것

이 하네스는 아래를 하지 않습니다.

- 스크린샷에서 token 추출
- Figma URL만으로 component 구현
- visual inspection을 source truth로 사용
- Figma token을 바로 shadcn default variable로 변환
- 기존 component를 무조건 덮어쓰기
- MCP 없이 token/component migration 진행
