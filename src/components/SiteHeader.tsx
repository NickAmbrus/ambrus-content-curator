import Link from "next/link";
import type { ReactNode } from "react";
import { LinkSpinner } from "@/components/ui/pending";
import { DONATE_URL } from "@/lib/env";

/** Quiet top bar: the name on the left, at most one or two plain links on the right. */
export function SiteHeader({ homeHref = "/", children }: { homeHref?: string; children?: ReactNode }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex min-h-14 w-full max-w-3xl items-center justify-between gap-4 px-4 pt-[env(safe-area-inset-top)] sm:px-6">
        <Link href={homeHref} className="py-3 font-semibold tracking-tight">
          Curator
        </Link>
        <nav className="flex items-center gap-1 text-sm">{children}</nav>
      </div>
    </header>
  );
}

export function HeaderLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-muted hover:bg-surface-2 hover:text-text">
      <LinkSpinner className="size-4" />
      {children}
    </Link>
  );
}

export function SiteFooter() {
  return (
    <footer className="mx-auto w-full max-w-3xl px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-8 text-sm text-muted sm:px-6">
      <div className="flex flex-wrap gap-x-5 gap-y-2 border-t border-line pt-5">
        <Link href="/privacy" className="hover:text-text">Privacy</Link>
        <Link href="/terms" className="hover:text-text">Terms</Link>
        <Link href="/demo" className="hover:text-text">Demo</Link>
        <a href="https://github.com/NickAmbrus/ambrus-content-curator" rel="noopener" className="hover:text-text">Source code</a>
        {DONATE_URL ? <a href={DONATE_URL} rel="noopener" className="hover:text-text">Support this project</a> : null}
      </div>
    </footer>
  );
}
