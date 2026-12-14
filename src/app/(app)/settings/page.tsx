import type { Metadata } from "next";
import Link from "next/link";
import { clearCustomGoal, deleteAccount, saveCustomGoal } from "@/app/(app)/actions";
import { signOut } from "@/app/login/actions";
import { InstallHelp } from "@/components/app/InstallHelp";
import { PushControls } from "@/components/app/PushControls";
import { ChannelsSection, ScheduleSection } from "@/components/app/sections";
import { SETTINGS_FORM, SettingsSaveBar } from "@/components/app/SettingsSaveBar";
import { TimezoneSelect } from "@/components/app/TimezoneSelect";
import { Card, Field, Input, LinkButton, Notice, PageShell, PageTitle, Select, ToggleRow } from "@/components/ui";
import { RowSubmit, SubmitButton } from "@/components/ui/pending";
import { CUSTOM_LABEL, goalChoices, isCustomMode, isFeedMode, readCustomGoals } from "@/core/modes";
import { autoChannelKind, isChannelKind } from "@/core/tuning";
import { importMessage } from "@/core/google-text";
import { DONATE_URL } from "@/lib/env";
import { googleImportOn } from "@/lib/google";
import { createAdminClient, createClient, requireOnboarded } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Settings" };

const OK: Record<string, string> = {
  removed: "Removed.",
  time_added: "Digest time added.",
  goal_saved: "Goal saved.",
};
const ERR: Record<string, string> = {
  time: "Please choose a time.",
  days: "Choose at least one day.",
  duplicate: "You already have a digest at that time.",
  max_times: "You can have up to 3 digest times.",
  goal_name: "Give the goal a name.",
  save: "That could not be saved. Please try again.",
  delete: "The account could not be deleted. Please try again.",
};

