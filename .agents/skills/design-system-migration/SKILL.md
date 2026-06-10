---
name: design-system-migration
description: Use when migrating an existing Figma Design System into a Tailwind CSS theme and shadcn/ui-compatible component system; includes token normalization, Tailwind theme generation, CVA config generation, component patching, Storybook stories, migration reports, and validation.
---

# Design System Migration

Use this skill to migrate Figma design-system inputs into code through a deterministic Figma MCP harness instead of implementing by visual guesswork.

## Required Pipeline

1. Verify local Figma MCP access with `whoami`.
2. Read Figma variables/styles through MCP and save the raw dump to `design-system/tokens/figma/variables.raw.json`.
3. Normalize tokens into `design-system/tokens/normalized/tokens.json`.
4. Generate Tailwind v4 `@theme` CSS from normalized tokens.
5. Apply the generated theme to the current project's Tailwind CSS configuration before component migration.
6. Migrate components one at a time from a user-provided Figma component URL.
7. Read component structure, variants, and style bindings through Figma MCP.
8. Save raw MCP component dumps to `design-system/components/figma/*.raw.json`.
9. Extract MCP-derived component specs to `design-system/components/*.json`.
10. Map spec classes against the current Tailwind theme and keep unmapped styles in reports.
11. Generate one CVA config JSON per component.
12. Create migration reports before any component patch.
13. Scaffold missing shadcn/ui-compatible components with shadcn CLI before patching.
14. Patch only the CVA declaration inside existing shadcn/ui-compatible files when a safe AST target exists.
15. Generate or update Storybook stories for changed components.
16. Report unmapped tokens and component styles instead of inventing values.
17. Run `pnpm ds:validate` after design-system-related changes.

## Hard Rules

- Do not convert Figma tokens directly into shadcn default variables like `--primary` or `--background` unless explicitly requested.
- Figma tokens become Tailwind theme values first.
- Figma component variants become CVA config.
- CVA config then drives shadcn/ui-compatible components.
- Class and token decisions must be grounded in the code project's Tailwind CSS theme.
- Anything outside the Tailwind theme is treated as MCP-backed component migration: either mapped to an existing shadcn/ui component or represented as a new component interface/CVA candidate.
- Preserve `className`, `asChild`, `disabled`, accessibility attributes, TypeScript types, and the public component API where possible.
- Use the existing public component API for code-facing names. If naming is ambiguous, follow the Figma Design System naming.
- Prefer named exports and strict-friendly TypeScript.
- Keep generated modules side-effect free.
- Do not overwrite existing components blindly.
- Do not synthesize a React component from a generic Button template.
- If a shadcn component target does not exist, report the shadcn scaffold command first.
- If no matching shadcn/ui component exists, generate CVA/report artifacts and ask developers to scaffold or implement the component explicitly.
- Do not perform URL-only, screenshot-only, export-only, or visual-guess migration.

## Commands

Run the pipeline in order:

```bash
pnpm ds:normalize-tokens
pnpm ds:generate-tailwind
pnpm ds:extract-component-spec -- --component Button --input design-system/components/figma/button.raw.json --figma-url <node-url> --shadcn button
pnpm ds:generate-cva
pnpm ds:patch-component -- --component Button
pnpm ds:check-figma-updates -- --next design-system/tokens/figma/variables.next.raw.json
pnpm ds:validate
```

Save the raw Figma MCP variables/styles result to `design-system/tokens/figma/variables.raw.json` before running `pnpm ds:normalize-tokens`.

Use `pnpm ds:patch-component -- --component Button --apply` only after reviewing the generated report.
The patch command uses TypeScript AST to replace only the `*Variants = cva(...)` declaration.
The patch command also writes a Storybook story candidate to `design-system/reports/components/*.stories.candidate.tsx`.

## References

- Read `references/design-system-migration-guide.md` for the full workflow and report expectations.
- Read `references/figma-mcp-setup.md` before asking contributors to connect Figma MCP.
- Read `references/component-migration-workflow.md` before patching shadcn/ui-compatible components.
- Read `references/qa-report.md` before generating QA reports.
- Read `references/token-normalization-rules.md` before changing token mapping behavior.
- Read `references/cva-schema.md` before changing CVA config shape.

## Assets

- `assets/cva-component.schema.json` defines the config contract.
- `assets/button.cva.example.json` is the reference Button CVA config.
- `assets/figma-mcp-variables.example.json` shows the preferred MCP variable dump shape.

## Scripts

- `scripts/normalize-figma-tokens.ts`
- `scripts/generate-tailwind-theme.ts`
- `scripts/extract-figma-component-spec.ts`
- `scripts/generate-cva-config.ts`
- `scripts/patch-shadcn-component.ts`
- `scripts/check-figma-token-updates.ts`
- `scripts/check-figma-component-updates.ts`
- `scripts/generate-design-system-report.ts`
- `scripts/validate-design-system.ts`
