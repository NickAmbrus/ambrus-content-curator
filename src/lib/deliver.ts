import { currentSlot, isTooLate, nextDue, type ScheduleRule } from "@/core/schedule";
import { createDigest } from "./digest";
import { digestEmail, sendEmail } from "./email";
import { sendPushToUser } from "./push";
import { monthReport } from "./report";
import { unsubscribeLinks } from "./unsubscribe";
import type { Db, Profile } from "./supabase/server";

type ScheduleRow = { id: string; user_id: string; local_time: string; weekdays: number[]; enabled: boolean; next_due_at: string | null };

export interface DeliverSummary {
  checked: number;
  sent: number;
  empty: number;
  skipped: number;
  failed: number;
  alreadyDone: number;
}

async function configFlag(admin: Db, key: string, fallback: boolean): Promise<boolean> {
  const { data } = await admin.from("app_config").select("value").eq("key", key).maybeSingle();
  return typeof data?.value === "boolean" ? data.value : fallback;
}
async function configNumber(admin: Db, key: string, fallback: number): Promise<number> {
  const { data } = await admin.from("app_config").select("value").eq("key", key).maybeSingle();
  return typeof data?.value === "number" ? data.value : fallback;
}

/**
 * Deliver every digest that is due. Safe to call as often as you like and safe
 * to call twice at once: each slot is claimed through a unique key, so one
 * slot is built and announced at most once.
 */
export async function deliverDue(admin: Db, now: Date = new Date(), timeBudgetMs = 45_000): Promise<DeliverSummary> {
  const started = Date.now();
  const summary: DeliverSummary = { checked: 0, sent: 0, empty: 0, skipped: 0, failed: 0, alreadyDone: 0 };

  const { data: due, error } = await admin
    .from("schedules")
    .select("id, user_id, local_time, weekdays, enabled, next_due_at")
    .eq("enabled", true)
    .or(`next_due_at.is.null,next_due_at.lte.${now.toISOString()}`)
    .order("next_due_at", { ascending: true, nullsFirst: true })
    .limit(60);
  if (error) throw new Error(`could not read schedules: ${error.message}`);

  const emailsOn = await configFlag(admin, "email_digests_enabled", true);
  const emailCap = await configNumber(admin, "email_daily_cap", 70);

  for (const s of (due ?? []) as ScheduleRow[]) {
    if (Date.now() - started > timeBudgetMs) break;
    summary.checked++;
    try {
      const outcome = await deliverOne(admin, s, now, { emailsOn, emailCap });
      summary[outcome]++;
    } catch (err) {
      summary.failed++;
      console.error("deliver failed", s.id, (err as Error).message);
    }
  }
  return summary;
}

async function deliverOne(
  admin: Db,
  s: ScheduleRow,
  now: Date,
  opts: { emailsOn: boolean; emailCap: number },
): Promise<"sent" | "empty" | "skipped" | "failed" | "alreadyDone"> {
  const { data: profile } = await admin.from("profiles").select("*").eq("user_id", s.user_id).maybeSingle();
  const rule: ScheduleRule = { localTime: s.local_time, weekdays: s.weekdays };
  const tz = profile?.timezone ?? "UTC";
  const next = nextDue(rule, tz, now);

  // Whatever happens below, this schedule moves on to its next time.
  const advance = () => admin.from("schedules").update({ next_due_at: next ? next.toISOString() : null }).eq("id", s.id);

  const slot = currentSlot(rule, tz, now);
  if (!profile || !profile.onboarded_at || !slot || s.next_due_at == null) {
    await advance();
    return "skipped";
  }

  // Claim the slot. A second caller hits the unique key and stops here.
  const { data: claim, error: claimError } = await admin
    .from("deliveries")
    .insert({ user_id: s.user_id, schedule_id: s.id, local_date: slot.localDate, slot_time: slot.slotTime, status: "claimed" })
    .select("id")
    .maybeSingle();
  if (claimError || !claim) {
    await advance();
    return "alreadyDone";
  }
  const finish = async (status: "sent" | "empty" | "skipped" | "failed", extra: Record<string, unknown> = {}) => {
    await admin.from("deliveries").update({ status, finished_at: new Date().toISOString(), ...extra }).eq("id", claim.id);
    await advance();
    return status;
  };

  if (isTooLate(slot.dueAt, now)) return finish("skipped", { error: "more than 3 hours late" });

  try {
    const digest = await createDigest(admin, profile as Profile, { ...slot, scheduleId: s.id }, now);
    if (!digest.feedId) return finish(digest.alreadyExisted ? "skipped" : "empty");

    const total = digest.entries.length;
    const pages = Math.max(1, ...digest.entries.map((e) => e.page));
    const pushSent = await sendPushToUser(admin, s.user_id, {
      title: "Your digest is ready",
      body: `${total} new ${total === 1 ? "video" : "videos"} on ${pages} ${pages === 1 ? "page" : "pages"}.`,
      url: `/f/${digest.feedId}`,
      tag: "digest",
    });

    let emailStatus = "off";
    if (profile.email_digest && opts.emailsOn) {
      const { data: reserved } = await admin.rpc("reserve_quota", { p_bucket: "email", p_n: 1, p_cap: opts.emailCap });
      if (!reserved) emailStatus = "daily_cap_reached";
      else {
        const { data: userData } = await admin.auth.admin.getUserById(s.user_id);
        const to = userData.user?.email;
        if (!to) emailStatus = "no_address";
        else {
          const first = digest.entries.map((e, position) => ({ ...e, position })).slice(0, 12);
          const { data: items } = await admin.from("items").select("id, title, external_id, sources(title)").in("id", first.map((e) => e.id));
          const byId = new Map((items ?? []).map((i) => [i.id, i]));
          const list = first.flatMap((e) => {
            const i = byId.get(e.id);
            return i ? [{ title: i.title, sourceTitle: i.sources?.title ?? "", videoId: i.external_id, position: e.position }] : [];
          });
          const report = await monthReport(admin, s.user_id, tz, now).catch(() => null);
          const monthName = new Intl.DateTimeFormat("en-GB", { timeZone: tz, month: "long" }).format(now);
          const links = unsubscribeLinks(s.user_id);
          emailStatus = await sendEmail({
            to,
            ...digestEmail({ feedId: digest.feedId, items: list, total, pages, report, monthName, unsubscribeUrl: links?.page }),
            headers: links ? { "List-Unsubscribe": `<${links.oneClick}>`, "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" } : undefined,
          });
        }
      }
    }
    return finish("sent", { feed_id: digest.feedId, push_sent: pushSent, email_status: emailStatus });
  } catch (err) {
    await finish("failed", { error: (err as Error).message.slice(0, 300) });
    throw err;
  }
}
