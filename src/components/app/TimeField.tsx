"use client";

import { useRef } from "react";
import { Input } from "@/components/ui";

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The digest time. Next to it, one button that fills in the time five minutes
 * from now, for someone who wants the first digest straight away.
 */
export function TimeField({ defaultValue }: { defaultValue: string }) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <span className="flex flex-wrap items-center gap-2">
      <Input ref={input} type="time" name="time" required defaultValue={defaultValue} className="time-field" />
      <button
        type="button"
        onClick={() => {
          const t = new Date(Date.now() + 5 * 60_000);
          if (!input.current) return;
          input.current.value = `${pad(t.getHours())}:${pad(t.getMinutes())}`;
          input.current.dispatchEvent(new Event("input", { bubbles: true }));
        }}
        className="inline-flex min-h-12 items-center rounded-xl border border-line bg-surface px-3 text-sm font-medium hover:bg-surface-2"
      >
        5 minutes from now
      </button>
    </span>
  );
}
