#!/usr/bin/env bash
set -euo pipefail

TARGET_DIR="${1:-.}"
SOURCE_DIR="$(cd "$(dirname "$0")" && pwd)"
TARGET_DIR="$(cd "$TARGET_DIR" && pwd)"

echo "Installing design-system-migration harness"
echo "Target: $TARGET_DIR"

copy_file_if_missing() {
  local source_file="$1"
  local target_file="$2"

  mkdir -p "$(dirname "$target_file")"
  if [ ! -e "$target_file" ]; then
    cp "$source_file" "$target_file"
    echo "Created ${target_file#$TARGET_DIR/}"
  else
    echo "Skipped ${target_file#$TARGET_DIR/} because it already exists"
  fi
}

mkdir -p "$TARGET_DIR/.agents/skills" "$TARGET_DIR/.codex/hooks"
cp -R "$SOURCE_DIR/.agents/skills/design-system-migration" "$TARGET_DIR/.agents/skills/"
copy_file_if_missing "$SOURCE_DIR/.codex/config.toml" "$TARGET_DIR/.codex/config.toml"
copy_file_if_missing "$SOURCE_DIR/.codex/hooks.json" "$TARGET_DIR/.codex/hooks.json"

for hook_file in "$SOURCE_DIR"/.codex/hooks/*; do
  [ -f "$hook_file" ] || continue
  copy_file_if_missing "$hook_file" "$TARGET_DIR/.codex/hooks/$(basename "$hook_file")"
done

if [ ! -f "$TARGET_DIR/AGENTS.md" ]; then
  cp "$SOURCE_DIR/AGENTS.md" "$TARGET_DIR/AGENTS.md"
  echo "Created AGENTS.md"
else
  echo "Skipped AGENTS.md because it already exists"
fi

if [ -f "$TARGET_DIR/package.json" ]; then
  cd "$TARGET_DIR"
  node -e '
const fs = require("fs");
const path = "package.json";
const pkg = JSON.parse(fs.readFileSync(path, "utf8"));
pkg.scripts ||= {};
const scripts = {
  "ds:normalize-tokens": "tsx .agents/skills/design-system-migration/scripts/normalize-figma-tokens.ts",
  "ds:generate-tailwind": "tsx .agents/skills/design-system-migration/scripts/generate-tailwind-theme.ts",
  "ds:extract-component-spec": "tsx .agents/skills/design-system-migration/scripts/extract-figma-component-spec.ts",
  "ds:generate-cva": "tsx .agents/skills/design-system-migration/scripts/generate-cva-config.ts",
  "ds:patch-component": "tsx .agents/skills/design-system-migration/scripts/patch-shadcn-component.ts",
  "ds:check-figma-updates": "tsx .agents/skills/design-system-migration/scripts/check-figma-token-updates.ts",
  "ds:check-component-updates": "tsx .agents/skills/design-system-migration/scripts/check-figma-component-updates.ts",
  "ds:report": "tsx .agents/skills/design-system-migration/scripts/generate-design-system-report.ts",
  "ds:validate": "tsx .agents/skills/design-system-migration/scripts/validate-design-system.ts"
};
for (const [name, command] of Object.entries(scripts)) {
  pkg.scripts[name] ??= command;
}
fs.writeFileSync(path, `${JSON.stringify(pkg, null, 2)}\n`);
'
  echo "Updated package.json scripts"
else
  echo "No package.json found; add ds:* scripts manually"
fi

mkdir -p "$TARGET_DIR/design-system/tokens/figma" "$TARGET_DIR/design-system/components/figma" "$TARGET_DIR/design-system/reports"

echo "Done."
echo ""
echo "Next steps:"
echo "1. Connect Figma MCP in your Codex environment."
echo "2. Save MCP variables/styles to design-system/tokens/figma/variables.raw.json."
echo "3. Run pnpm ds:normalize-tokens && pnpm ds:generate-tailwind && pnpm ds:validate."
