import { InstallHelp } from "@/components/app/InstallHelp";
import type { Metadata } from "next";
import Link from "next/link";
import { refreshDigest } from "@/app/(app)/actions";
import { FeedControls } from "@/components/app/FeedControls";
import { Card, LinkButton, Notice, PageShell, PageTitle, SectionTitle } from "@/components/ui";
import { LinkSpinner, SubmitButton } from "@/components/ui/pending";
import { formatMinutes } from "@/core/budget";
import { localDateString, nextDue } from "@/core/schedule";
import { getBudget } from "@/lib/digest";
import { FEED_COLUMNS, describeWhen, feedLabel } from "@/lib/feeds";
import { plural } from "@/lib/format";
import { createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your digests" };

const MESSAGES: Record<string, string> = {
  welcome: "You're set.",
  nothing_new: "Nothing new fits your settings right now.",
  no_channels: "Add at least one channel in Settings first.",
  slow_down: "Please wait a few minutes and try again.",
  save: "That could not be saved. Please try again.",
};

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const { user, profile } = await requireOnboarded();
  const supabase = await createClient();
  const now = new Date();
  const today = localDateString(now, profile.timezone);

  const since = new Date(now.getTime() - 3 * 24 * 3600_000).toISOString();
  const [{ data: feeds }, { data: schedules }, { count: followCount }, budget] = await Promise.all([
    supabase
      .from("feeds")
      .select(FEED_COLUMNS)
      .eq("user_id", user.id)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase.from("schedules").select("local_time, weekdays, enabled, next_due_at").eq("user_id", user.id),
    supabase.from("follows").select("source_id", { count: "exact", head: true }).eq("user_id", user.id),
    getBudget(supabase, profile, now),
  ]);

  const ids = (feeds ?? []).map((f) => f.id);
  const opened = new Map<string, number>();
  if (ids.length) {
    const { data: rows } = await supabase.from("feed_items").select("feed_id").in("feed_id", ids).not("opened_at", "is", null);
    for (const r of rows ?? []) opened.set(r.feed_id, (opened.get(r.feed_id) ?? 0) + 1);
  }
  const upcoming = (schedules ?? [])
    .filter((s) => s.enabled)
    .map((s) => nextDue({ localTime: s.local_time, weekdays: s.weekdays }, profile.timezone, now))
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime())[0];

  // A time that has just come up is built by the next delivery run, at most five minutes later.
  const dueNow = (schedules ?? []).some(
    (s) => s.enabled && s.next_due_at != null && new Date(s.next_due_at).getTime() <= now.getTime() && now.getTime() - new Date(s.next_due_at).getTime() < 10 * 60_000,
  );

  const flash = typeof sp.ok === "string" ? MESSAGES[sp.ok] : typeof sp.err === "string" ? MESSAGES[sp.err] : undefined;
  const [latest, ...older] = feeds ?? [];

  return (
    <PageShell>
      <PageTitle
        sub={
          dueNow
            ? "Your digest is being put together. It arrives within five minutes."
            : upcoming
              ? `Next digest ${describeWhen(upcoming, now, profile.timezone)}.`
            : "No digest time is set. Add one in Settings."
        }
      >
        Your digests
      </PageTitle>

      {flash ? (
        <div className="mb-5">
          <Notice>{flash}</Notice>
        </div>
      ) : null}

      {budget.limited ? (
        <p className="mb-5 text-sm text-muted">
          {budget.exhausted
            ? `Today's ${formatMinutes(budget.limitSeconds ?? 0)} are used up.`
            : `${formatMinutes(budget.remainingSeconds ?? 0)} left of today's ${formatMinutes(budget.limitSeconds ?? 0)}.`}
        </p>
      ) : null}

      {followCount ? (
        <Card className="mb-3">
          <FeedControls profile={profile} hasChannels />
        </Card>
      ) : null}

      {latest ? (
        <Card>
          <p className="text-sm text-muted">Latest digest</p>
          <p className="mt-1 text-xl font-semibold">{feedLabel(latest, today)}</p>
          <p className="mt-1 text-muted">
            {plural(latest.item_count + latest.extra_count, "video")} on {plural(latest.page_count, "page")}
            {opened.get(latest.id) ? ` · ${opened.get(latest.id)} opened` : ""}
          </p>
          <div className="mt-4">
            <LinkButton href={`/f/${latest.id}`} full>
              Open digest
            </LinkButton>
          </div>
        </Card>
      ) : (
        <Card>
          <p className="text-lg font-semibold">Nothing here yet</p>
          <p className="mt-1 text-muted">
            {followCount ? "Digests appear at the times you chose." : "You do not follow any channels yet."}
          </p>
          {!followCount ? (
            <div className="mt-4">
              <LinkButton href="/settings#channels" full>
                Add channels
              </LinkButton>
            </div>
          ) : null}
        </Card>
      )}

      {followCount ? (
        <form action={refreshDigest} className="mt-3">
          <SubmitButton variant="secondary" full pendingLabel="Building" progress={{ label: "Building your digest", seconds: 8 }}>
            {latest && latest.local_date === today ? "Refresh today's digest" : "Build a digest now"}
          </SubmitButton>
          <p className="mt-2 text-sm text-muted">Uses your channels and settings as they are now.</p>
        </form>
      ) : null}

      {older.length > 0 ? (
        <>
          <SectionTitle>Earlier, last 3 days</SectionTitle>
          <ul className="flex flex-col gap-2">
            {older.map((f) => (
              <li key={f.id}>
                <Link
                  href={`/f/${f.id}`}
                  className="flex min-h-12 items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-2 hover:bg-surface-2"
                >
                  <span className="flex items-center gap-2 font-medium">
                    <LinkSpinner className="size-4" />
                    {feedLabel(f, today)}
                  </span>
                  <span className="text-sm text-muted">
                    {plural(f.item_count + f.extra_count, "video")}
                    {opened.get(f.id) ? ` · ${opened.get(f.id)} opened` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      <InstallHelp card />
    </PageShell>
  );
}
