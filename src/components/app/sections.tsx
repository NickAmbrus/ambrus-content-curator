import { TimeField } from "@/components/app/TimeField";
import { addSchedule, removeChannel, removeSchedule, saveTimes } from "@/app/(app)/actions";
import { Field, Input, ToggleRow } from "@/components/ui";
import { buttonClass } from "@/components/ui/button-class";
import { RowSubmit, SubmitButton } from "@/components/ui/pending";
import type { Profile } from "@/lib/supabase/server";
import type { ChannelKind } from "@/core/tuning";
import { AddChannelsForm } from "./AddChannelsForm";
import { KindSelect } from "./KindSelect";
import { TimezoneSelect } from "./TimezoneSelect";

/* Form sections shared by onboarding and settings. `back` is where a form returns after saving. */

export interface FollowedChannel {
  id: string;
  title: string;
  handle: string | null;
  /** The kind the reader set by hand, and the automatic one. Without `auto` the row has no kind selector. */
  kind?: ChannelKind | null;
  auto?: ChannelKind;
}

export function ChannelsSection({
  channels,
  back,
  googleImport,
}: {
  channels: FollowedChannel[];
  back: string;
  /** Set when this copy of the app can import subscriptions through Google: which page to return to. */
  googleImport?: "settings" | "onboarding";
}) {
  return (
    <div className="flex flex-col gap-5">
      {googleImport ? (
        <div className="rounded-xl border border-line bg-surface p-4">
          {/* A plain link on purpose: it leaves the app for Google's own page. */}
          <a href={`/api/google/start?back=${googleImport}`} className={buttonClass("secondary", true)}>
            Import my YouTube subscriptions
          </a>
          <p className="mt-2 text-sm text-muted">
            Google asks you to let the app see your YouTube account. The app reads your list of subscriptions once, follows up to 150 of those
            channels, and gives the permission back right away.
          </p>
        </div>
      ) : null}
      <AddChannelsForm startOpen={channels.length === 0} />
      {channels.length > 0 ? (
        <details className="rounded-xl border border-line bg-surface" open={channels.length <= 8}>
          <summary className="flex min-h-12 cursor-pointer items-center px-4 font-medium">
            You follow {channels.length} {channels.length === 1 ? "channel" : "channels"}
            {channels.some((c) => c.auto) ? <span className="ml-2 text-sm font-normal text-muted">Open to set each channel&apos;s kind</span> : null}
          </summary>
          {channels.some((c) => c.auto) ? (
            <p className="border-t border-line px-4 py-3 text-sm text-muted">
              Each channel has a kind. The goal &quot;Teach me&quot; uses your learning channels and &quot;Entertain me&quot; your entertainment channels. Automatic follows
              the topics YouTube gives the channel. Change it where it is wrong. A change is saved at once and counts from the next digest.
            </p>
          ) : null}
          <ul className="flex flex-col divide-y divide-line border-t border-line">
            {channels.map((c) => (
              <li key={c.id} className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 px-4 py-1">
                <span className="min-w-0 flex-1 basis-40">
                  <span className="block truncate font-medium">{c.title}</span>
                  {c.handle ? <span className="block truncate text-sm text-muted">{c.handle}</span> : null}
                </span>
                <span className="flex items-center gap-1">
                  {c.auto ? <KindSelect sourceId={c.id} title={c.title} chosen={c.kind ?? null} auto={c.auto} /> : null}
                  <form action={removeChannel}>
                    <input type="hidden" name="source_id" value={c.id} />
                    <input type="hidden" name="back" value={back} />
                    <RowSubmit>Remove</RowSubmit>
                  </form>
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : (
        <p className="text-sm text-muted">You do not follow any channels yet.</p>
      )}
    </div>
  );
}

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export function describeDays(weekdays: number[]): string {
  const set = [...weekdays].sort();
  if (set.length === 7) return "every day";
  if (set.join() === "1,2,3,4,5") return "weekdays";
  if (set.join() === "6,7") return "weekends";
  return set.map((d) => DAYS[d - 1]).join(", ");
}

export interface ScheduleItem {
  id: string;
  local_time: string;
  weekdays: number[];
}

function DayBoxes({ chosen }: { chosen?: number[] }) {
  return (
    <fieldset>
      <legend className="mb-1.5 text-sm font-medium">On these days</legend>
      <div className="flex flex-wrap gap-2">
        {DAYS.map((d, i) => (
          <label key={d} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3">
            <input
              type="checkbox"
              name="weekdays"
              value={i + 1}
              defaultChecked={chosen ? chosen.includes(i + 1) : true}
              className="size-4 accent-[var(--accent)]"
            />
            <span className="text-sm">{d}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function ScheduleList({ schedules, back }: { schedules: ScheduleItem[]; back: string }) {
  return (
    <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
      {schedules.map((s) => (
        <li key={s.id} className="flex min-h-12 items-center justify-between gap-3 px-4 py-1">
          <span>
            <span className="font-medium">{s.local_time.slice(0, 5)}</span>
            <span className="text-muted"> · {describeDays(s.weekdays)}</span>
          </span>
          <form action={removeSchedule}>
            <input type="hidden" name="schedule_id" value={s.id} />
            <input type="hidden" name="back" value={back} />
            <RowSubmit>Remove</RowSubmit>
          </form>
        </li>
      ))}
    </ul>
  );
}

/** Settings: the list of digest times, and a form that adds one. */
export function ScheduleSection({ schedules, back }: { schedules: ScheduleItem[]; back: string }) {
  return (
    <div className="flex flex-col gap-5">
      {schedules.length > 0 ? (
        <ScheduleList schedules={schedules} back={back} />
      ) : (
        <p className="text-sm text-muted">No digest time yet. Add at least one.</p>
      )}

      {schedules.length < 3 ? (
        <form action={addSchedule} className="flex flex-col gap-3 rounded-xl border border-line p-4">
          <input type="hidden" name="back" value={back} />
          <Field label="Add a time" hint="Your digest arrives within five minutes of this time.">
            <TimeField defaultValue={schedules.length === 0 ? "18:00" : "07:30"} />
          </Field>
          <details>
            <summary className="min-h-11 cursor-pointer py-2 text-sm text-muted">Only on some days</summary>
            <div className="pt-1">
              <DayBoxes />
            </div>
          </details>
          <SubmitButton variant="secondary" pendingLabel="Adding">
            Add this time
          </SubmitButton>
        </form>
      ) : (
        <p className="text-sm text-muted">Three times a day is the most this app delivers.</p>
      )}
    </div>
  );
}

/**
 * Step 2 of the set-up. One form and one button: the time, the daily limit,
 * and the rarely needed choices folded away under "Advanced options".
 */
export function TimesForm({ profile, schedules }: { profile: Profile; schedules: ScheduleItem[] }) {
  const only = schedules.length === 1 ? schedules[0] : null;
  const editable = schedules.length <= 1;
  return (
    <form action={saveTimes} className="flex flex-col gap-5">
      {editable ? (
        <>
          {only ? <input type="hidden" name="schedule_id" value={only.id} /> : null}
          <Field label="Time of day" hint="Your digest arrives within five minutes of this time. You can add more times in Settings.">
            <TimeField defaultValue={only ? only.local_time.slice(0, 5) : "18:00"} />
          </Field>
        </>
      ) : (
        <div>
          <p className="mb-2 text-sm font-medium">Your digest times</p>
          <ScheduleList schedules={schedules} back="/onboarding?step=2" />
          <p className="mt-2 text-sm text-muted">Add or change times in Settings.</p>
        </div>
      )}

      <input type="hidden" name="daily_minutes_present" value="1" />
      <Field label="Daily time limit in minutes (optional)" hint="Leave empty for no limit. When the minutes are used up, the rest waits until tomorrow.">
        <Input
          type="number"
          name="daily_minutes"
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
          {editable ? <DayBoxes chosen={only?.weekdays} /> : null}
          <Field label="Timezone" hint="Automatic follows this device, including summer time changes.">
            <TimezoneSelect current={profile.timezone} auto={profile.timezone_auto} />
          </Field>
          <div>
            <input type="hidden" name="hide_shorts_present" value="1" />
            <ToggleRow name="hide_shorts" defaultChecked={profile.hide_shorts} label="Hide Shorts" hint="Leaves YouTube Shorts out of your digests." />
          </div>
        </div>
      </details>

      <SubmitButton full>Save and continue</SubmitButton>
    </form>
  );
}
