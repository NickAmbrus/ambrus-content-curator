"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { createPlaylistWithVideo, setInPlaylist } from "@/app/(app)/playlist-actions";
import { inputClass } from "@/components/ui";
import { LinkSpinner, Spinner } from "@/components/ui/pending";
import { PLAYLIST_NAME_MAX, type PlaylistVideo } from "@/core/playlists";

export interface PlaylistChoice {
  id: string;
  name: string;
  has: boolean;
}

/**
 * The "Add to playlist" panel under the player. One press puts the video into a
 * playlist or takes it out. A new playlist can be made right here.
 */
export function AddToPlaylist({ video, lists }: { video: PlaylistVideo; lists: PlaylistChoice[] }) {
  const [items, setItems] = useState(lists);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [, start] = useTransition();
  const saved = items.filter((l) => l.has);

  function toggle(list: PlaylistChoice) {
    if (busy) return;
    setBusy(list.id);
    setError(null);
    start(async () => {
      const result = await setInPlaylist(list.id, video, !list.has);
      if (result.ok) setItems((now) => now.map((l) => (l.id === list.id ? { ...l, has: !list.has } : l)));
      else setError(result.error);
      setBusy(null);
    });
  }

  function create(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !name.trim()) return;
    setBusy("new");
    setError(null);
    start(async () => {
      const result = await createPlaylistWithVideo(name, video);
      if (result.ok && result.id) {
        const made = { id: result.id, name: result.name ?? name.trim(), has: true };
        setItems((now) => [...now, made]);
        setName("");
      } else if (!result.ok) setError(result.error);
      setBusy(null);
    });
  }

  return (
    <details className="mt-3 rounded-xl border border-line bg-surface">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-4 text-sm font-medium">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h12M4 11h12M4 16h7M18 13v6M15 16h6" />
        </svg>
        Add to playlist
        {saved.length > 0 ? <span className="font-normal text-muted">Saved in: {saved.map((l) => l.name).join(", ")}</span> : null}
      </summary>
      <div className="border-t border-line px-4 py-3">
        <ul className="flex flex-col gap-2">
          {items.map((list) => (
            <li key={list.id}>
              <button
                type="button"
                onClick={() => toggle(list)}
                disabled={busy !== null}
                aria-pressed={list.has}
                aria-busy={busy === list.id}
                className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border px-3 text-left text-sm disabled:pointer-events-none ${
                  list.has ? "border-accent bg-accent text-white" : "border-line bg-surface hover:bg-surface-2"
                } ${busy !== null && busy !== list.id ? "opacity-50" : ""}`}
              >
                <span className="min-w-0 truncate font-medium">{list.name}</span>
                <span className="inline-flex shrink-0 items-center gap-2">
                  {busy === list.id ? <Spinner className="size-4" /> : null}
                  {busy === list.id ? (list.has ? "Removing" : "Adding") : list.has ? "✓ Added. Press to remove" : "Add"}
                </span>
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={create} className="mt-3 flex gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={PLAYLIST_NAME_MAX}
            placeholder="New playlist name"
            aria-label="New playlist name"
            className={`${inputClass} min-w-0 flex-1`}
          />
          <button
            type="submit"
            disabled={busy !== null || !name.trim()}
            aria-busy={busy === "new"}
            className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2 disabled:opacity-60"
          >
            {busy === "new" ? <Spinner className="size-4" /> : null}
            {busy === "new" ? "Creating" : "Create and add"}
          </button>
        </form>
        {error ? (
          <p className="mt-3 text-sm" role="alert">
            {error}
          </p>
        ) : null}
        <p className="mt-3 text-sm text-muted">
          Playlists are kept inside this app.{" "}
          <Link href="/playlists" className="inline-flex items-center gap-1 underline">
            <LinkSpinner className="size-3" />
            Open your playlists
          </Link>
        </p>
      </div>
    </details>
  );
}
