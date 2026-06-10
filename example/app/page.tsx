import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";

export default function Home() {
  return (
    <main className="min-h-screen bg-wanted-neutral-50 px-wanted-6 py-wanted-10 text-wanted-neutral-900">
      <section className="mx-auto flex max-w-3xl flex-col gap-wanted-8 rounded-wanted-lg bg-wanted-neutral-0 p-wanted-8 shadow-wanted-card">
        <div className="flex flex-col gap-wanted-3">
          <p className="text-wanted-body-sm font-semibold leading-wanted-body-sm text-wanted-blue-600">
            Wanted Design System MCP Theme
          </p>
          <h1 className="text-wanted-title-lg font-semibold leading-wanted-title-lg tracking-normal">
            Tailwind theme first, components second
          </h1>
          <p className="max-w-2xl text-wanted-body-md leading-wanted-body-md text-wanted-neutral-600">
            This example demonstrates the Tailwind v4 theme generated from an MCP-shaped variables dump.
          </p>
        </div>

        <div className="flex flex-wrap gap-wanted-3">
          <Button>
            Primary action
            <ArrowRight aria-hidden="true" />
          </Button>
          <Button variant="outline">Secondary action</Button>
          <Button variant="ghost">Ghost action</Button>
        </div>
      </section>
    </main>
  );
}