/** The parts of Settings, in page order. Shown as a row of jumps at the top. */
const SECTIONS = [
  { id: "channels", label: "Channels" },
  { id: "times", label: "Digest times" },
  { id: "goal", label: "Goal" },
  { id: "reading", label: "Limits" },
  { id: "advanced", label: "Advanced options" },
  { id: "discovery", label: "Suggestions" },
  { id: "email", label: "Email" },
  { id: "reddit", label: "Reddit" },
  { id: "notifications", label: "Notifications" },
  { id: "account", label: "Account" },
];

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
    supabase.rpc("my_channels"),
    supabase.from("schedules").select("id, local_time, weekdays").eq("user_id", user.id).order("local_time"),
    supabase.from("topics").select("id, label").order("sort"),
    supabase.from("user_topics").select("topic_id").eq("user_id", user.id),
    createAdminClient().from("app_config").select("value").eq("key", "trending_enabled").maybeSingle(),
  ]);
  const channels = (follows ?? []).map((c) => ({
    id: c.id,
    title: c.title,
    handle: c.handle,
    kind: isChannelKind(c.kind) ? c.kind : null,
    auto: autoChannelKind(c.topics, c.main_category),
  }));
  const chosen = new Set((myTopics ?? []).map((t) => t.topic_id));
  // The fields remount when the saved values change, so they always show what is stored.
  const stamp = JSON.stringify([profile, [...chosen].sort()]);
  const trendingAvailable = trendingConfig?.value === true;
  const flash = importMessage(sp) ?? (typeof sp.ok === "string" ? OK[sp.ok] : typeof sp.err === "string" ? ERR[sp.err] : undefined);
  const googleImport = await googleImportOn();
  const mode = isFeedMode(profile.feed_mode) ? profile.feed_mode : "all";
  const goals = goalChoices(profile.custom_modes, profile.hidden_modes);
  const editing = typeof sp.edit === "string" && isCustomMode(sp.edit) ? sp.edit : null;
  const editGoal = editing ? readCustomGoals(profile.custom_modes)[editing] : undefined;
  const F = SETTINGS_FORM;

  return (
    <PageShell className="pb-32">
      <PageTitle sub={user.email}>Settings</PageTitle>
      <nav className="mb-6 flex flex-wrap gap-2" aria-label="Parts of Settings">
        {SECTIONS.filter((s) => s.id !== "reddit" || profile.focus_enabled).map((s) => (
          <a key={s.id} href={`#${s.id}`} className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm hover:bg-surface-2">
            {s.label}
          </a>
        ))}
      </nav>
      {flash ? (
        <div className="mb-6" role="status">
          <Notice>{flash}</Notice>
        </div>
      ) : null}

      <Section id="channels" title="Channels" intro="Your digests contain videos from these channels. Adding and removing applies at once.">
        <ChannelsSection channels={channels} back="/settings#channels" googleImport={googleImport ? "settings" : undefined} />
      </Section>

      <Section id="times" title="Digest times" intro="Up to three times a day. New videos wait until the next one.">
        <ScheduleSection schedules={schedules ?? []} back="/settings#times" />
      </Section>

      <div key={stamp}>
        <Section id="goal" title="What this feed is for" intro="Pick one. Each choice is a fixed rule, written out in full. You can also switch it above your digests.">
          <div className="flex flex-col gap-2" role="radiogroup" aria-label="What this feed is for">
            {goals.map((g) =>
              g.ready ? (
                <div
                  key={g.mode}
                  className="flex items-start gap-3 rounded-xl border border-line bg-surface px-4 py-3 has-[:checked]:border-accent has-[:checked]:bg-surface-2"
                >
                  <label className="flex min-h-12 flex-1 cursor-pointer items-start gap-3">
                    <input type="radio" name="feed_mode" value={g.mode} form={F} defaultChecked={mode === g.mode} className="mt-1 size-5 shrink-0 accent-[var(--accent)]" />
                    <span>
                      <span className="block font-medium">{g.label}</span>
                      <span className="block text-sm text-muted">{g.description}</span>
                    </span>
                  </label>
                  {isCustomMode(g.mode) ? (
                    <Link href={`/settings?edit=${g.mode}#edit-goal`} className="inline-flex min-h-11 shrink-0 items-center px-2 text-sm text-muted underline">
                      Edit
                    </Link>
                  ) : null}
                </div>
              ) : (
                <Link
                  key={g.mode}
                  href={`/settings?edit=${g.mode}#edit-goal`}
                  className="flex min-h-12 items-start gap-3 rounded-xl border border-dashed border-line px-4 py-3 text-muted hover:bg-surface-2"
                >
                  <span className="mt-1 size-5 shrink-0 rounded-full border border-line" aria-hidden="true" />
                  <span>
                    <span className="block font-medium">{g.label}</span>
                    <span className="block text-sm">Not set up yet. Press to write your own rule.</span>
                  </span>
                </Link>
              ),
            )}
          </div>

          <details className="mt-4 rounded-xl border border-line">
            <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">Goals shown above your digests</summary>
            <div className="flex flex-wrap gap-2 border-t border-line p-4">
              <input type="hidden" name="shown_modes_present" value="1" form={F} />
              {goals
                .filter((g) => g.ready)
                .map((g) => (
                  <label key={g.mode} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3">
                    <input type="checkbox" name="shown_modes" value={g.mode} form={F} defaultChecked={!g.hidden} className="size-4 accent-[var(--accent)]" />
                    <span className="text-sm">{g.label}</span>
                  </label>
                ))}
              <p className="w-full text-sm text-muted">Untick a goal to hide it there. The goal in use always stays.</p>
            </div>
          </details>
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
          </div>
        </Section>

        <Section id="advanced" title="Advanced options" intro="Timezone, Shorts, page size and Focus Feed.">
          <div className="flex flex-col gap-5">
                <Field label="Timezone" hint="Automatic follows this device, including summer time changes.">
                  <TimezoneSelect current={profile.timezone} auto={profile.timezone_auto} form={F} />
                </Field>
                <div>
                  <input type="hidden" name="hide_shorts_present" value="1" form={F} />
                  <ToggleRow name="hide_shorts" form={F} defaultChecked={profile.hide_shorts} label="Hide Shorts" hint="Leaves YouTube Shorts out of your digests." />
                </div>
                <Field label="Videos from your channels per page" hint="Between 1 and 12. One page holds 12 videos at most, suggestions included.">
                  <Input type="number" name="page_size" form={F} min={1} max={12} required inputMode="numeric" defaultValue={profile.page_size} className="max-w-40" />
                </Field>
                <ToggleRow
                  name="fill_earlier"
                  form={F}
                  defaultChecked={profile.fill_earlier}
                  label="Fill digests with earlier videos"
                  hint="After the new videos, a digest adds earlier ones from your channels that you have not opened, up to 100 videos and 8 per channel. Off gives you only what is new since the last digest."
                />
                <Field label="Most videos in one digest (optional)" hint="Leave empty for the usual size. Of the new videos, one channel gets 3 per digest at most.">
                  <Input type="number" name="max_items" form={F} min={1} max={200} inputMode="numeric" placeholder="No limit" defaultValue={profile.max_items ?? ""} className="max-w-40" />
                </Field>
                <div>
                  <input type="hidden" name="focus_present" value="1" form={F} />
                  <ToggleRow
                    name="focus_enabled"
                    form={F}
                    defaultChecked={profile.focus_enabled}
                    label="Show Focus Feed"
                    hint="Adds Focus Feed to the top bar: one link to today's top posts for each subreddit you pick. Off leaves the app with YouTube only."
                  />
                </div>
          </div>
        </Section>

        <Section
          id="discovery"
          title="Suggestions"
          intro="Videos from channels you do not follow yet. Each of those cards says why it is there."
        >
          <div className="flex flex-col gap-4">
            <Field label="Suggested videos per page" hint="They come after the videos from your channels. You can also switch this above your digests.">
              <Select name="suggest_per_page" form={F} defaultValue={String(profile.suggest_per_page)} className="max-w-40">
                {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n === 0 ? "None" : n}
                  </option>
                ))}
              </Select>
            </Field>
            <ToggleRow
              name="suggest_separate"
              form={F}
              defaultChecked={profile.suggest_separate}
              label="Keep suggestions in their own list"
              hint="The pages then hold your channels only, and a digest gets a second tab called Suggested, with 12 videos at most."
            />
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
                  hint="YouTube's popular chart becomes one more source of suggestions."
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

      {editing ? (
        <Section
          id="edit-goal"
          title={editGoal ? `Edit "${editGoal.name}"` : `Write ${CUSTOM_LABEL[editing]}`}
          intro="Your own rule. It is applied exactly as written here, to the videos of your channels."
        >
          <form action={saveCustomGoal} className="flex flex-col gap-4">
            <input type="hidden" name="slot" value={editing} />
            <Field label="Name" hint="Shown on the button, for example Lunch or Deep work.">
              <Input name="name" required maxLength={24} defaultValue={editGoal?.name ?? ""} className="max-w-64" />
            </Field>
            <div className="flex flex-wrap gap-4">
              <Field label="Shortest video, in minutes (optional)">
                <Input type="number" name="min_minutes" min={1} max={600} inputMode="numeric" placeholder="Any" defaultValue={editGoal?.minMinutes ?? ""} className="max-w-40" />
              </Field>
              <Field label="Longest video, in minutes (optional)">
                <Input type="number" name="max_minutes" min={1} max={600} inputMode="numeric" placeholder="Any" defaultValue={editGoal?.maxMinutes ?? ""} className="max-w-40" />
              </Field>
            </div>
            <Field label="Shorts">
              <Select name="shorts" defaultValue={editGoal?.shorts ?? "setting"} className="max-w-64">
                <option value="setting">As in Settings (Hide Shorts)</option>
                <option value="never">Never</option>
                <option value="only">Shorts only</option>
              </Select>
            </Field>
            <Field label="Put first: titles with these words (optional)" hint="Separate with commas, for example: tutorial, how to, explained.">
              <Input name="first_words" maxLength={300} defaultValue={editGoal?.firstWords.join(", ") ?? ""} autoCapitalize="none" />
            </Field>
            <Field label="Leave out: titles with these words (optional)" hint="Separate with commas, for example: reaction, drama.">
              <Input name="skip_words" maxLength={300} defaultValue={editGoal?.skipWords.join(", ") ?? ""} autoCapitalize="none" />
            </Field>
            <ToggleRow name="suggestions" defaultChecked={editGoal?.suggestions ?? true} label="With suggestions" hint="Off shows your channels only." />
            <div className="flex flex-wrap gap-2">
              <SubmitButton pendingLabel="Saving">Save this goal</SubmitButton>
              <LinkButton href="/settings#goal" variant="quiet">
                Cancel
              </LinkButton>
            </div>
          </form>
          {editGoal ? (
            <form action={clearCustomGoal} className="mt-3">
              <input type="hidden" name="slot" value={editing} />
              <RowSubmit>Remove this goal</RowSubmit>
            </form>
          ) : null}
        </Section>
      ) : null}

      {profile.focus_enabled ? (
      <Section id="reddit" title="Reddit">
        <p className="text-sm">
          Your subreddits moved to{" "}
          <Link href="/focus" className="underline">
            Focus Feed
          </Link>
          . Add and remove them there.
        </p>
      </Section>
      ) : null}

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

      {DONATE_URL ? (
        <Section id="support" title="Support" intro="Curator is free and has no ads.">
          <a href="/support" className="text-sm underline">
            Support this project
          </a>
        </Section>
      ) : null}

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
