import { collectStyleViolations } from "../../.agents/skills/design-system-migration/scripts/design-system-audit.js";

async function main(): Promise<void> {
  const violations = await collectStyleViolations(process.argv.slice(2));
  if (violations.length === 0) return;

  console.error("Design token usage check failed:");
  for (const item of violations.slice(0, 20)) {
    console.error(`- ${item.filePath}:${item.line}: ${item.kind} (${item.value})`);
  }
  if (violations.length > 20) {
    console.error(`- ...and ${violations.length - 20} more`);
  }
  process.exit(1);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
