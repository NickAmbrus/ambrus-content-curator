"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { parseSubredditList } from "@/adapters/reddit-links";
import { isValidTimeZone, localDateString, localParts, nextDue, parseLocalTime } from "@/core/schedule";
import { createDigest } from "@/lib/digest";
import { runFunctionJob } from "@/lib/jobs";
import { sendPushToUser } from "@/lib/push";
import { allow } from "@/lib/rate-limit";
import { createAdminClient, createClient, getProfile, requireUser, type Profile } from "@/lib/supabase/server";

const pad = (n: number) => String(n).padStart(2, "0");

/** Where a form should land after saving. Only paths inside the app are accepted. */
function backTo(formData: FormData, fallback: string): string {
  const raw = String(formData.get("back") ?? "");
  return /^\/(settings|onboarding)(\?[a-z0-9=&]*)?(#[a-z-]*)?$/.test(raw) ? raw : fallback;
}
function withFlash(path: string, key: "ok" | "err", code: string): string {
  const [beforeHash, hash] = path.split("#");
  const sep = beforeHash.includes("?") ? "&" : "?";
  return `${beforeHash}${sep}${key}=${code}${hash ? `#${hash}` : ""}`;
}

// ---------------------------------------------------------------------------
// Channels
// ---------------------------------------------------------------------------

export interface AddChannelsState {
  results: { input: string; ok: boolean; message: string }[];
  nonce: number;
}

export async function addChannels(prev: AddChannelsState, formData: FormData): Promise<AddChannelsState> {
  const user = await requireUser();
  const supabase = await createClient();
  const lines = String(formData.get("channels") ?? "")
    .split(/[\n,]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const nonce = prev.nonce + 1;
  if (lines.length === 0) return { results: [{ input: "", ok: false, message: "Paste at least one channel link or @name." }], nonce };

  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!token || !base) return { results: [{ input: "", ok: false, message: "Please sign in again." }], nonce };

  const results: AddChannelsState["results"] = [];
  for (const input of lines.slice(0, 10)) {
    try {
      const res = await fetch(`${base}/functions/v1/resolve-channel`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ input: input.slice(0, 300) }),
        signal: AbortSignal.timeout(15_000),
      });
      const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; source?: { title?: string } } | null;
      if (body?.ok) results.push({ input, ok: true, message: `Added ${body.source?.title ?? "channel"}` });
      else results.push({ input, ok: false, message: body?.error ?? "That did not work. Please try again." });
    } catch {
      results.push({ input, ok: false, message: "YouTube did not answer in time. Please try again." });
    }
  }
  if (lines.length > 10) results.push({ input: "", ok: false, message: "Only the first 10 lines were used. Add the rest in a second go." });

  if (results.some((r) => r.ok)) {
    // Fetch the new channels' latest videos right away instead of waiting for the next scheduled run.
    after(async () => {
      await runFunctionJob("ingest-rss");
      await runFunctionJob("enrich-videos");
    });
  }
  void user;
  revalidatePath("/settings");
  revalidatePath("/onboarding");
  return { results, nonce };
}

export async function removeChannel(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const sourceId = String(formData.get("source_id") ?? "");
  if (sourceId) await supabase.from("follows").delete().eq("user_id", user.id).eq("source_id", sourceId);
  redirect(withFlash(backTo(formData, "/settings#channels"), "ok", "removed"));
}

// ---------------------------------------------------------------------------
// Digest times
// ---------------------------------------------------------------------------

async function recomputeSchedules(userId: string, timezone: string) {
  const supabase = await createClient();
  const { data: rows } = await supabase.from("schedules").select("id, local_time, weekdays").eq("user_id", userId);
  const now = new Date();
  for (const r of rows ?? []) {
    const next = nextDue({ localTime: r.local_time, weekdays: r.weekdays }, timezone, now);
    await supabase.from("schedules").update({ next_due_at: next ? next.toISOString() : null }).eq("id", r.id);
  }
}

export async function addSchedule(formData: FormData) {
  const user = await requireUser();
  const profile = await getProfile();
  const supabase = await createClient();
  const back = backTo(formData, "/settings#times");
  const time = parseLocalTime(String(formData.get("time") ?? ""));
  const weekdays = [...new Set(formData.getAll("weekdays").map((v) => Number(v)))].filter((n) => Number.isInteger(n) && n >= 1 && n <= 7).sort();
  if (!time) redirect(withFlash(back, "err", "time"));
  if (weekdays.length === 0) redirect(withFlash(back, "err", "days"));

  const localTime = `${pad(time.hour)}:${pad(time.minute)}`;
  const next = nextDue({ localTime, weekdays }, profile?.timezone ?? "UTC", new Date());
  const { error } = await supabase.from("schedules").insert({
    user_id: user.id,
    local_time: localTime,
    weekdays,
    next_due_at: next ? next.toISOString() : null,
  });
  if (error) redirect(withFlash(back, "err", error.code === "23505" ? "duplicate" : error.code === "P0001" ? "max_times" : "save"));
  redirect(withFlash(back, "ok", "time_added"));
}

