"use client";

import { useActionState } from "react";
import { addChannels, type AddChannelsState } from "@/app/(app)/actions";
import { Button, Field, inputClass } from "@/components/ui";

const initial: AddChannelsState = { results: [], nonce: 0 };

export function AddChannelsForm() {
  const [state, action, pending] = useActionState(addChannels, initial);
  return (
    <form action={action} className="flex flex-col gap-3">
      <Field
        label="Channel links or @names"
        hint="One per line. Open a channel on YouTube and copy its link, or paste the link of any of its videos."
      >
        <textarea
          key={state.nonce}
          name="channels"
          rows={3}
          required
          placeholder={"https://www.youtube.com/@veritasium\n@kurzgesagt"}
          className={`${inputClass} py-3 font-mono text-sm`}
        />
      </Field>
      <Button type="submit" disabled={pending} variant="secondary">
        {pending ? "Looking them up" : "Add channels"}
      </Button>
      {state.results.length > 0 ? (
        <ul className="flex flex-col gap-1 text-sm" role="status">
          {state.results.map((r, i) => (
            <li key={i} className={r.ok ? "" : "font-medium"}>
              {r.ok ? "✓ " : "• "}
              {r.message}
              {!r.ok && r.input ? <span className="block truncate text-muted">{r.input}</span> : null}
            </li>
          ))}
        </ul>
      ) : null}
    </form>
  );
}
