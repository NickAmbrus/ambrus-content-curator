import type { Metadata } from "next";
import { addSubreddits, deleteAccount, removeSubreddit } from "@/app/(app)/actions";
import { signOut } from "@/app/login/actions";
import { InstallHelp } from "@/components/app/InstallHelp";
import { PushControls } from "@/components/app/PushControls";
import { ChannelsSection, ScheduleSection } from "@/components/app/sections";
import { SETTINGS_FORM, SettingsSaveBar } from "@/components/app/SettingsSaveBar";
import { TimezoneSelect } from "@/components/app/TimezoneSelect";
import { Card, Field, Input, Notice, PageShell, PageTitle, Select, ToggleRow } from "@/components/ui";
import { RowSubmit, SubmitButton } from "@/components/ui/pending";
import { FEED_MODES, MODE_RULES, isFeedMode } from "@/core/modes";
import { createAdminClient, createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

const OK: Record<string, string> = {
  removed: "Removed.",
  time_added: "Digest time added.",
  subreddit_added: "Added.",
};
const ERR: Record<string, string> = {
  time: "Please choose a time.",
  days: "Choose at least one day.",
  duplicate: "You already have a digest at that time.",
  max_times: "You can have up to 3 digest times.",
  subreddit: "That does not look like a subreddit. Type it like r/science.",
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
  // The fields remount when the saved values change, so they always show what is stored.
  const stamp = JSON.stringify([profile, [...chosen].sort()]);
  const trendingAvailable = trendingConfig?.value === true;
  const flash = typeof sp.ok === "string" ? OK[sp.ok] : typeof sp.err === "string" ? ERR[sp.err] : undefined;
  const mode = isFeedMode(profile.feed_mode) ? profile.feed_mode : "all";
  const F = SETTINGS_FORM;

  return (
    <PageShell className="pb-32">
      <PageTitle sub={user.email}>Settings</PageTitle>
      {flash ? (
        <div className="mb-6" role="status">
          <Notice>{flash}</Notice>
        </div>
      ) : null}

      <Section id="channels" title="Channels" intro="Your digests contain videos from these channels. Adding and removing applies at once.">
        <ChannelsSection channels={channels} back="/settings#channels" />
      </Section>

      <Section id="times" title="Digest times" intro="Up to three times a day. New videos wait until the next one.">
        <ScheduleSection schedules={schedules ?? []} back="/settings#times" />
      </Section>

      <div key={stamp}>
        <Section id="goal" title="What this feed is for" intro="Pick one. Each choice is a fixed rule, written out in full.">
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="What this feed is for">
            {FEED_MODES.map((m) => (
              <label
                key={m}
                className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 has-[:checked]:border-accent has-[:checked]:bg-surface-2"
              >
                <input type="radio" name="feed_mode" value={m} form={F} defaultChecked={mode === m} className="mt-1 size-5 shrink-0 accent-[var(--accent)]" />
                <span>
                  <span className="block font-medium">{MODE_RULES[m].label}</span>
                  <span className="block text-sm text-muted">{MODE_RULES[m].description}</span>
                </span>
              </label>
            ))}
          </div>
        </Section>

        <Section id="reading" title="Limits">
          <div className="flex flex-col gap-4">
            <input type="hidden" name="daily_minutes_present" value="1" form={F} />
            <Field label="Daily time limit in minutes (optional)" hint="Leave empty for no limit. When the minutes are used up, the rest waits until tomorrow.">
              <Input
                type="number"
                name="daily_minutes"
                form={F}
                min={1}
                max={600}
                step={1}
                inputMode="numeric"
                placeholder="No limit"
                defaultValue={profile.daily_minutes ?? ""}
                className="max-w-40"
              />
            </Field>
            <details className="rounded-xl border border-line">
              <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">Advanced options</summary>
              <div className="flex flex-col gap-5 border-t border-line p-4">
                <Field label="Timezone" hint="Automatic follows this device, including summer time changes.">
                  <TimezoneSelect current={profile.timezone} auto={profile.timezone_auto} form={F} />
                </Field>
                <div>
                  <input type="hidden" name="hide_shorts_present" value="1" form={F} />
                  <ToggleRow name="hide_shorts" form={F} defaultChecked={profile.hide_shorts} label="Hide Shorts" hint="Leaves YouTube Shorts out of your digests." />
                </div>
                <Field label="Videos per page" hint="Between 3 and 12.">
                  <Input type="number" name="page_size" form={F} min={3} max={12} required inputMode="numeric" defaultValue={profile.page_size} className="max-w-40" />
                </Field>
                <Field label="Most videos in one digest" hint="Between 3 and 60. Anything beyond this is left out.">
                  <Input type="number" name="max_items" form={F} min={3} max={60} required inputMode="numeric" defaultValue={profile.max_items} className="max-w-40" />
                </Field>
              </div>
            </details>
          </div>
        </Section>

        <Section
          id="discovery"
          title="Suggestions"
          intro="A small share of each digest can come from channels you do not follow yet. Each of those cards says why it is there."
        >
          <div className="flex flex-col gap-4">
            <Field label="How many suggestions">
              <Select name="discovery" form={F} defaultValue={profile.discovery}>
                <option value="off">None</option>
                <option value="low">A few (up to 15% of a digest)</option>
                <option value="medium">Some (up to 30% of a digest)</option>
              </Select>
            </Field>
            <details className="rounded-xl border border-line p-4">
              <summary className="cursor-pointer font-medium">Topics ({chosen.size} chosen, up to 6)</summary>
              <p className="mt-2 text-sm text-muted">
                With no topic chosen, suggestions come from channels that the ones you follow feature on their own pages.
                Topics add to that and are refreshed about once a day.
              </p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(topics ?? []).map((t) => (
                  <label key={t.id} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3">
                    <input type="checkbox" name="topics" value={t.id} form={F} defaultChecked={chosen.has(t.id)} className="size-4 accent-[var(--accent)]" />
                    <span className="text-sm">{t.label}</span>
                  </label>
                ))}
              </div>
            </details>
            {trendingAvailable ? (
              <>
                <input type="hidden" name="trending_present" value="1" form={F} />
                <ToggleRow
                  name="trending"
                  form={F}
                  defaultChecked={profile.trending}
                  label="Include what is popular in my country"
                  hint="Adds up to 10% of a digest from YouTube's popular chart."
                />
                <Field label="Country code" hint="Two letters, for example US, GB, DE or HU.">
                  <Input name="region" form={F} maxLength={2} defaultValue={profile.region} className="max-w-40 uppercase" />
                </Field>
              </>
            ) : (
              <input type="hidden" name="region" value={profile.region} form={F} />
            )}
          </div>
        </Section>

        <Section id="email" title="Email">
          <ToggleRow
            name="email_digest"
            form={F}
            defaultChecked={profile.email_digest}
            label="Email me when a digest is ready"
            hint={`Sent to ${user.email}.`}
          />
        </Section>
      </div>

      <Section
        id="reddit"
        title="Reddit links"
        intro="The end of each digest shows a link to today's top posts of each subreddit you list. The app itself never contacts Reddit, so the posts open on Reddit."
      >
        <div className="flex flex-col gap-5">
          {profile.subreddits.length < 10 ? (
            <form action={addSubreddits} className="flex flex-col gap-3">
              <Field label="Add subreddits" hint="For example r/science. Several at once work too, separated by spaces.">
                <Input name="subreddits" required placeholder="r/science" autoCapitalize="none" autoCorrect="off" />
              </Field>
              <SubmitButton variant="secondary" pendingLabel="Adding">
                Add subreddits
              </SubmitButton>
            </form>
          ) : (
            <p className="text-sm text-muted">Ten subreddits is the most this app lists.</p>
          )}
          {profile.subreddits.length > 0 ? (
            <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
              {profile.subreddits.map((name) => (
                <li key={name} className="flex min-h-12 items-center justify-between gap-3 px-4 py-1">
                  <span className="truncate font-medium">r/{name}</span>
                  <form action={removeSubreddit}>
                    <input type="hidden" name="name" value={name} />
                    <RowSubmit>Remove</RowSubmit>
                  </form>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-muted">No subreddits yet.</p>
          )}
        </div>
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
        </div>
      </Section>

      <Section id="account" title="Account">
        <form action={signOut}>
          <SubmitButton variant="secondary" pendingLabel="Signing out">
            Sign out
          </SubmitButton>
        </form>
        <details className="mt-6">
          <summary className="min-h-11 cursor-pointer text-sm text-muted">Delete my account</summary>
          <Card className="mt-2">
            <p className="text-sm">
              This removes your account and everything stored about you: your email address, channels, digest times,
              digests, reading time and notification devices. It happens immediately and cannot be undone.
            </p>
            <form action={deleteAccount} className="mt-4">
              <SubmitButton variant="secondary" pendingLabel="Deleting">
                Delete my account and all my data
              </SubmitButton>
            </form>
          </Card>
        </details>
      </Section>

      <SettingsSaveBar />
    </PageShell>
  );
}
