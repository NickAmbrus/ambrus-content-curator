import type { Metadata } from "next";
import { addSubreddits, removeSubreddit } from "@/app/(app)/actions";
import { subredditLinks } from "@/adapters/reddit-links";
import { Card, Field, Input, LinkButton, Notice, PageShell, PageTitle, SectionTitle } from "@/components/ui";
import { RowSubmit, SubmitButton } from "@/components/ui/pending";
import { requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Focus Feed" };

const OK: Record<string, string> = { added: "Added.", removed: "Removed." };
const ERR: Record<string, string> = {
  subreddit: "That does not look like a subreddit. Type it like r/science.",
  save: "That could not be saved. Please try again.",
};

/**
 * Focus Feed: what is not YouTube. For now it lists the subreddits the reader
 * picked, each as one link to today's top posts. Reddit closed its API to new
 * apps, so the posts open on Reddit and the app never contacts Reddit.
 */
export default async function FocusPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const { profile } = await requireOnboarded();
  if (!profile.focus_enabled) {
    return (
      <PageShell>
        <PageTitle sub="Links to today's top posts of the subreddits you pick.">Focus Feed</PageTitle>
        <Card>
          <p className="font-semibold">Focus Feed is switched off</p>
          <p className="mt-1 text-muted">Switch it on in Settings, under Advanced options. Your subreddits are kept.</p>
          <div className="mt-4">
            <LinkButton href="/settings#advanced" variant="secondary">
              Open Advanced options
            </LinkButton>
          </div>
        </Card>
      </PageShell>
    );
  }
  const links = subredditLinks(profile.subreddits);
  const flash = typeof sp.ok === "string" ? OK[sp.ok] : typeof sp.err === "string" ? ERR[sp.err] : undefined;

  return (
    <PageShell>
      <PageTitle sub="Today's top posts of the subreddits you pick. One link each.">Focus Feed</PageTitle>
      {flash ? (
        <div className="mb-5" role="status">
          <Notice>{flash}</Notice>
        </div>
      ) : null}

      {links.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {links.map((l) => (
            <li key={l.href} className="flex items-stretch gap-2">
              <a
                href={l.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-2 hover:bg-surface-2"
              >
                <span className="truncate font-medium">{l.label}</span>
                <span className="shrink-0 text-sm text-muted">Top of today ↗</span>
              </a>
              <form action={removeSubreddit} className="flex items-center">
                <input type="hidden" name="name" value={l.label.slice(2)} />
                <RowSubmit>Remove</RowSubmit>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="rounded-xl border border-line bg-surface px-4 py-4 text-muted">No subreddits yet.</p>
      )}
      <p className="mt-3 text-sm text-muted">The posts open on Reddit, in a new tab.</p>

      <SectionTitle>Add subreddits</SectionTitle>
      {profile.subreddits.length < 10 ? (
        <form action={addSubreddits} className="flex flex-col gap-3">
          <Field label="Subreddit" hint="For example r/science. Several at once work too, separated by spaces.">
            <Input name="subreddits" required placeholder="r/science" autoCapitalize="none" autoCorrect="off" />
          </Field>
          <SubmitButton variant="secondary" pendingLabel="Adding">
            Add
          </SubmitButton>
        </form>
      ) : (
        <p className="text-sm text-muted">Ten subreddits is the most this app lists.</p>
      )}
    </PageShell>
  );
}
