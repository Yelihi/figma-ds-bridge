# Token Normalization Rules

## Supported Figma MCP Dump Shapes

The normalizer accepts common Figma MCP variables/styles dump shapes:

- `{ "variables": { "color/brand/500": "#3366ff" } }`
- `{ "variables": [{ "name": "color/brand/500", "value": "#3366ff", "type": "color" }] }`
- `{ "color": { "brand": { "500": { "$value": "#..." } } } }`
- `{ "color": { "brand": { "500": { "value": "#..." } } } }`
- `{ "brand": { "500": "#..." } }`
- token arrays with `name`, `value`, and optional `type`

## Normalized Token Shape

Each token becomes:

```json
{
  "name": "color.brand.500",
  "path": ["color", "brand", "500"],
  "category": "colors",
  "tailwindPath": ["colors", "brand", "500"],
  "value": "#1a73e8",
  "type": "color",
  "source": "color.brand.500"
}
```

## Tailwind Category Mapping

Classify by CSS property and final Tailwind theme destination. The Tailwind theme is the source of truth for code-side token categories.

- `color`, `colors`, hex, rgb, hsl -> `theme.extend.colors`
- `spacing`, `space`, `dimension`, numeric px/rem -> `theme.extend.spacing`
- `radius`, `borderRadius`, `radii` -> `theme.extend.borderRadius`
- `font`, `fontFamily`, `typography.fontFamily` -> `theme.extend.fontFamily`
- `fontSize`, `typography.fontSize` -> `theme.extend.fontSize`
- `lineHeight`, `typography.lineHeight` -> `theme.extend.lineHeight`
- `boxShadow`, `shadow`, `elevation` -> `theme.extend.boxShadow`
- `opacity`, `alpha` -> `theme.extend.opacity`
- `zIndex`, `z-index` -> `theme.extend.zIndex`

## Unmapped Values

Do not invent a category or value. Write unmapped tokens to:

`design-system/reports/tokens/unmapped-tokens.json`

Include the token path, raw value, and reason.

## MCP Requirement

Figma MCP variables/styles are required. Documentation tables, screenshots, URL-only inspection, and token export files are not accepted as source truth by this harness.

## Naming

- Use lowercase path segments.
- Convert spaces, slashes, underscores, and camelCase boundaries to kebab-case.
- Preserve numeric scale names such as `50`, `100`, `500`, `2xl`, and `0.5`.
- Remove `$` prefixes from token metadata fields.
