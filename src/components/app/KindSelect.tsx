"use client";

import { useState, useTransition } from "react";
import { setChannelKind } from "@/app/(app)/actions";
import { Spinner } from "@/components/ui/pending";
import { CHANNEL_KINDS, KIND_LABEL, type ChannelKind } from "@/core/tuning";

/**
 * What a followed channel is for: learning, entertainment or both. The goals "Teach me" and
 * "Entertain me" go by it. A choice is saved at once, with a spinner while it is being sent.
 */
export function KindSelect({ sourceId, title, chosen, auto }: { sourceId: string; title: string; chosen: ChannelKind | null; auto: ChannelKind }) {
  const [value, setValue] = useState<string>(chosen ?? "");
  const [state, setState] = useState<"idle" | "saved" | "failed">("idle");
  const [pending, start] = useTransition();
  return (
    <span className="inline-flex items-center gap-2">
      <span className="w-12 text-right text-xs text-muted" role="status">
        {pending ? <Spinner className="ml-auto size-4" /> : state === "saved" ? "Saved" : state === "failed" ? "Not saved" : ""}
      </span>
      <select
        aria-label={`Kind of channel: ${title}`}
        value={value}
        disabled={pending}
        onChange={(e) => {
          const next = e.target.value;
          const before = value;
          setValue(next);
          start(async () => {
            const ok = await setChannelKind(sourceId, next);
            setState(ok ? "saved" : "failed");
            if (!ok) setValue(before);
          });
        }}
        className="min-h-11 max-w-60 rounded-lg border border-line bg-surface px-2 text-sm"
      >
        <option value="">Automatic ({KIND_LABEL[auto]})</option>
        {CHANNEL_KINDS.map((k) => (
          <option key={k} value={k}>
            {KIND_LABEL[k]}
          </option>
        ))}
      </select>
    </span>
  );
}
