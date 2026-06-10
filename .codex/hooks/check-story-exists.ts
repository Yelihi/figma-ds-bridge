import { findMissingStories } from "../../.agents/skills/design-system-migration/scripts/design-system-audit.js";

async function main(): Promise<void> {
  const missingStories = await findMissingStories(process.argv.slice(2));
  if (missingStories.length === 0) return;

  console.error("Storybook story check failed:");
  for (const item of missingStories.slice(0, 20)) {
    console.error(`- ${item.componentPath}: expected one of ${item.expected.join(", ")}`);
  }
  if (missingStories.length > 20) {
    console.error(`- ...and ${missingStories.length - 20} more`);
  }
  process.exit(1);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
