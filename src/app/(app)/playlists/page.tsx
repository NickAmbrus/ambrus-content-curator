import type { Metadata } from "next";
import Link from "next/link";
import { createPlaylist } from "@/app/(app)/playlist-actions";
import { Field, Input, Notice, PageShell, PageTitle, SectionTitle } from "@/components/ui";
import { LinkSpinner, SubmitButton } from "@/components/ui/pending";
import { buttonClass } from "@/components/ui/button-class";
import { PLAYLIST_LIMIT, PLAYLIST_NAME_MAX, videosLabel, YOUTUBE_LIST_VIDEOS, YOUTUBE_LISTS, youtubeImportMessage } from "@/core/playlists";
import { myPlaylists } from "@/lib/playlists";
import { createAdminClient, createClient, requireOnboarded } from "@/lib/supabase/server";
import { youtubePlaylistsOn } from "@/lib/youtube-playlists";

export const metadata: Metadata = { title: "Playlists" };

const OK: Record<string, string> = { deleted: "The playlist is deleted." };
const ERR: Record<string, string> = {
  name: "Give the playlist a name.",
  taken: "You already have a playlist with that name.",
  limit: `You can have up to ${PLAYLIST_LIMIT} playlists.`,
  slow_down: "That was a lot of changes in a short time. Please wait a few minutes.",
  save: "That could not be saved. Please try again.",
};

function formatDay(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone }).format(new Date(iso));
  } catch {
    return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));
  }
}

/** The reader's playlists. Videos get in through "Add to playlist" under the player. */
export default async function PlaylistsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { profile } = await requireOnboarded();
  const supabase = await createClient();
  const all = await myPlaylists(supabase, profile.user_id);
  const lists = all.filter((l) => l.kind !== "youtube");
  const copies = all.filter((l) => l.kind === "youtube");
  const canImport = await youtubePlaylistsOn(createAdminClient(), profile.user_id);
  const flash = youtubeImportMessage(sp) ?? (typeof sp.ok === "string" ? OK[sp.ok] : typeof sp.err === "string" ? ERR[sp.err] : undefined);
  const importedOn = copies.map((c) => c.importedAt).filter(Boolean).sort().at(-1);

  return (
    <PageShell>
      <PageTitle sub="Videos you saved inside this app. Your playlists on YouTube stay as they are.">Playlists</PageTitle>
      {flash ? (
        <div className="mb-5" role="status">
          <Notice>{flash}</Notice>
        </div>
      ) : null}

      <ul className="flex flex-col gap-2">
        {lists.map((list) => (
          <li key={list.id}>
            <Link href={`/playlists/${list.id}`} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-2 hover:bg-surface-2">
              <span className="min-w-0 truncate font-medium">{list.name}</span>
              <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted">
                <LinkSpinner className="size-4" />
                {videosLabel(list.count)}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted">To save a video, open it and press &quot;Add to playlist&quot; under the player.</p>

      {canImport || copies.length > 0 ? (
        <>
          <SectionTitle>From YouTube</SectionTitle>
          {copies.length > 0 ? (
            <>
              <ul className="flex flex-col gap-2">
                {copies.map((list) => (
                  <li key={list.id}>
                    <Link href={`/playlists/${list.id}`} className="flex min-h-14 items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-2 hover:bg-surface-2">
                      <span className="min-w-0 truncate font-medium">{list.name}</span>
                      <span className="inline-flex shrink-0 items-center gap-2 text-sm text-muted">
                        <LinkSpinner className="size-4" />
                        {videosLabel(list.count)}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {importedOn ? <p className="mt-3 text-sm text-muted">Copied from YouTube on {formatDay(importedOn, profile.timezone)}. Changes you make on YouTube show here after the next import.</p> : null}
            </>
          ) : null}
          {canImport ? (
            <div className="mt-3 rounded-xl border border-line bg-surface p-4">
              {/* A plain link on purpose: it leaves the app for Google's own page. */}
              <a href="/api/google/start?back=playlists" className={buttonClass("secondary", true)}>
                {copies.length > 0 ? "Import again from YouTube" : "Import my YouTube playlists"}
              </a>
              <p className="mt-2 text-sm text-muted">
                Google asks you to let the app see your YouTube account. The app reads your playlists and liked videos once, copies up to {YOUTUBE_LISTS} playlists with up to{" "}
                {YOUTUBE_LIST_VIDEOS} videos each, and gives the permission back right away. Nothing on YouTube changes. YouTube keeps Watch later closed to apps.
              </p>
            </div>
          ) : null}
        </>
      ) : null}

      <SectionTitle>New playlist</SectionTitle>
      {lists.length < PLAYLIST_LIMIT ? (
        <form action={createPlaylist} className="flex flex-col gap-3">
          <Field label="Name" hint={`Up to ${PLAYLIST_NAME_MAX} letters.`}>
            <Input name="name" required maxLength={PLAYLIST_NAME_MAX} placeholder="For example: Crypto" />
          </Field>
          <div>
            <SubmitButton pendingLabel="Creating">Create playlist</SubmitButton>
          </div>
        </form>
      ) : (
        <p className="text-sm text-muted">You have {PLAYLIST_LIMIT} playlists, which is the most an account holds.</p>
      )}
    </PageShell>
  );
}
