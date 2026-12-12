import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

/*
  Shared building blocks. Every screen uses these so the app looks like one
  product. Rules: tap targets are at least 48px tall, one accent colour,
  no badges or counters that pull attention.
*/

function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

const buttonBase =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 text-base font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none";

const buttonVariants = {
  primary: "bg-accent text-accent-text hover:opacity-90",
  secondary: "border border-line bg-surface text-text hover:bg-surface-2",
  quiet: "text-muted hover:text-text hover:bg-surface-2",
} as const;

type Variant = keyof typeof buttonVariants;

export function Button({
  variant = "primary",
  full,
  className,
  ...props
}: ComponentProps<"button"> & { variant?: Variant; full?: boolean }) {
  return (
    <button
      {...props}
      className={cx(buttonBase, buttonVariants[variant], full && "w-full", className)}
    />
  );
}

export function LinkButton({
  variant = "primary",
  full,
  className,
  href,
  children,
  ...props
}: Omit<ComponentProps<"a">, "href"> & { href: string; variant?: Variant; full?: boolean }) {
  const cls = cx(buttonBase, buttonVariants[variant], full && "w-full", className);
  const external = /^https?:\/\//.test(href);
  if (external) {
    return (
      <a {...props} href={href} className={cls} rel="noopener" target="_blank">
        {children}
      </a>
    );
  }
  return (
    <Link {...props} href={href} className={cls}>
      {children}
    </Link>
  );
}

export function Card({ className, ...props }: ComponentProps<"div">) {
  return (
    <div {...props} className={cx("rounded-2xl border border-line bg-surface p-4 sm:p-5", className)} />
  );
}

/** Centered single column. Phone first: full width with padding, capped on desktop. */
export function PageShell({
  children,
  width = "md",
  className,
}: {
  children: ReactNode;
  width?: "sm" | "md" | "lg";
  className?: string;
}) {
  const max = width === "sm" ? "max-w-md" : width === "lg" ? "max-w-3xl" : "max-w-xl";
  return (
    <main
      className={cx(
        "mx-auto w-full flex-1 px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-6 sm:px-6",
        max,
        className,
      )}
    >
      {children}
    </main>
  );
}

export function PageTitle({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <header className="mb-6">
      <h1 className="text-2xl font-semibold tracking-tight">{children}</h1>
      {sub ? <p className="mt-1 text-muted">{sub}</p> : null}
    </header>
  );
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="mb-3 mt-8 text-sm font-medium uppercase tracking-wide text-muted">{children}</h2>;
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint ? <span className="mt-1.5 block text-sm text-muted">{hint}</span> : null}
      {error ? (
        <span role="alert" className="mt-1.5 block text-sm font-medium">
          {error}
        </span>
      ) : null}
    </label>
  );
}

export const inputClass =
  "block min-h-12 w-full rounded-xl border border-line bg-surface px-4 text-base text-text placeholder:text-muted";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input {...props} className={cx(inputClass, className)} />;
}

export function Select({ className, ...props }: ComponentProps<"select">) {
  return <select {...props} className={cx(inputClass, "appearance-auto", className)} />;
}

/** A labelled on/off row. Uses a native checkbox so it works without JavaScript. */
export function ToggleRow({
  label,
  hint,
  ...props
}: Omit<ComponentProps<"input">, "type"> & { label: string; hint?: ReactNode }) {
  return (
    <label className="flex min-h-12 cursor-pointer items-start gap-3 py-2">
      <input type="checkbox" {...props} className="mt-1 size-5 shrink-0 accent-[var(--accent)]" />
      <span>
        <span className="block font-medium">{label}</span>
        {hint ? <span className="block text-sm text-muted">{hint}</span> : null}
      </span>
    </label>
  );
}

export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "quiet" }) {
  return (
    <div
      className={cx(
        "rounded-xl border border-line px-4 py-3 text-sm",
        tone === "info" ? "bg-surface-2 text-text" : "bg-transparent text-muted",
      )}
    >
      {children}
    </div>
  );
}

/** Small text label that says where an item comes from. Never coloured as an alert. */
export function SourceMark({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center rounded-md border border-line px-1.5 py-0.5 text-xs text-muted">
      {children}
    </span>
  );
}
