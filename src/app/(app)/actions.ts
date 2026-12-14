"use server";

import { isChannelKind } from "@/core/tuning";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { normalizeSubreddit, parseSubredditList } from "@/adapters/reddit-links";
import { isCustomMode, isFeedMode, parseCustomGoal, readCustomGoals, FEED_MODES } from "@/core/modes";
import { backPath } from "@/core/search";
import { firstDue, isValidTimeZone, localDateString, localParts, nextDue, parseLocalTime } from "@/core/schedule";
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

export interface AddChannelResult {
  ok: boolean;
  /** The channel's name when it was added, otherwise what went wrong. */
  message: string;
  /** True when trying further channels is pointless right now (signed out, or a limit was reached). */
  stop?: boolean;
}

async function addOneChannel(base: string, token: string, input: string): Promise<AddChannelResult> {
  try {
    const res = await fetch(`${base}/functions/v1/resolve-channel`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      body: JSON.stringify({ input: String(input ?? "").slice(0, 300) }),
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await res.json().catch(() => null)) as { ok?: boolean; error?: string; source?: { title?: string } } | null;
    if (body?.ok) return { ok: true, message: body.source?.title ?? "Channel" };
    return {
      ok: false,
      message: body?.error ?? "That did not work. Please try again.",
      stop: res.status === 401 || res.status === 429 || res.status === 503 || res.status === 409,
    };
  } catch {
    return { ok: false, message: "YouTube did not answer in time. Please try again." };
  }
}

/**
 * Look up a few channels and follow them. The page sends a long list in small
 * groups, so it can show real progress and no single request runs long.
 */
export async function addChannels(inputs: string[]): Promise<AddChannelResult[]> {
  await requireUser();
  const list = (Array.isArray(inputs) ? inputs : []).slice(0, 6).map((i) => String(i ?? ""));
  const supabase = await createClient();
  const { data: session } = await supabase.auth.getSession();
  const token = session.session?.access_token;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!token || !base) return list.map(() => ({ ok: false, message: "Please sign in again.", stop: true }));
  return Promise.all(list.map((input) => addOneChannel(base, token, input)));
}

/** Called once after a batch of channels was added: fetch their latest videos now and show the new list. */
export async function channelsAdded(): Promise<void> {
  await requireUser();
  after(async () => {
    await runFunctionJob("ingest-rss");
    await runFunctionJob("enrich-videos");
  });
  revalidatePath("/settings");
  revalidatePath("/onboarding");
}

export async function removeChannel(formData: FormData) {
  const user = await requireUser();
  const supabase = await createClient();
  const sourceId = String(formData.get("source_id") ?? "");
  if (sourceId) await supabase.from("follows").delete().eq("user_id", user.id).eq("source_id", sourceId);
  redirect(withFlash(backTo(formData, "/settings#channels"), "ok", "removed"));
}

/** Sets what a followed channel is for. An empty kind goes back to the automatic one. Answers whether it was saved. */
export async function setChannelKind(sourceId: string, kind: string): Promise<boolean> {
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(sourceId) || !(kind === "" || isChannelKind(kind))) return false;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("follows")
    .update({ kind: kind === "" ? null : kind })
    .eq("user_id", user.id)
    .eq("source_id", sourceId)
    .select("source_id");
  return !error && (data ?? []).length === 1;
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

