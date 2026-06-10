# CVA Config Schema

## Purpose

CVA config JSON is the bridge between Figma component variants and shadcn/ui-compatible implementation.

## Required Fields

- `component`: PascalCase component name.
- `description`: Human-readable migration note.
- `figma.componentName`: Original Figma component name when known.
- `target.shadcn`: Optional shadcn CLI component name to scaffold before patching.
- `target.cvaName`: Optional existing CVA variable name to patch when one file contains multiple `cva(...)` declarations.
- `base`: Array of Tailwind classes used by every variant.
- `variants`: Object of variant group names to option maps.
- `compoundVariants`: Array of CVA compound variant entries.
- `defaultVariants`: Object of default variant values.
- `story.children`: Optional default Storybook children text.
- `story.renderKind`: Optional story render mode. Use `children` for components that accept children and `selfClosing` for input-like components.
- `unmapped`: Array of unmapped Figma style entries.

## Variant Rules

- Variant groups should match public component props where possible.
- Boolean variants use string keys `true` and `false` in JSON.
- Do not invent classes for unknown Figma styles.
- Keep classes as arrays in JSON. The patch script serializes arrays to CVA class strings.

## Component API Rules

- Keep `className`.
- Keep `asChild` when present or when generating a Button-like component.
- Keep disabled and ARIA behavior from the existing component.
- Prefer named exports: `buttonVariants`, `Button`, and `ButtonProps`.
- Do not generate component JSX from a generic Button template.
- Scaffold missing components with shadcn CLI, then patch only the CVA declaration.
- For files with more than one `cva(...)` declaration, set `target.cvaName` instead of letting the patcher guess.