export async function removeSchedule(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const id = String(formData.get("schedule_id") ?? "");
  if (id) await supabase.from("schedules").delete().eq("user_id", user.id).eq("id", id);
  redirect(withFlash(backTo(formData, "/settings#times"), "ok", "removed"));
}

// ---------------------------------------------------------------------------
// Preferences
// ---------------------------------------------------------------------------

function intIn(raw: FormDataEntryValue | null, min: number, max: number): number | null {
  const s = String(raw ?? "").trim();
  if (!/^\d{1,4}$/.test(s)) return null;
  const n = Number(s);
  return n >= min && n <= max ? n : null;
}

export async function savePreferences(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const back = backTo(formData, "/settings#reading");
  const update: Partial<Profile> = { updated_at: new Date().toISOString() };

  if (formData.has("timezone")) {
    const tz = String(formData.get("timezone"));
    if (!isValidTimeZone(tz)) redirect(withFlash(back, "err", "timezone"));
    update.timezone = tz;
  }
  if (formData.has("page_size")) {
    const n = intIn(formData.get("page_size"), 3, 12);
    if (n == null) redirect(withFlash(back, "err", "page_size"));
    update.page_size = n;
  }
  if (formData.has("max_items")) {
    const n = intIn(formData.get("max_items"), 3, 60);
    if (n == null) redirect(withFlash(back, "err", "max_items"));
    update.max_items = n;
  }
  if (formData.has("daily_minutes_present")) {
    const raw = String(formData.get("daily_minutes") ?? "").trim();
    if (raw === "" || raw === "0") update.daily_minutes = null;
    else {
      const n = intIn(raw, 5, 600);
      if (n == null) redirect(withFlash(back, "err", "daily_minutes"));
      update.daily_minutes = n;
    }
  }
  if (formData.has("hide_shorts_present")) update.hide_shorts = formData.get("hide_shorts") === "on";
  if (formData.has("email_digest_present")) update.email_digest = formData.get("email_digest") === "on";

  const { error } = await supabase.from("profiles").update(update).eq("user_id", user.id);
  if (error) redirect(withFlash(back, "err", "save"));
  if (update.timezone) await recomputeSchedules(user.id, update.timezone);
  redirect(withFlash(back, "ok", "saved"));
}

export async function saveDiscovery(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const back = backTo(formData, "/settings#discovery");
  const level = String(formData.get("discovery") ?? "off");
  const region = String(formData.get("region") ?? "US").toUpperCase();
  if (!["off", "low", "medium"].includes(level)) redirect(withFlash(back, "err", "save"));
  if (!/^[A-Z]{2}$/.test(region)) redirect(withFlash(back, "err", "region"));

  const { error } = await supabase
    .from("profiles")
    .update({ discovery: level, trending: formData.get("trending") === "on", region, updated_at: new Date().toISOString() })
    .eq("user_id", user.id);
  if (error) redirect(withFlash(back, "err", "save"));

  const wanted = [...new Set(formData.getAll("topics").map(String))].slice(0, 6);
  const { data: current } = await supabase.from("user_topics").select("topic_id").eq("user_id", user.id);
  const have = new Set((current ?? []).map((r) => r.topic_id));
  const remove = [...have].filter((t) => !wanted.includes(t));
  const add = wanted.filter((t) => !have.has(t));
  if (remove.length) await supabase.from("user_topics").delete().eq("user_id", user.id).in("topic_id", remove);
  if (add.length) await supabase.from("user_topics").insert(add.map((topic_id) => ({ user_id: user.id, topic_id })));
  redirect(withFlash(back, "ok", "saved"));
}

export async function saveReddit(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const back = backTo(formData, "/settings#reddit");
  const subreddits = parseSubredditList(String(formData.get("subreddits") ?? ""));
  const { error } = await supabase
    .from("profiles")
    .update({ reddit_links: formData.get("reddit_links") === "on", subreddits, updated_at: new Date().toISOString() })
    .eq("user_id", user.id);
  redirect(withFlash(back, error ? "err" : "ok", error ? "save" : "saved"));
}

// ---------------------------------------------------------------------------
// Onboarding and the first digest
// ---------------------------------------------------------------------------

