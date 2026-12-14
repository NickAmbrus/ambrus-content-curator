import type { Metadata } from "next";
import Link from "next/link";
import { createPlaylist } from "@/app/(app)/playlist-actions";
import { Field, Input, Notice, PageShell, PageTitle, SectionTitle } from "@/components/ui";
import { LinkSpinner, SubmitButton } from "@/components/ui/pending";
import { PLAYLIST_LIMIT, PLAYLIST_NAME_MAX, videosLabel } from "@/core/playlists";
import { myPlaylists } from "@/lib/playlists";
import { createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Playlists" };

const OK: Record<string, string> = { deleted: "The playlist is deleted." };
const ERR: Record<string, string> = {
  name: "Give the playlist a name.",
  taken: "You already have a playlist with that name.",
  limit: `You can have up to ${PLAYLIST_LIMIT} playlists.`,
  slow_down: "That was a lot of changes in a short time. Please wait a few minutes.",
  save: "That could not be saved. Please try again.",
};

/** The reader's playlists. Videos get in through "Add to playlist" under the player. */
export default async function PlaylistsPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const sp = await searchParams;
  const { profile } = await requireOnboarded();
  const supabase = await createClient();
  const lists = await myPlaylists(supabase, profile.user_id);
  const flash = typeof sp.ok === "string" ? OK[sp.ok] : typeof sp.err === "string" ? ERR[sp.err] : undefined;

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
