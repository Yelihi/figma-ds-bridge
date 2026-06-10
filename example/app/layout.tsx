import type { Metadata } from "next";

import "./globals.css";

export const metadata: Metadata = {
  title: "Design System Migration Example",
  description: "Next.js harness app for Tailwind, shadcn/ui, and Storybook migration tests.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
