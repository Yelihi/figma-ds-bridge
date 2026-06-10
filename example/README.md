# Wanted Design System 예제

이 폴더는 `design-system-migration` 하네스가 실제 프로젝트 안에서 어떻게 동작하는지 확인하기 위한 Next.js 예제입니다.

구성은 다음을 전제로 합니다.

- Next.js
- TypeScript
- Tailwind CSS v4
- shadcn/ui-compatible component 구조
- CVA
- Storybook
- Figma MCP 기반 token dump

## 이 예제의 목적

이 예제는 Wanted Design System Community 파일을 참고해 만든 **하네스 검증용 샘플**입니다. 실제 Wanted Design System 전체를 완전하게 복제한 production design system은 아닙니다.

중요한 점은 “Codex가 감으로 UI를 구현한다”가 아니라 아래 파이프라인이 프로젝트 안에서 재현되는지 확인하는 것입니다.

```txt
Figma MCP variables dump
  -> normalized tokens
  -> Tailwind v4 @theme CSS
  -> shadcn/ui-compatible Button
  -> Storybook
  -> validation / report
```

## 원본 Figma dump 파일 정책

`design-system/tokens/figma/variables.raw.json`은 실제 Figma MCP에서 가져온 원본 dump 위치입니다.

이 파일은 private design-system 정보를 포함할 수 있으므로 git에 올리지 않습니다. 대신 예제 실행을 위해 아래 fixture를 제공합니다.

```txt
design-system/tokens/figma/variables.example.raw.json
```

예제를 처음 실행할 때는 fixture를 raw 입력으로 복사합니다.

```bash
cp design-system/tokens/figma/variables.example.raw.json design-system/tokens/figma/variables.raw.json
```

실제 프로젝트에서는 이 파일을 fixture로 만들지 말고 Figma MCP에서 다시 읽은 authoritative dump로 교체해야 합니다.

## 설치

루트에서 dependency를 설치한 뒤, 예제 폴더에서도 dependency를 설치합니다.

```bash
pnpm install
cd example
pnpm install
```

## 실행 순서

예제 폴더에서 아래 순서로 실행합니다.

```bash
cp design-system/tokens/figma/variables.example.raw.json design-system/tokens/figma/variables.raw.json
pnpm ds:normalize-tokens
pnpm ds:generate-tailwind
pnpm ds:report
pnpm ds:validate
pnpm dev
```

Storybook은 별도로 실행합니다.

```bash
pnpm storybook
```

Button story id는 다음과 같습니다.

```txt
ui-button--default
```

## 폴더 설명

```txt
example/
├── app/
├── components/
├── design-system/
├── stories/
├── components.json
├── package.json
└── README.md
```

### `app`

Next.js App Router 예제입니다.

| 파일 | 설명 |
|---|---|
| `app/layout.tsx` | 전역 레이아웃입니다. |
| `app/page.tsx` | Button과 token 적용 상태를 확인하는 예제 화면입니다. |
| `app/globals.css` | Tailwind CSS v4와 생성된 `@theme` CSS를 import합니다. |

### `components`

shadcn/ui-compatible component가 위치하는 폴더입니다.

| 파일 | 설명 |
|---|---|
| `components/ui/button.tsx` | CVA 기반 Button 예제입니다. `asChild`, `className`, public API 보존을 확인합니다. |
| `components/ui/index.ts` | named export를 위한 barrel 파일입니다. |

component 경로는 `components.json`의 `aliases.ui`를 기준으로 해석됩니다.

```json
{
  "aliases": {
    "ui": "@/components/ui"
  }
}
```

### `design-system`

하네스가 읽고 생성하는 design-system 산출물을 모아둔 폴더입니다.

| 경로 | 설명 |
|---|---|
| `design-system/tokens/figma/variables.example.raw.json` | 예제용 MCP-shaped fixture입니다. |
| `design-system/tokens/figma/variables.raw.json` | 실제 실행 입력입니다. gitignore 대상입니다. |
| `design-system/tokens/normalized/tokens.json` | normalized token 결과입니다. |
| `design-system/generated/tailwind-theme.css` | Tailwind CSS v4 `@theme` 결과입니다. |
| `design-system/docs/tokens.md` | token 문서입니다. |
| `design-system/reports/tokens/unmapped-tokens.json` | 매핑되지 않은 token report입니다. |
| `design-system/reports/tokens/figma-token-diff.md` | Figma token update check report입니다. |
| `design-system/reports/qa/design-system-report.md` | 전체 QA report입니다. |

### `stories`

Storybook story가 위치합니다.

| 파일 | 설명 |
|---|---|
| `stories/button.stories.tsx` | Button variants, sizes, disabled, asChild 케이스를 확인합니다. |

## 주요 명령

| 명령 | 설명 |
|---|---|
| `pnpm ds:normalize-tokens` | Figma MCP raw dump를 normalized token JSON으로 변환합니다. |
| `pnpm ds:generate-tailwind` | normalized token을 Tailwind v4 `@theme` CSS로 변환합니다. |
| `pnpm ds:extract-component-spec` | Figma MCP component raw dump를 component spec skeleton으로 변환합니다. |
| `pnpm ds:report` | token/component/story 상태를 QA report로 생성합니다. |
| `pnpm ds:validate` | design-system 산출물과 component hygiene을 검증합니다. |
| `pnpm build` | Next.js production build를 실행합니다. |
| `pnpm build-storybook` | Storybook static build를 실행합니다. |

## 실제 Figma MCP dump로 교체하기

실제 Wanted Design System 또는 다른 Figma Design System을 테스트할 때는 다음 위치를 새 dump로 교체합니다.

```txt
design-system/tokens/figma/variables.raw.json
```

그 후 다시 실행합니다.

```bash
pnpm ds:normalize-tokens
pnpm ds:generate-tailwind
pnpm ds:report
pnpm ds:validate
```

## 주의할 점

- `variables.raw.json`은 git에 올리지 않습니다.
- token이 Tailwind theme로 매핑되지 않으면 값을 만들지 않고 report에 남깁니다.
- shadcn 기본 CSS variable 이름으로 강제로 변환하지 않습니다.
- component migration은 한 번에 전체를 자동 변환하는 방식이 아니라, Figma component URL 단위로 점진적으로 진행하는 것을 전제로 합니다.
- shadcn에 없는 component는 먼저 shadcn CLI로 scaffold하고, 하네스는 생성된 파일 안의 CVA 선언만 교체합니다.
