"use client";

import Link from "next/link";
import { useFormStatus } from "react-dom";
import { quickSet } from "@/app/(app)/actions";
import { EstimatedProgress, LinkSpinner, Spinner } from "@/components/ui/pending";

export interface QuickOption {
  value: string;
  label: string;
  /** The whole rule, read out and shown as a tooltip. */
  title?: string;
  /** Where a choice that is not set up yet leads. It is drawn grey. */
  setupHref?: string;
  /** A choice that opens another part of the app and leaves the setting as it is. */
  href?: string;
}

function Chips({ name, options, current }: { name: string; options: QuickOption[]; current: string }) {
  const { pending, data } = useFormStatus();
  const chosen = pending ? String(data?.get(name) ?? "") : null;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        {options.map((o) =>
          o.href ? (
            <Link
              key={o.value}
              href={o.href}
              title={o.title}
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2"
            >
              <LinkSpinner className="size-4" />
              {o.label}
            </Link>
          ) : o.setupHref ? (
            <Link
              key={o.value}
              href={o.setupHref}
              title="Not set up yet. Press to write it."
              className="inline-flex min-h-11 items-center rounded-full border border-dashed border-line px-4 text-sm text-muted hover:bg-surface-2"
            >
              {o.label}
            </Link>
          ) : (
            <button
              key={o.value}
              type="submit"
              name={name}
              value={o.value}
              title={o.title}
              disabled={pending}
              aria-pressed={current === o.value}
              className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-medium disabled:pointer-events-none ${
                current === o.value ? "border-accent bg-accent text-white" : "border-line bg-surface hover:bg-surface-2"
              } ${pending && chosen !== o.value ? "opacity-50" : ""}`}
            >
              {chosen === o.value ? <Spinner className="size-4" /> : null}
              {o.label}
            </button>
          ),
        )}
      </div>
      {pending ? (
        <div className="mt-3">
          <EstimatedProgress label="Building your digest" seconds={8} />
        </div>
      ) : null}
    </>
  );
}

/** A row of one-press choices. Pressing one saves it and builds today's digest again. */
export function QuickChoice(props: { name: string; options: QuickOption[]; current: string }) {
  return (
    <form action={quickSet}>
      <Chips {...props} />
    </form>
  );
}
