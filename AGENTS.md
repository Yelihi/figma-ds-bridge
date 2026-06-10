# AGENTS.md

## Repository Role

This repository contains a frontend application or harness with a code-owned design system based on Tailwind CSS, CVA, and shadcn/ui-compatible components.

## Design System Migration Rules

When modifying design system files, follow this pipeline:

1. Figma tokens are the source of raw design values.
2. Normalized tokens become Tailwind theme values.
3. Figma component variants become CVA configs.
4. CVA configs are applied to shadcn/ui-compatible components.
5. Storybook stories must be updated for changed components.
6. Migration reports must be generated for unmapped tokens or styles.
7. Validation must run after design-system-related changes.

## Important Boundaries

- Do not force Figma tokens into shadcn default CSS variables unless explicitly requested.
- Do not invent missing token values.
- Do not silently remove existing component props.
- Preserve `className`, `asChild`, `disabled`, accessibility attributes, and TypeScript public APIs where possible.
- Prefer named exports.
- Keep generated modules side-effect free.
- Do not add production dependencies without explicit approval.
- Do not overwrite existing components blindly.
- Before patching a component, create a migration report.

## Design System Paths

- Figma MCP variables/styles dump: `design-system/tokens/figma/variables.raw.json`
- Normalized tokens: `design-system/tokens/normalized/tokens.json`
- Tailwind v4 theme output: `design-system/generated/tailwind-theme.css`
- Optional Tailwind compatibility metadata: `design-system/generated/tailwind-theme.ts`
- CVA config output: `design-system/generated/cva/*.cva.json`
- Migration reports: `design-system/reports/**`
- shadcn/ui-compatible components: resolved from `components.json` `aliases.ui`, then `design-system.config.json`, then fallback `components/ui`

## Shared Figma MCP Setup

Figma authentication and MCP access are required and user-local. Do not commit user credentials, access tokens, or account-specific MCP settings to this repository.

For shared use:

1. Each contributor connects Figma MCP in their own Codex environment.
2. The contributor verifies MCP access with `whoami` before reading design-system nodes.
3. Save the raw MCP variables/styles dump to `design-system/tokens/figma/variables.raw.json`.
4. Only then run `pnpm ds:normalize-tokens`.

This harness does not support URL-only, screenshot-only, export-only, or visual-guess fallback migration.

## Validation

After changing any of these paths:

- `tailwind.config.*`
- `components/ui/**`
- `src/components/**`
- `design-system/**`

Run:

```bash
pnpm ds:validate
```
