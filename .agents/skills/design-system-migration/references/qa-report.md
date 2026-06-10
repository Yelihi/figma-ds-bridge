# QA Report

Run:

```bash
pnpm ds:report
```

The report is written to:

```txt
design-system/reports/qa/design-system-report.md
```

## Checks

- Figma MCP variables dump exists
- normalized token count
- unmapped token count
- Tailwind v4 theme CSS exists
- CVA config count
- hardcoded color, default Tailwind palette, and direct px usage in configured shadcn/ui components
- Storybook story presence for configured shadcn/ui components
- Figma token/component diff reports when generated

## Component Path

The report uses the same configurable component directory resolver as component patching:

1. `components.json` `aliases.ui`
2. `components.json` `aliases.components` + `/ui`
3. `design-system.config.json`
4. fallback `components/ui`

## Interpretation

The QA report is a migration readiness snapshot. It does not replace `pnpm ds:validate`; use both before considering a design-system change complete.
