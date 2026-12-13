"use client";

import { useLinkStatus } from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, type ButtonVariant } from "./button-class";

/*
  Everything that tells the reader "your click was received, wait a moment".
  Rule for the whole app: no click may leave the screen unchanged.
*/

export function Spinner({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" className={`size-5 shrink-0 animate-spin ${className}`}>
      <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

/** A bar with a label and a percentage. `value` runs from 0 to 100. */
export function ProgressBar({ value, label }: { value: number; label: ReactNode }) {
  const pct = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div role="status" aria-live="polite" className="w-full">
      <div className="mb-1 flex items-baseline justify-between gap-3 text-sm">
        <span>{label}</span>
        <span className="tabular-nums text-muted">{pct}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
        <div className="h-full rounded-full bg-accent transition-[width] duration-300 ease-out" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

/**
 * Progress for work whose length is only roughly known. It moves quickly at
 * first, slows down, and waits just short of the end until the work is done.
 */
export function EstimatedProgress({ label, seconds }: { label: string; seconds: number }) {
  const [pct, setPct] = useState(3);
  useEffect(() => {
    const start = performance.now();
    const id = window.setInterval(() => {
      const t = (performance.now() - start) / 1000;
      setPct(Math.min(96, 3 + 93 * (1 - Math.exp((-2.3 * t) / seconds))));
    }, 150);
    return () => window.clearInterval(id);
  }, [seconds]);
  return <ProgressBar value={pct} label={label} />;
}

/**
 * The button of a form. While the form is being sent it shows a spinner and
 * `pendingLabel`, and for slow work a progress bar underneath.
 */
export function SubmitButton({
  children,
  pendingLabel = "Saving",
  progress,
  variant = "primary",
  full,
  className,
  ...props
}: Omit<ComponentProps<"button">, "type"> & {
  pendingLabel?: string;
  /** For work that takes more than a second or two: what is happening and roughly how long it takes. */
  progress?: { label: string; seconds: number };
  variant?: ButtonVariant;
  full?: boolean;
}) {
  const { pending } = useFormStatus();
  return (
    <>
      <button {...props} type="submit" disabled={pending || props.disabled} aria-busy={pending} className={buttonClass(variant, full, className)}>
        {pending ? (
          <>
            <Spinner />
            {pendingLabel}
          </>
        ) : (
          children
        )}
      </button>
      {pending && progress ? (
        <div className="mt-3">
          <EstimatedProgress label={progress.label} seconds={progress.seconds} />
        </div>
      ) : null}
    </>
  );
}

/** A small text button for list rows (Remove). Shows a spinner while its form is being sent. */
export function RowSubmit({ children, pendingLabel = "Removing" }: { children: ReactNode; pendingLabel?: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      aria-busy={pending}
      className="inline-flex min-h-11 items-center gap-2 rounded-lg px-3 text-sm text-muted hover:bg-surface-2 hover:text-text disabled:opacity-70"
    >
      {pending ? (
        <>
          <Spinner className="size-4" />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </button>
  );
}

/** Put inside a link: shows a spinner while the page behind the link is loading. */
export function LinkSpinner({ className = "" }: { className?: string }) {
  const { pending } = useLinkStatus();
  return pending ? <Spinner className={className} /> : null;
}

/** Put inside a link that wraps a picture: covers it with a spinner while the next page loads. */
export function LinkCover() {
  const { pending } = useLinkStatus();
  if (!pending) return null;
  return (
    <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-white" role="status" aria-label="Loading">
      <Spinner className="size-7" />
    </span>
  );
}

/**
 * A bar along the top edge that runs while the next page loads. It starts on
 * any click on a link inside the app and ends when the address has changed.
 */
export function NavProgress() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const here = `${pathname}?${search}`;
  const [startedAt, setStartedAt] = useState<string | null>(null);

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || a.hasAttribute("download")) return;
      let url: URL;
      try {
        url = new URL(a.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      const current = `${window.location.pathname}?${new URLSearchParams(window.location.search).toString()}`;
      const next = `${url.pathname}?${url.searchParams.toString()}`;
      if (next === current) return; // same page, for example a jump to a section
      setStartedAt(current);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  // Give up after a while so a failed load never leaves the bar running.
  useEffect(() => {
    if (startedAt === null) return;
    const id = window.setTimeout(() => setStartedAt(null), 20_000);
    return () => window.clearTimeout(id);
  }, [startedAt]);

  if (startedAt === null || startedAt !== here) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1 bg-surface-2" role="status" aria-label="Loading the page">
      <div className="nav-progress h-full origin-left bg-accent" />
    </div>
  );
}