export async function completeOnboarding(formData: FormData) {
  const user = await requireUser();
  const profile = await getProfile();
  const supabase = await createClient();
  const { count } = await supabase.from("schedules").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if (!count) redirect("/onboarding?step=2&err=need_time");
  const update: Partial<Profile> = { onboarded_at: new Date().toISOString() };
  if (formData.has("email_digest_present")) update.email_digest = formData.get("email_digest") === "on";
  await supabase.from("profiles").update(update).eq("user_id", user.id);
  await recomputeSchedules(user.id, profile?.timezone ?? "UTC");
  redirect("/home?ok=welcome");
}

/**
 * Build a digest right now. Offered once, on the first day, so a new reader
 * does not have to wait for the first scheduled time. Afterwards digests only
 * arrive on schedule.
 */
export async function buildFirstDigest() {
  const user = await requireUser();
  const profile = await getProfile();
  if (!profile?.onboarded_at) redirect("/onboarding");
  const supabase = await createClient();
  const admin = createAdminClient();

  const { count: feeds } = await supabase.from("feeds").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if (feeds) redirect("/home");
  if (!(await allow(admin, `first-digest:${user.id}`, 600, 6))) redirect("/home?err=slow_down");

  const { data: follows } = await supabase.from("follows").select("sources(last_fetched_at)").eq("user_id", user.id);
  if (!follows || follows.length === 0) redirect("/home?err=no_channels");
  if (follows.some((f) => !f.sources?.last_fetched_at)) {
    await runFunctionJob("ingest-rss");
    await runFunctionJob("enrich-videos");
  }

  const now = new Date();
  const p = localParts(now, profile.timezone);
  const digest = await createDigest(
    admin,
    profile,
    { localDate: localDateString(now, profile.timezone), slotTime: `${pad(p.hour)}:${pad(p.minute)}`, scheduleId: null },
    now,
  );
  if (!digest.feedId) redirect("/home?err=nothing_new");
  redirect(`/f/${digest.feedId}`);
}

// ---------------------------------------------------------------------------
// Notifications
// ---------------------------------------------------------------------------

export async function savePushSubscription(sub: { endpoint?: string; keys?: { p256dh?: string; auth?: string } }, userAgent: string) {
  const user = await requireUser();
  const endpoint = String(sub?.endpoint ?? "");
  const p256dh = String(sub?.keys?.p256dh ?? "");
  const auth = String(sub?.keys?.auth ?? "");
  if (!/^https:\/\/[^\s]{10,1000}$/.test(endpoint) || p256dh.length < 20 || p256dh.length > 200 || auth.length < 8 || auth.length > 100) {
    return { ok: false as const, error: "This device did not give a usable notification address." };
  }
  // The secret-key client is needed because a device may have been registered to another account before.
  const admin = createAdminClient();
  await admin.from("push_subscriptions").delete().eq("endpoint", endpoint).neq("user_id", user.id);
  const { error } = await admin
    .from("push_subscriptions")
    .upsert({ user_id: user.id, endpoint, p256dh, auth, user_agent: userAgent.slice(0, 200), fail_count: 0 }, { onConflict: "endpoint" });
  if (error) return { ok: false as const, error: error.code === "P0001" ? error.message : "Could not save this device." };
  return { ok: true as const };
}

export async function removePushSubscription(endpoint: string) {
  const user = await requireUser();
  const supabase = await createClient();
  await supabase.from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", String(endpoint));
  return { ok: true as const };
}

export async function sendTestPush() {
  const user = await requireUser();
  const admin = createAdminClient();
  if (!(await allow(admin, `test-push:${user.id}`, 600, 5))) return { ok: false as const, sent: 0, error: "Please wait a few minutes before the next test." };
  const sent = await sendPushToUser(admin, user.id, {
    title: "Notifications work",
    body: "This is how your digest will announce itself.",
    url: "/home",
    tag: "test",
  });
  return { ok: sent > 0, sent, error: sent > 0 ? undefined : "No device accepted the test. Switch notifications off and on again on this device." };
}

// ---------------------------------------------------------------------------
// Account
// ---------------------------------------------------------------------------

/** Removes the account and everything stored about it: preferences, follows, digests, usage, devices and the sign-up email. */
export async function deleteAccount() {
  const user = await requireUser();
  const supabase = await createClient();
  const admin = createAdminClient();
  if (user.email) await admin.from("leads").delete().eq("email", user.email);
  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) redirect("/settings?err=delete#account");
  await supabase.auth.signOut({ scope: "local" });
  redirect("/?deleted=1");
}
