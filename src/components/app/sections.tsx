import { addSchedule, removeChannel, removeSchedule, savePreferences } from "@/app/(app)/actions";
import { Button, Field, Input, ToggleRow } from "@/components/ui";
import type { Profile } from "@/lib/supabase/server";
import { AddChannelsForm } from "./AddChannelsForm";
import { TimezoneSelect } from "./TimezoneSelect";

/* Form sections shared by onboarding and settings. `back` is where a form returns after saving. */

export interface FollowedChannel {
  id: string;
  title: string;
  handle: string | null;
}

export function ChannelsSection({ channels, back }: { channels: FollowedChannel[]; back: string }) {
  return (
    <div className="flex flex-col gap-5">
      <AddChannelsForm />
      {channels.length > 0 ? (
        <ul className="flex flex-col divide-y divide-line rounded-xl border border-line bg-surface">
          {channels.map((c) => (
            <li key={c.id} className="flex min-h-12 items-center justify-between gap-3 px-4 py-1">
              <span className="min-w-0">
                <span className="block truncate font-medium">{c.title}</span>
                {c.handle ? <span className="block truncate text-sm text-muted">{c.handle}</span> : null}
              </span>
              <form action={removeChannel}>
                <input type="hidden" name="source_id" value={c.id} />
                <input type="hidden" name="back" value={back} />
                <button type="submit" className="min-h-11 rounded-lg px-3 text-sm text-muted hover:bg-surface-2 hover:text-text">
                  Remove
                </button>
              </form>
            </li>
          ))}
        </ul>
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

export function ScheduleSection({ schedules, back }: { schedules: ScheduleItem[]; back: string }) {
  return (
    <div className="flex flex-col gap-5">
      {schedules.length > 0 ? (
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
                <button type="submit" className="min-h-11 rounded-lg px-3 text-sm text-muted hover:bg-surface-2 hover:text-text">
                  Remove
                </button>
              </form>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">No digest time yet. Add at least one.</p>
      )}

      {schedules.length < 3 ? (
        <form action={addSchedule} className="flex flex-col gap-3 rounded-xl border border-line p-4">
          <input type="hidden" name="back" value={back} />
          <Field label="Time of day" hint="Your digest arrives within five minutes of this time.">
            <Input type="time" name="time" required defaultValue={schedules.length === 0 ? "18:00" : "07:30"} />
          </Field>
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium">On these days</legend>
            <div className="flex flex-wrap gap-2">
              {DAYS.map((d, i) => (
                <label key={d} className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-lg border border-line bg-surface px-3">
                  <input type="checkbox" name="weekdays" value={i + 1} defaultChecked className="size-4 accent-[var(--accent)]" />
                  <span className="text-sm">{d}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Button type="submit" variant="secondary">
            Add this time
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted">Three times a day is the most this app delivers.</p>
      )}
    </div>
  );
}

export function ReadingForm({
  profile,
  back,
  submitLabel = "Save",
  compact = false,
}: {
  profile: Profile;
  back: string;
  submitLabel?: string;
  /** Onboarding shows fewer fields. */
  compact?: boolean;
}) {
  return (
    <form action={savePreferences} className="flex flex-col gap-4">
      <input type="hidden" name="back" value={back} />
      <Field label="Your timezone" hint="Digest times follow this, including summer time changes.">
        <TimezoneSelect current={profile.timezone} />
      </Field>
      <input type="hidden" name="daily_minutes_present" value="1" />
      <Field label="Daily time limit in minutes (optional)" hint="Leave empty for no limit. When the minutes are used up, the rest waits until tomorrow.">
        <Input type="number" name="daily_minutes" min={5} max={600} step={5} inputMode="numeric" placeholder="No limit" defaultValue={profile.daily_minutes ?? ""} />
      </Field>
      {!compact ? (
        <>
          <Field label="Videos per page" hint="Between 3 and 12.">
            <Input type="number" name="page_size" min={3} max={12} required inputMode="numeric" defaultValue={profile.page_size} />
          </Field>
          <Field label="Most videos in one digest" hint="Between 3 and 60. Anything beyond this is left out.">
            <Input type="number" name="max_items" min={3} max={60} required inputMode="numeric" defaultValue={profile.max_items} />
          </Field>
        </>
      ) : null}
      <input type="hidden" name="hide_shorts_present" value="1" />
      <ToggleRow name="hide_shorts" defaultChecked={profile.hide_shorts} label="Hide Shorts" hint="Leaves YouTube Shorts out of your digests." />
      <Button type="submit">{submitLabel}</Button>
    </form>
  );
}
