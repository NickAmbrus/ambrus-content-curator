import type { Metadata } from "next";
import Link from "next/link";
import { buildFirstDigest } from "@/app/(app)/actions";
import { Button, Card, LinkButton, Notice, PageShell, PageTitle, SectionTitle } from "@/components/ui";
import { formatMinutes } from "@/core/budget";
import { pageCount } from "@/core/paging";
import { localDateString, nextDue } from "@/core/schedule";
import { getBudget } from "@/lib/digest";
import { describeWhen, feedLabel } from "@/lib/feeds";
import { plural } from "@/lib/format";
import { createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Your digests" };

const MESSAGES: Record<string, string> = {
  welcome: "You're set. Your first digest arrives at the time you chose.",
  nothing_new: "Your channels have not published anything in the last week, so there is nothing to show yet.",
  no_channels: "Add at least one channel in Settings first.",
  slow_down: "Please wait a few minutes and try again.",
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
      .select("id, local_date, slot_time, page_size, item_count, created_at")
      .eq("user_id", user.id)
      .gte("created_at", since)
      .order("created_at", { ascending: false })
      .limit(6),
    supabase.from("schedules").select("local_time, weekdays, enabled").eq("user_id", user.id),
    supabase.from("follows").select("source_id", { count: "exact", head: true }).eq("user_id", user.id),
    getBudget(supabase, profile, now),
  ]);

  const ids = (feeds ?? []).map((f) => f.id);
  const opened = new Map<string, number>();
  if (ids.length) {
    const { data: rows } = await supabase.from("feed_items").select("feed_id").in("feed_id", ids).not("opened_at", "is", null);
    for (const r of rows ?? []) opened.set(r.feed_id, (opened.get(r.feed_id) ?? 0) + 1);
  }
  let hasAnyFeed = ids.length > 0;
  if (!hasAnyFeed) {
    const { count } = await supabase.from("feeds").select("id", { count: "exact", head: true }).eq("user_id", user.id);
    hasAnyFeed = Boolean(count);
  }

  const upcoming = (schedules ?? [])
    .filter((s) => s.enabled)
    .map((s) => nextDue({ localTime: s.local_time, weekdays: s.weekdays }, profile.timezone, now))
    .filter((d): d is Date => d !== null)
    .sort((a, b) => a.getTime() - b.getTime())[0];

  const flash = typeof sp.ok === "string" ? MESSAGES[sp.ok] : typeof sp.err === "string" ? MESSAGES[sp.err] : undefined;
  const [latest, ...older] = feeds ?? [];

  return (
    <PageShell>
      <PageTitle
        sub={
          upcoming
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

      {latest ? (
        <Card>
          <p className="text-sm text-muted">Latest digest</p>
          <p className="mt-1 text-xl font-semibold">{feedLabel(latest, today)}</p>
          <p className="mt-1 text-muted">
            {plural(latest.item_count, "video")} on {plural(pageCount(latest.item_count, latest.page_size), "page")}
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
          <p className="text-lg font-semibold">Nothing here yet, and that is fine</p>
          <p className="mt-1 text-muted">
            {followCount
              ? "Digests appear at the times you chose. Between digests there is nothing to check."
              : "You do not follow any channels yet."}
          </p>
          {!followCount ? (
            <div className="mt-4">
              <LinkButton href="/settings#channels" full>
                Add channels
              </LinkButton>
            </div>
          ) : !hasAnyFeed ? (
            <form action={buildFirstDigest} className="mt-4">
              <Button type="submit" variant="secondary" full>
                Build my first digest now
              </Button>
              <p className="mt-2 text-sm text-muted">
                A one-time offer for your first day. It can take up to a minute while we collect your channels&apos; latest
                videos.
              </p>
            </form>
          ) : null}
        </Card>
      )}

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
                  <span className="font-medium">{feedLabel(f, today)}</span>
                  <span className="text-sm text-muted">
                    {plural(f.item_count, "video")}
                    {opened.get(f.id) ? ` · ${opened.get(f.id)} opened` : ""}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </PageShell>
  );
}
