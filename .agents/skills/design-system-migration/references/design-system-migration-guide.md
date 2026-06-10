# Design System Migration Guide

## Intent

This harness makes Codex migrate a Figma Design System through explicit MCP-backed artifacts:

Figma MCP variables/styles -> normalized tokens -> Tailwind v4 theme -> project Tailwind application -> component-by-component MCP extraction -> CVA configs -> shadcn/ui-compatible component scaffold and CVA patch -> Storybook stories -> validation.

Codex should not implement components from visual intuition alone. Every generated class should trace back to a normalized token, a component specification, an existing component API, or a documented report entry.

## Source Priority

Figma MCP variables/styles are required. Do not use URL-only, screenshot-only, token-export-only, documentation-table, or visual-inspection fallback as source truth.

Figma MCP authentication is contributor-local. The repository should contain raw MCP inputs and migration outputs, not Figma credentials or account-specific MCP settings. See `figma-mcp-setup.md` before sharing the harness with other contributors.

## Inputs

- Figma file URL or node-specific component URL
- Figma MCP variables/styles dump: `design-system/tokens/figma/variables.raw.json`
- Figma MCP component raw dumps: `design-system/components/figma/*.raw.json`
- Component JSON specs: `design-system/components/*.json`
- Existing shadcn/ui-compatible components from the configured component directory

## Shared Setup

After cloning the repository, contributors need this source input before running the token pipeline:

- A local Figma MCP variables/styles dump saved to `design-system/tokens/figma/variables.raw.json`

If it does not exist, the normalizer should stop instead of inventing token values.

## Outputs

- Normalized tokens: `design-system/tokens/normalized/tokens.json`
- Optional token documentation: `design-system/docs/tokens.md`
- Tailwind v4 theme CSS: `design-system/generated/tailwind-theme.css`
- Optional Tailwind compatibility metadata module: `design-system/generated/tailwind-theme.ts`
- Optional Tailwind theme JSON: `design-system/generated/tailwind-theme.json`
- CVA configs: `design-system/generated/cva/*.cva.json`
- Patch reports: `design-system/reports/components/*.md`
- Token reports: `design-system/reports/tokens/*.json`
- Candidate Storybook stories: `design-system/reports/components/*.stories.candidate.tsx`
- QA report: `design-system/reports/qa/design-system-report.md`

## Migration Rules

- Keep MCP token names as meaningful Tailwind namespaces such as `brand.500`, `neutral.100`, `radius.md`, or `spacing.4`.
- Classify tokens by CSS property and Tailwind theme destination, not by shadcn semantic variable defaults.
- Do not collapse Figma tokens into shadcn semantic defaults unless a human asks for that mapping.
- If a token cannot be mapped to a Tailwind theme bucket, write it to `design-system/reports/tokens/unmapped-tokens.json`.
- If a component class, variant, state, or style cannot be mapped, write it into the component report.
- Prefer generated CVA config over hand-authored class strings.
- Preserve existing component exports and props unless the report says a manual review is required.
- Apply the generated Tailwind theme to the project before migrating individual components.
- Migrate components one at a time from user-provided Figma component URLs using MCP reads.
- For shadcn-missing components, generate CVA/report artifacts and report the shadcn scaffold command before patching.

## Component Patching Safety

Before patching a component:

1. Generate or load its CVA config.
2. Inspect the existing component under the configured component directory.
3. Compare against the existing public API and use it for code-facing names where possible.
4. If naming or behavior is ambiguous, follow the Figma Design System and record the ambiguity.
5. Write a report describing the patch action, preserved API, missing API, and unmapped styles.
6. If the existing file contains a compatible `cva(...)` declaration, patch only that declaration through TypeScript AST.
7. If no safe patch target exists, write the reason and suggested scaffold command to the report and stop.

## Storybook

When a component is changed, generate or update a story using the public component API. Stories should cover base usage and each mapped variant group. Component-specific states such as disabled, loading, or ARIA examples should be added only when the component spec or existing API confirms support.

## Validation

Run:

```bash
pnpm ds:validate
```

Validation should check JSON validity, CVA config shape, required reports, generated Tailwind outputs, and patch safety markers.
