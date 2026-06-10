# Figma MCP Setup

## Principle

Figma account authentication is user-local and required. This repository should define file contracts and migration rules, not store user credentials or account-specific MCP configuration.

## Contributor Setup

Each contributor must connect Figma MCP in their own Codex environment before attempting to run the migration.

Before extraction, verify the active account and seat:

```txt
Figma MCP whoami
```

The authenticated account should have access to the target Figma file and enough MCP quota for the migration. For large design-system extraction, use a Dev or Full seat on a paid Figma plan rather than a Starter View seat.

## Required Source File Contract

The harness reads one token source from the repository:

```txt
design-system/tokens/figma/variables.raw.json
```

Use `variables.raw.json` for a raw Figma MCP variables/styles dump.

Keep raw files as close to the source result as possible. Do not pre-map values into shadcn CSS variables such as `--primary` or `--background`.

## Recommended MCP Flow

1. Run Figma MCP `whoami`.
2. Confirm the account can access the target Figma file.
3. Read variables/styles from the target design-system node or file.
4. Save the raw result to `design-system/tokens/figma/variables.raw.json`.
5. Run `pnpm ds:normalize-tokens`.
6. Run `pnpm ds:generate-tailwind`.
7. Review `design-system/reports/tokens/unmapped-tokens.json`.

## Unsupported Modes

This harness intentionally does not support:

- URL-only migration without MCP reads
- Screenshot-only token extraction
- Visual inspection as token source
- Token export files that bypass MCP
- Handwritten documentation tables as source truth

## Shared Repository Guidance

- Commit harness scripts, schemas, docs, and deterministic generated outputs that the project wants to review.
- Do not commit Figma credentials, personal access tokens, session data, or local MCP settings.
- Decide per project whether raw MCP design-system dumps are committed. If the design system is private, keep raw dumps out of public repositories and regenerate them locally.
- Component migration should use node-specific Figma URLs so contributors can reproduce the same extraction target.
