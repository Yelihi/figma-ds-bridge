# Component Migration Workflow

## Source Rule

Component migration requires Figma MCP. A Figma URL is only a pointer; MCP reads provide the layer tree, component properties, variants, styles, and bindings needed for a deterministic migration.

## Configurable Component Directory

The harness resolves the shadcn/ui component directory in this order:

1. `components.json` `aliases.ui`
2. `components.json` `aliases.components` + `/ui`
3. `design-system.config.json` `componentDir`
4. `design-system.config.json` `componentOutputDir`
5. `design-system.config.json` `components.ui`
6. fallback `components/ui`

Examples:

```json
{
  "aliases": {
    "components": "@/components",
    "ui": "@/components/ui"
  }
}
```

```json
{
  "componentDir": "src/components/ui"
}
```

## Pipeline

Summary:

```txt
Figma component URL
-> MCP node extraction
-> raw dump
-> component spec JSON
-> shadcn target decision
-> shadcn CLI scaffold
-> CVA config generation
-> patch only cva(...) inside the existing shadcn component
-> Storybook candidate / validation / report
```

The harness does not generate a finished React component implementation from scratch. It uses shadcn CLI for known shadcn targets, then patches only the CVA styling configuration. For non-shadcn components, it can produce specs, CVA config, reports, and Storybook candidates; developers still need to define the component structure and public API.

1. Read a node-specific Figma component URL with MCP.
2. Extract component set properties, variants, states, slots, dimensions, and token/style bindings.
3. Save the raw MCP component dump to `design-system/components/figma/<component>.raw.json`.
4. Run `pnpm ds:extract-component-spec -- --component <Name> --input design-system/components/figma/<component>.raw.json --figma-url <node-url> --shadcn <shadcn-name>`.
5. Map the MCP-derived Figma values to Tailwind theme classes and save the reviewed spec to `design-system/components/<component>.json`.
   - The spec is not a raw visual dump.
   - The spec must contain confirmed `base`, `variants`, and `unmapped` fields.
   - Do not invent Tailwind classes for values that cannot be mapped.
6. Run `pnpm ds:generate-cva`.
7. Review the generated CVA config and migration report.
8. If the target shadcn/ui-compatible component does not exist, scaffold it first with shadcn CLI.
9. Run `pnpm ds:patch-component -- --component <Name>`.
10. Use `--apply` only when the report says an existing CVA declaration can be patched safely.
11. Run `pnpm ds:validate`.

## Safety Rules

- Preserve public component API where possible.
- Preserve `className`, `asChild`, refs, disabled behavior, and accessibility attributes.
- Do not overwrite components blindly.
- If no shadcn/ui-compatible target exists, report the suggested shadcn scaffold command first.
- The patcher uses TypeScript AST to replace only a selected `cva(...)` declaration; it does not generate component JSX from a Button template.
- If a file contains multiple `cva(...)` declarations, set `target.cvaName` in the component spec.
- For components that do not accept children, set `story.renderKind` to `selfClosing`.
- Write unmapped styles to reports instead of inventing classes.
