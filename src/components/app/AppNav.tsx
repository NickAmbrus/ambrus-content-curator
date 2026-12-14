"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LinkSpinner } from "@/components/ui/pending";

const TABS = [
  { href: "/home", label: "Curator", match: (p: string) => p.startsWith("/home") || p.startsWith("/f/") || p.startsWith("/onboarding") },
  { href: "/focus", label: "Focus Feed", match: (p: string) => p.startsWith("/focus") },
  { href: "/search", label: "Search", match: (p: string) => p.startsWith("/search") || p.startsWith("/v/") || p.startsWith("/y/") || p.startsWith("/c/") },
];

/** The parts of the app side by side: Curator for YouTube digests, Focus Feed for the rest, and YouTube search. */
export function AppNav() {
  const path = usePathname() ?? "";
  const settings = path.startsWith("/settings");
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex min-h-14 w-full max-w-3xl items-center justify-between gap-2 px-2 pt-[env(safe-area-inset-top)] sm:px-4">
        <nav className="flex items-center gap-1" aria-label="Parts of the app">
          {TABS.map((t) => {
            const active = t.match(path);
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2 font-semibold tracking-tight hover:bg-surface-2 sm:gap-2 sm:px-3 ${
                  active ? "text-text" : "text-muted"
                }`}
              >
                <LinkSpinner className="size-4" />
                <span className={active ? "border-b-2 border-accent pb-0.5" : "pb-0.5"}>{t.label}</span>
              </Link>
            );
          })}
        </nav>
        <Link
          href="/settings"
          aria-current={settings ? "page" : undefined}
          className={`inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm hover:bg-surface-2 hover:text-text sm:gap-2 sm:px-3 ${settings ? "text-text" : "text-muted"}`}
        >
          <LinkSpinner className="size-4" />
          Settings
        </Link>
      </div>
    </header>
  );
}