/** As recomputeSchedules, for a time that was saved a moment ago: the minute that is just passing still counts. */
async function recomputeSchedulesKeepingGrace(userId: string, timezone: string) {
  const supabase = await createClient();
  const { data: rows } = await supabase.from("schedules").select("id, local_time, weekdays").eq("user_id", userId);
  const now = new Date();
  for (const r of rows ?? []) {
    const next = firstDue({ localTime: r.local_time, weekdays: r.weekdays }, timezone, now);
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
  const next = firstDue({ localTime, weekdays }, profile?.timezone ?? "UTC", new Date());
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

/** Reads the fields both the set-up screen and Settings share. Returns an error code instead of a value when one is wrong. */
function readCommon(formData: FormData): { update: Partial<Profile> } | { error: string } {
  const update: Partial<Profile> = { updated_at: new Date().toISOString() };

  if (formData.has("timezone")) {
    const choice = String(formData.get("timezone"));
    if (choice === "auto") {
      update.timezone_auto = true;
      const device = String(formData.get("device_timezone") ?? "");
      if (device && isValidTimeZone(device)) update.timezone = device;
    } else {
      if (!isValidTimeZone(choice)) return { error: "timezone" };
      update.timezone_auto = false;
      update.timezone = choice;
    }
  }
  if (formData.has("daily_minutes_present")) {
    const raw = String(formData.get("daily_minutes") ?? "").trim();
    if (raw === "" || raw === "0") update.daily_minutes = null;
    else {
      const n = intIn(raw, 1, 600);
      if (n == null) return { error: "daily_minutes" };
      update.daily_minutes = n;
    }
  }
  if (formData.has("hide_shorts_present")) update.hide_shorts = formData.get("hide_shorts") === "on";
  return { update };
}

/** The device reports its timezone. Stored when the person has left the timezone on automatic. */
export async function syncTimezone(deviceTimezone: string): Promise<{ changed: boolean }> {
  const user = await requireUser();
  const profile = await getProfile();
  const tz = String(deviceTimezone ?? "");
  if (!profile || !profile.timezone_auto || !isValidTimeZone(tz) || tz === profile.timezone) return { changed: false };
  const supabase = await createClient();
  const { error } = await supabase.from("profiles").update({ timezone: tz, updated_at: new Date().toISOString() }).eq("user_id", user.id);
  if (error) return { changed: false };
  await recomputeSchedules(user.id, tz);
  revalidatePath("/", "layout");
  return { changed: true };
}

/**
 * Step 2 of the set-up: the digest time, the days, the daily limit and the
 * advanced options, all saved by one button.
 */
export async function saveTimes(formData: FormData) {
  const user = await requireUser();
  const profile = await getProfile();
  const supabase = await createClient();
  const fail = (code: string): never => redirect(`/onboarding?step=2&err=${code}`);

  const common = readCommon(formData);
  if ("error" in common) fail(common.error);
  const update = (common as { update: Partial<Profile> }).update;
  const { error: profileError } = await supabase.from("profiles").update(update).eq("user_id", user.id);
  if (profileError) fail("save");
  const tz = update.timezone ?? profile?.timezone ?? "UTC";

  if (formData.has("time")) {
    const time = parseLocalTime(String(formData.get("time") ?? ""));
    const weekdays = [...new Set(formData.getAll("weekdays").map((v) => Number(v)))].filter((n) => Number.isInteger(n) && n >= 1 && n <= 7).sort();
    if (!time) fail("time");
    if (weekdays.length === 0) fail("days");
    const localTime = `${pad(time!.hour)}:${pad(time!.minute)}`;
    const next = firstDue({ localTime, weekdays }, tz, new Date());
    const row = { local_time: localTime, weekdays, next_due_at: next ? next.toISOString() : null };

    // The set-up screen edits one time. With exactly one stored it is replaced, with none it is created.
    const scheduleId = String(formData.get("schedule_id") ?? "");
    const { error } = scheduleId
      ? await supabase.from("schedules").update(row).eq("user_id", user.id).eq("id", scheduleId)
      : await supabase.from("schedules").insert({ user_id: user.id, ...row });
    if (error) fail(error.code === "23505" ? "duplicate" : error.code === "P0001" ? "max_times" : "save");
  }
  await recomputeSchedulesKeepingGrace(user.id, tz);
  redirect("/onboarding?step=3");
}

export interface SaveState {
  ok: boolean;
  /** A sentence for the reader when something was wrong. */
  error?: string;
  /** Changes with every save so the page can tell two saves apart. */
  at: number;
}

const SETTINGS_ERRORS: Record<string, string> = {
  timezone: "That timezone was not recognised.",
  daily_minutes: "The daily limit must be between 1 and 600 minutes, or empty.",
  page_size: "Videos from your channels per page must be between 1 and 12.",
  suggest_per_page: "Suggested videos per page must be between 0 and 8.",
  page_total: "One page holds 12 videos at most, suggestions included.",
  max_items: "The most videos in one digest must be between 1 and 200, or empty.",
  goal_missing: "That custom goal is not set up yet.",
  region: "The country code needs two letters, for example US or HU.",
  save: "That could not be saved. Please try again.",
};

/** Everything on the Settings screen that is a choice (as opposed to a list) is saved by this one action. */
export async function saveSettings(prev: SaveState, formData: FormData): Promise<SaveState> {
  const user = await requireUser();
  const profile = await getProfile();
  const supabase = await createClient();
  const at = prev.at + 1;
  const fail = (code: string): SaveState => ({ ok: false, error: SETTINGS_ERRORS[code] ?? SETTINGS_ERRORS.save, at });

  const common = readCommon(formData);
  if ("error" in common) return fail(common.error);
  const update = common.update;

  const mode = String(formData.get("feed_mode") ?? "all");
  if (!isFeedMode(mode)) return fail("save");
  if (isCustomMode(mode) && !readCustomGoals(profile?.custom_modes)[mode]) return fail("goal_missing");
  update.feed_mode = mode;
  // A goal is hidden from the bar above the digests when its box is unticked. The goal in use always stays.
  if (formData.has("shown_modes_present")) {
    const shown = new Set(formData.getAll("shown_modes").map(String));
    update.hidden_modes = FEED_MODES.filter((m) => !shown.has(m) && m !== mode);
  }

  const pageSize = intIn(formData.get("page_size"), 1, 12);
  if (pageSize == null) return fail("page_size");
  const perPage = intIn(formData.get("suggest_per_page"), 0, 8);
  if (perPage == null) return fail("suggest_per_page");
  if (pageSize + perPage > 12) return fail("page_total");
  update.page_size = pageSize;
  update.suggest_per_page = perPage;
  update.discovery = perPage === 0 ? "off" : "low";
  update.suggest_separate = formData.get("suggest_separate") === "on";
  update.fill_earlier = formData.get("fill_earlier") === "on";
  const rawMax = String(formData.get("max_items") ?? "").trim();
  if (rawMax === "" || rawMax === "0") update.max_items = null;
  else {
    const maxItems = intIn(rawMax, 1, 200);
    if (maxItems == null) return fail("max_items");
    update.max_items = maxItems;
  }

  const region = String(formData.get("region") ?? profile?.region ?? "US").toUpperCase();
  if (!/^[A-Z]{2}$/.test(region)) return fail("region");
  update.region = region;
  if (formData.has("trending_present")) update.trending = formData.get("trending") === "on";
  update.email_digest = formData.get("email_digest") === "on";
  if (formData.has("focus_present")) update.focus_enabled = formData.get("focus_enabled") === "on";

  const { error } = await supabase.from("profiles").update(update).eq("user_id", user.id);
  if (error) return fail("save");
  if (update.timezone && update.timezone !== profile?.timezone) await recomputeSchedules(user.id, update.timezone);

  const wanted = [...new Set(formData.getAll("topics").map(String))].slice(0, 6);
  const { data: current } = await supabase.from("user_topics").select("topic_id").eq("user_id", user.id);
  const have = new Set((current ?? []).map((r) => r.topic_id));
  const remove = [...have].filter((t) => !wanted.includes(t));
  const add = wanted.filter((t) => !have.has(t));
  if (remove.length) await supabase.from("user_topics").delete().eq("user_id", user.id).in("topic_id", remove);
  if (add.length) await supabase.from("user_topics").insert(add.map((topic_id) => ({ user_id: user.id, topic_id })));

  // The top bar is part of the layout: it shows or hides Focus Feed with this setting.
  revalidatePath("/", "layout");
  return { ok: true, at };
}

// ---------------------------------------------------------------------------
// Reddit links
// ---------------------------------------------------------------------------

export async function addSubreddits(formData: FormData) {
  const user = await requireUser();
  const profile = await getProfile();
  const supabase = await createClient();
  const typed = String(formData.get("subreddits") ?? "");
  const added = parseSubredditList(typed, 10);
  if (added.length === 0) redirect("/focus?err=subreddit");
  const merged = parseSubredditList([...(profile?.subreddits ?? []), ...added].join(" "), 10);
  const { error } = await supabase
    .from("profiles")
    .update({ subreddits: merged, reddit_links: true, updated_at: new Date().toISOString() })
    .eq("user_id", user.id);
  redirect(error ? "/focus?err=save" : "/focus?ok=added");
}

export async function removeSubreddit(formData: FormData) {
  const user = await requireUser();
  const profile = await getProfile();
  const supabase = await createClient();
  const name = normalizeSubreddit(String(formData.get("name") ?? ""));
  const rest = (profile?.subreddits ?? []).filter((s) => s.toLowerCase() !== name?.toLowerCase());
  await supabase.from("profiles").update({ subreddits: rest, updated_at: new Date().toISOString() }).eq("user_id", user.id);
  redirect("/focus?ok=removed");
}

// ---------------------------------------------------------------------------
// Onboarding and building a digest on request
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
  await recomputeSchedulesKeepingGrace(user.id, profile?.timezone ?? "UTC");
  redirect("/home?ok=welcome");
}

/**
 * Build today's digest again from the channels and settings as they are now.
 * A digest made earlier today is replaced, and what was already opened in it
 * stays marked as opened. Reading time is counted per day and is not touched,
 * so the daily limit carries over unchanged.
 *
 * Returns the address to show next.
 */
async function rebuildToday(userId: string, profile: Profile): Promise<string> {
  const supabase = await createClient();
  const admin = createAdminClient();

  if (!(await allow(admin, `refresh-digest:${userId}`, 3600, 12))) return "/home?err=slow_down";

  const { data: follows } = await supabase.from("follows").select("sources(last_fetched_at)").eq("user_id", userId);
  if (!follows || follows.length === 0) return "/home?err=no_channels";
  if (follows.some((f) => !f.sources?.last_fetched_at)) {
    await runFunctionJob("ingest-rss");
    await runFunctionJob("enrich-videos");
  }

  const now = new Date();
  const today = localDateString(now, profile.timezone);
  const { data: latest } = await supabase
    .from("feeds")
    .select("id, local_date")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let openedItems: string[] = [];
  if (latest && latest.local_date === today) {
    const { data: opened } = await supabase.from("feed_items").select("item_id").eq("feed_id", latest.id).not("opened_at", "is", null);
    openedItems = (opened ?? []).map((r) => r.item_id);
    await admin.from("feeds").delete().eq("id", latest.id).eq("user_id", userId);
  }

  const p = localParts(now, profile.timezone);
  const digest = await createDigest(admin, profile, { localDate: today, slotTime: `${pad(p.hour)}:${pad(p.minute)}`, scheduleId: null }, now);
  if (!digest.feedId) return digest.alreadyExisted ? "/home" : "/home?err=nothing_new";
  if (openedItems.length > 0) {
    await admin.from("feed_items").update({ opened_at: now.toISOString() }).eq("feed_id", digest.feedId).in("item_id", openedItems);
  }
  return `/f/${digest.feedId}`;
}

export async function refreshDigest() {
  const user = await requireUser();
  const profile = await getProfile();
  if (!profile?.onboarded_at) redirect("/onboarding");
  redirect(await rebuildToday(user.id, profile));
}

/**
 * The bar above the digests: pick what the feed is for, or how many
 * suggestions a page gets. The choice is saved and today's digest is built
 * again with it, so the change shows at once.
 */
export async function quickSet(formData: FormData) {
  const user = await requireUser();
  const profile = await getProfile();
  if (!profile?.onboarded_at) redirect("/onboarding");
  const supabase = await createClient();
  const update: Partial<Profile> = { updated_at: new Date().toISOString() };

  if (formData.has("mode")) {
    const mode = String(formData.get("mode"));
    if (!isFeedMode(mode)) redirect("/home?err=save");
    if (isCustomMode(mode) && !readCustomGoals(profile.custom_modes)[mode]) redirect(`/settings?edit=${mode}#goal`);
    update.feed_mode = mode;
  }
  if (formData.has("suggest")) {
    const n = intIn(formData.get("suggest"), 0, 8);
    if (n == null) redirect("/home?err=save");
    update.suggest_per_page = Math.min(n!, 12 - profile.page_size);
    update.discovery = update.suggest_per_page === 0 ? "off" : "low";
  }
  const { error } = await supabase.from("profiles").update(update).eq("user_id", user.id);
  if (error) redirect("/home?err=save");
  revalidatePath("/", "layout");
  redirect(await rebuildToday(user.id, { ...profile, ...update } as Profile));
}

/** Settings: write or change one of the two custom goals. */
export async function saveCustomGoal(formData: FormData) {
  const user = await requireUser();
  const profile = await getProfile();
  const supabase = await createClient();
  const slot = String(formData.get("slot") ?? "");
  if (!isCustomMode(slot) || !profile) redirect("/settings?err=save#goal");
  const goal = parseCustomGoal({
    name: formData.get("name"),
    minMinutes: formData.get("min_minutes"),
    maxMinutes: formData.get("max_minutes"),
    shorts: formData.get("shorts"),
    firstWords: String(formData.get("first_words") ?? ""),
    skipWords: String(formData.get("skip_words") ?? ""),
    suggestions: formData.get("suggestions") === "on",
  });
  if (!goal) redirect(`/settings?edit=${slot}&err=goal_name#goal`);
  const stored = { ...readCustomGoals(profile!.custom_modes), [slot]: goal };
  const { error } = await supabase
    .from("profiles")
    .update({ custom_modes: stored as never, hidden_modes: profile!.hidden_modes.filter((m) => m !== slot), updated_at: new Date().toISOString() })
    .eq("user_id", user.id);
  redirect(error ? "/settings?err=save#goal" : "/settings?ok=goal_saved#goal");
}

/** Settings: empty a custom goal again. A feed that was using it goes back to "Everything new". */
export async function clearCustomGoal(formData: FormData) {
  const user = await requireUser();
  const profile = await getProfile();
  const supabase = await createClient();
  const slot = String(formData.get("slot") ?? "");
  if (!isCustomMode(slot) || !profile) redirect("/settings?err=save#goal");
  const stored = { ...readCustomGoals(profile!.custom_modes) };
  delete stored[slot as keyof typeof stored];
  const update: Partial<Profile> = { custom_modes: stored as never, updated_at: new Date().toISOString() };
  if (profile!.feed_mode === slot) update.feed_mode = "all";
  await supabase.from("profiles").update(update).eq("user_id", user.id);
  redirect("/settings?ok=removed#goal");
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

/** A video in the scrolling column started to play: mark it opened, as the watch page does. */
export async function markOpened(feedId: string, position: number) {
  const user = await requireUser();
  if (!/^[0-9a-f-]{36}$/i.test(feedId) || !Number.isInteger(position) || position < 0) return;
  const supabase = await createClient();
  const { data: feed } = await supabase.from("feeds").select("id").eq("id", feedId).eq("user_id", user.id).maybeSingle();
  if (!feed) return;
  await createAdminClient()
    .from("feed_items")
    .update({ opened_at: new Date().toISOString() })
    .eq("feed_id", feed.id)
    .eq("position", position)
    .is("opened_at", null);
}

/** "Follow this channel" on a channel page. Uses the same path as adding a channel by its link. */
export async function followChannel(formData: FormData) {
  await requireUser();
  const id = String(formData.get("channel_id") ?? "");
  const q = String(formData.get("q") ?? "").slice(0, 80);
  if (!/^UC[\w-]{22}$/.test(id)) redirect("/search");
  const [result] = await addChannels([id]);
  if (result?.ok) await channelsAdded();
  const params = new URLSearchParams();
  if (q) params.set("q", q);
  const from = backPath(formData.get("b"));
  if (from) params.set("b", from);
  params.set(result?.ok ? "ok" : "err", result?.ok ? "followed" : result?.stop ? "follow_limit" : "follow");
  redirect(`/c/${id}?${params.toString()}`);
}
