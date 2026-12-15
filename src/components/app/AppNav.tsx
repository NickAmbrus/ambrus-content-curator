"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { type FormEvent, Suspense, useEffect, useRef, useState, useTransition } from "react";
import { LinkSpinner, Spinner } from "@/components/ui/pending";
import { isSearchShortcut } from "@/core/shortcuts";

const TABS = [
  { href: "/home", label: "Curator", match: (p: string) => p.startsWith("/home") || p.startsWith("/f/") || p.startsWith("/onboarding") },
  { href: "/playlists", label: "Playlists", match: (p: string) => p.startsWith("/playlists") },
  { href: "/focus", label: "Focus Feed", match: (p: string) => p.startsWith("/focus") },
];

/** True while the reader types in a field, so single keys stay letters. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el || typeof el.tagName !== "string") return false;
  return el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable;
}

/**
 * The search bar of the top bar. It is on every page and searches YouTube.
 * "/" puts the cursor in it, Escape leaves it.
 */
function SearchBar({ current, creator, focusNow }: { current: string; creator: boolean; focusNow: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [value, setValue] = useState(current);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    if (focusNow) input.current?.focus();
  }, [focusNow]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!isSearchShortcut(e, isTyping(e.target))) return;
      e.preventDefault();
      input.current?.focus();
      input.current?.select();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const q = value.replace(/\s+/g, " ").trim().slice(0, 80);
    if (!q) {
      input.current?.focus();
      return;
    }
    input.current?.blur();
    startTransition(() => router.push(`/search?q=${encodeURIComponent(q)}`));
  };

  return (
    <form action="/search" onSubmit={submit} role="search" className="order-last flex w-full min-w-0 items-center pb-2 sm:order-none sm:w-auto sm:flex-1 sm:pb-0">
      <input
        ref={input}
        type="search"
        name="q"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") e.currentTarget.blur();
        }}
        maxLength={80}
        placeholder={creator ? "Creator's name" : "Search YouTube"}
        aria-label="Search YouTube"
        aria-keyshortcuts="/"
        enterKeyHint="search"
        autoComplete="off"
        className="min-h-11 w-full min-w-0 flex-1 rounded-l-full border border-r-0 border-line bg-surface px-4 text-base outline-none placeholder:text-muted focus:border-accent"
      />
      <button
        type="submit"
        aria-label={pending ? "Searching" : "Search"}
        className="inline-flex min-h-11 w-14 shrink-0 items-center justify-center rounded-r-full border border-line bg-surface-2 hover:bg-surface"
      >
        {pending ? (
          <Spinner className="size-4" />
        ) : (
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        )}
      </button>
    </form>
  );
}

/** Reads the words of the search on screen from the address. */
function SearchBarFromAddress({ path }: { path: string }) {
  const sp = useSearchParams();
  const onSearch = path.startsWith("/search");
  const current = (sp.get("q") ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  const shown = onSearch || path.startsWith("/y/") || path.startsWith("/v/") || path.startsWith("/c/") ? current : "";
  // The key makes the bar show the words of the search on screen after every new search.
  return <SearchBar key={shown} current={shown} creator={onSearch && sp.get("creator") === "1"} focusNow={onSearch && !current} />;
}

/**
 * The top bar: the parts of the app, the search bar and Settings. The search bar is on every page.
 * On a phone it has its own row under the tabs. Focus Feed shows only for people who switched it on in Settings.
 */
export function AppNav({ focus = false }: { focus?: boolean }) {
  const path = usePathname() ?? "";
  const settings = path.startsWith("/settings");
  return (
    <header className="border-b border-line bg-bg sm:sticky sm:top-0 sm:z-30">
      <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-x-2 px-2 pt-[env(safe-area-inset-top)] sm:min-h-14 sm:flex-nowrap sm:px-4">
        <nav className="flex min-h-14 min-w-0 items-center gap-1 overflow-x-auto" aria-label="Parts of the app">
          {TABS.filter((t) => focus || t.href !== "/focus").map((t) => {
            const active = t.match(path);
            return (
              <Link
                key={t.href}
                href={t.href}
                aria-current={active ? "page" : undefined}
                className={`inline-flex min-h-11 items-center gap-1 whitespace-nowrap rounded-lg px-2 font-semibold tracking-tight hover:bg-surface-2 sm:gap-2 sm:px-3 ${
                  active ? "text-text" : "text-muted"
                }`}
              >
                <LinkSpinner className="size-4" />
                <span className={active ? "border-b-2 border-accent pb-0.5" : "pb-0.5"}>{t.label}</span>
              </Link>
            );
          })}
        </nav>
        <Suspense fallback={<SearchBar current="" creator={false} focusNow={false} />}>
          <SearchBarFromAddress path={path} />
        </Suspense>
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
