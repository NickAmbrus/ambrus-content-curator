"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { saveSettings, type SaveState } from "@/app/(app)/actions";
import { buttonClass } from "@/components/ui/button-class";
import { Spinner } from "@/components/ui/pending";

export const SETTINGS_FORM = "settings";

const initial: SaveState = { ok: false, at: 0 };

/**
 * The one Save button of the Settings screen. It stays at the bottom edge of
 * the screen the whole time, and says whether there is anything unsaved.
 * Fields anywhere on the page belong to it through form="settings".
 */
export function SettingsSaveBar() {
  const [state, action, pending] = useActionState(saveSettings, initial);
  const saves = useRef(0);
  const [changedAfter, setChangedAfter] = useState<number | null>(null);
  useEffect(() => {
    saves.current = state.at;
  }, [state.at]);

  useEffect(() => {
    const onEdit = (e: Event) => {
      const form = (e.target as HTMLInputElement | null)?.form;
      if (form?.id === SETTINGS_FORM) setChangedAfter(saves.current);
    };
    document.addEventListener("input", onEdit);
    document.addEventListener("change", onEdit);
    return () => {
      document.removeEventListener("input", onEdit);
      document.removeEventListener("change", onEdit);
    };
  }, []);

  const dirty = changedAfter !== null && changedAfter === state.at;
  const note = pending
    ? "Saving your settings"
    : state.at > 0 && !state.ok && !dirty
      ? state.error
      : dirty
        ? "You have changes that are not saved yet."
        : state.ok
          ? "✓ Saved"
          : "Saves the choices on this page.";

  return (
    <form
      id={SETTINGS_FORM}
      action={action}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 backdrop-blur"
    >
      <div className="mx-auto flex w-full max-w-xl items-center gap-4 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:px-6">
        <button type="submit" disabled={pending} aria-busy={pending} className={buttonClass("primary", false, "min-w-36 shrink-0")}>
          {pending ? (
            <>
              <Spinner />
              Saving
            </>
          ) : (
            "Save settings"
          )}
        </button>
        <p className={`min-w-0 text-sm ${dirty || (state.at > 0 && !state.ok) ? "font-medium" : "text-muted"}`} role="status" aria-live="polite">
          {note}
        </p>
      </div>
    </form>
  );
}
