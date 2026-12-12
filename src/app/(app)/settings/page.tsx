import type { Metadata } from "next";
import { deleteAccount, saveDiscovery, savePreferences, saveReddit } from "@/app/(app)/actions";
import { signOut } from "@/app/login/actions";
import { InstallHelp } from "@/components/app/InstallHelp";
import { PushControls } from "@/components/app/PushControls";
import { ChannelsSection, ReadingForm, ScheduleSection } from "@/components/app/sections";
import { Button, Card, Field, Input, Notice, PageShell, PageTitle, Select, ToggleRow, inputClass } from "@/components/ui";
import { createAdminClient, createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

const OK: Record<string, string> = {
  saved: "Saved.",
  removed: "Removed.",
  time_added: "Digest time added.",
};
const ERR: Record<string, string> = {
  time: "Please choose a time.",
  days: "Choose at least one day.",
  duplicate: "You already have a digest at that time.",
  max_times: "You can have up to 3 digest times.",
  timezone: "That timezone was not recognised.",
  page_size: "Videos per page must be between 3 and 12.",
  max_items: "A digest can hold between 3 and 60 videos.",
  daily_minutes: "The daily limit must be between 5 and 600 minutes, or empty.",
  region: "The country code needs two letters, for example US or HU.",
  save: "That could not be saved. Please try again.",
  delete: "The account could not be deleted. Please try again.",
};

function Section({ id, title, intro, children }: { id: string; title: string; intro?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 border-t border-line py-8 first:border-t-0 first:pt-0">
      <h2 className="text-lg font-semibold">{title}</h2>
      {intro ? <p className="mb-4 mt-1 text-sm text-muted">{intro}</p> : <div className="mb-4" />}
      {children}
    </section>
  );
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const { user, profile } = await requireOnboarded();
  const supabase = await createClient();

  const [{ data: follows }, { data: schedules }, { data: topics }, { data: myTopics }, { data: trendingConfig }] = await Promise.all([
    supabase.from("follows").select("created_at, sources(id, title, handle)").eq("user_id", user.id).order("created_at"),
    supabase.from("schedules").select("id, local_time, weekdays").eq("user_id", user.id).order("local_time"),
    supabase.from("topics").select("id, label").order("sort"),
    supabase.from("user_topics").select("topic_id").eq("user_id", user.id),
    createAdminClient().from("app_config").select("value").eq("key", "trending_enabled").maybeSingle(),
  ]);
  const channels = (follows ?? []).flatMap((f) => (f.sources ? [f.sources] : []));
  const chosen = new Set((myTopics ?? []).map((t) => t.topic_id));
  // Forms remount when the saved values change, so a form always shows what is stored.
  const stamp = JSON.stringify([profile, [...chosen].sort()]);
  const trendingAvailable = trendingConfig?.value === true;
  const flash = typeof sp.ok === "string" ? OK[sp.ok] : typeof sp.err === "string" ? ERR[sp.err] : undefined;

  return (
    <PageShell>
      <PageTitle sub={user.email}>Settings</PageTitle>
      {flash ? (
        <div className="mb-6" role="status">
          <Notice>{flash}</Notice>
        </div>
      ) : null}

      <Section id="channels" title="Channels" intro="Your digests contain videos from these channels.">
        <ChannelsSection channels={channels} back="/settings#channels" />
      </Section>

      <Section id="times" title="Digest times" intro="Up to three times a day. New videos wait until the next one.">
        <ScheduleSection schedules={schedules ?? []} back="/settings#times" />
      </Section>

      <Section id="reading" title="Reading limits">
        <ReadingForm key={stamp} profile={profile} back="/settings#reading" />
      </Section>

      <Section
        id="discovery"
        title="Suggestions"
        intro="Off by default. When on, a small share of each digest comes from outside the channels you follow, and each of those cards says why it is there."
      >
        <form key={stamp} action={saveDiscovery} className="flex flex-col gap-4">
          <input type="hidden" name="back" value="/settings#discovery" />
          <Field label="How many suggestions">
            <Select name="discovery" defaultValue={profile.discovery}>
              <option value="off">None</option>
              <option value="low">A few (up to 15% of a digest)</option>
              <option value="medium">Some (up to 30% of a digest)</option>
            </Select>
          </Field>
          <details className="rounded-xl border border-line p-4">
            <summary className="cursor-pointer font-medium">Topics ({chosen.size} chosen, up to 6)</summary>
            <p className="mt-2 text-sm text-muted">
              Suggestions come from channels that the ones you follow feature, and from these topics. Topics are refreshed
              about once a day.
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              {(topics ?? []).map((t) => (
                <label key={t.id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3">
                  <input type="checkbox" name="topics" value={t.id} defaultChecked={chosen.has(t.id)} className="size-4 accent-[var(--accent)]" />
                  <span className="text-sm">{t.label}</span>
                </label>
              ))}
            </div>
          </details>
          {trendingAvailable ? (
            <>
              <ToggleRow
                name="trending"
                defaultChecked={profile.trending}
                label="Include what is popular in my country"
                hint="Adds up to 10% of a digest from YouTube's popular chart."
              />
              <Field label="Country code" hint="Two letters, for example US, GB, DE or HU.">
                <Input name="region" maxLength={2} defaultValue={profile.region} className="uppercase" />
              </Field>
            </>
          ) : (
            <input type="hidden" name="region" value={profile.region} />
          )}
          <Button type="submit">Save suggestions</Button>
        </form>
      </Section>

      <Section
        id="reddit"
        title="Reddit links"
        intro="Reddit no longer lets new apps read posts. If you switch this on, the end of each digest shows plain links to today's top posts of your subreddits. The app itself never contacts Reddit."
      >
        <form key={stamp} action={saveReddit} className="flex flex-col gap-4">
          <input type="hidden" name="back" value="/settings#reddit" />
          <ToggleRow name="reddit_links" defaultChecked={profile.reddit_links} label="Show Reddit links at the end of a digest" />
          <Field label="Subreddits" hint="Up to 10, separated by spaces or new lines. For example: science AskHistorians">
            <textarea name="subreddits" rows={2} defaultValue={profile.subreddits.join(" ")} className={`${inputClass} py-3`} />
          </Field>
          <Button type="submit">Save Reddit links</Button>
        </form>
      </Section>

      <Section id="notifications" title="Notifications" intro="How a digest tells you it is ready.">
        <div className="flex flex-col gap-6">
          <div>
            <h3 className="mb-2 text-sm font-medium">This device</h3>
            <PushControls vapidKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? ""} />
          </div>
          <div>
            <h3 className="mb-2 text-sm font-medium">Home screen</h3>
            <InstallHelp />
          </div>
          <form key={stamp} action={savePreferences} className="flex flex-col gap-3">
            <input type="hidden" name="back" value="/settings#notifications" />
            <input type="hidden" name="email_digest_present" value="1" />
            <ToggleRow
              name="email_digest"
              defaultChecked={profile.email_digest}
              label="Email me when a digest is ready"
              hint={`Sent to ${user.email}.`}
            />
            <Button type="submit" variant="secondary">
              Save email choice
            </Button>
          </form>
        </div>
      </Section>

      <Section id="account" title="Account">
        <form action={signOut}>
          <Button type="submit" variant="secondary">
            Sign out
          </Button>
        </form>
        <details className="mt-6">
          <summary className="min-h-11 cursor-pointer text-sm text-muted">Delete my account</summary>
          <Card className="mt-2">
            <p className="text-sm">
              This removes your account and everything stored about you: your email address, channels, digest times,
              digests, reading time and notification devices. It happens immediately and cannot be undone.
            </p>
            <form action={deleteAccount} className="mt-4">
              <Button type="submit" variant="secondary">
                Delete my account and all my data
              </Button>
            </form>
          </Card>
        </details>
      </Section>
    </PageShell>
  );
}
