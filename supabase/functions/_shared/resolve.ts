// The work behind "add a channel": find or create the source, then follow it.
// Nothing runs at import time. The caller has already checked who is asking.
import { type Admin, capFrom, getConfig, reserveQuota } from "./admin.ts";
import { upsertChannels } from "./catalog.ts";
import { type ChannelInput, escapeLike, parseChannelInput } from "./channel_input.ts";
import { MINUTE_MS } from "./schedule.ts";
import { channelFacts } from "./video.ts";
import { describeError, YouTubeApiError, ytGet } from "./youtube_api.ts";

const SOURCE_COLS = "id, title, handle, thumbnail_url, last_fetched_at, next_fetch_at";

export const TEXT = {
  signIn: "Please sign in again and retry.",
  tooMany: "You have added a lot of channels in a short time. Please try again in an hour.",
  notFound: "We could not find a YouTube channel for that. Check the link and try again.",
  videoNotFound: "We could not find that video. It may be private or deleted. Paste the channel's link instead.",
  quota: "Today's limit for looking up new channels has been reached. Please try again tomorrow.",
  youtubeDown: "YouTube did not answer just now. Please try again in a few minutes.",
  failed: "Something went wrong on our side. Please try again in a few minutes.",
};

interface SourceRow {
  id: string;
  title: string;
  handle: string | null;
  thumbnail_url: string | null;
  last_fetched_at: string | null;
  next_fetch_at: string;
}

/** An answer the person can read, with the HTTP status that fits it. */
class Reply extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function findKnown(admin: Admin, input: ChannelInput): Promise<SourceRow | null> {
  let query = admin.from("sources").select(SOURCE_COLS).eq("kind", "youtube_channel");
  if (input.kind === "channel_id") query = query.eq("external_id", input.channelId);
  else if (input.kind === "handle") query = query.ilike("handle", escapeLike(input.handle));
  else return null;
  const { data, error } = await query.limit(1).maybeSingle();
  if (error) throw new Error(`sources lookup: ${error.message}`);
  return data as SourceRow | null;
}

async function spend(admin: Admin): Promise<void> {
  const cap = capFrom(await getConfig(admin, ["general_daily_cap"]), "general_daily_cap", 1500);
  if (!(await reserveQuota(admin, "general", 1, cap))) throw new Reply(503, TEXT.quota);
}

async function youtube(resource: "videos" | "channels", params: Record<string, string>) {
  try {
    return await ytGet(resource, params, Deno.env.get("YOUTUBE_API_KEY"));
  } catch (e) {
    console.error(`resolve-channel: ${describeError(e)}`);
    if (e instanceof YouTubeApiError && e.reason === "quotaExceeded") throw new Reply(503, TEXT.quota);
    throw new Reply(502, TEXT.youtubeDown);
  }
}

/** Find or create the source for the parsed input. */
async function resolve(admin: Admin, input: Exclude<ChannelInput, { kind: "invalid" }>): Promise<SourceRow> {
  let target = input;

  if (target.kind === "video") {
    // A video we already hold tells us its channel for free.
    const held = await admin.from("items").select(`sources(${SOURCE_COLS})`)
      .eq("external_id", target.videoId).limit(1).maybeSingle();
    if (held.error) throw new Error(`items lookup: ${held.error.message}`);
    const heldSource = (held.data as { sources: SourceRow | SourceRow[] | null } | null)?.sources;
    const row = Array.isArray(heldSource) ? heldSource[0] : heldSource;
    if (row) return row;

    await spend(admin);
    const body = await youtube("videos", { part: "snippet", id: target.videoId });
    const channelId = body.items?.[0]?.snippet?.channelId;
    if (typeof channelId !== "string" || !channelId) throw new Reply(404, TEXT.videoNotFound);
    target = { kind: "channel_id", channelId };
  }

  const known = await findKnown(admin, target);
  if (known) return known;

  await spend(admin);
  const params: Record<string, string> = { part: "snippet,contentDetails" };
  if (target.kind === "channel_id") params.id = target.channelId;
  else if (target.kind === "handle") params.forHandle = target.handle;
  else if (target.kind === "username") params.forUsername = target.username;
  const body = await youtube("channels", params);
  const facts = channelFacts(body.items?.[0]);
  if (!facts) throw new Reply(404, TEXT.notFound);

  const now = new Date().toISOString();
  await upsertChannels(admin, [facts], { next_fetch_at: now });
  const { data, error } = await admin.from("sources").select(SOURCE_COLS)
    .eq("kind", "youtube_channel").eq("external_id", facts.external_id).single();
  if (error) throw new Error(`sources read: ${error.message}`);
  return data as SourceRow;
}

async function follow(admin: Admin, userId: string, source: SourceRow): Promise<void> {
  const existing = await admin.from("follows").select("source_id")
    .eq("user_id", userId).eq("source_id", source.id).maybeSingle();
  if (existing.error) throw new Error(`follows lookup: ${existing.error.message}`);
  if (existing.data) return; // already following

  const { error } = await admin.from("follows").insert({ user_id: userId, source_id: source.id });
  if (error) {
    if (error.code === "23505") return; // added by a parallel request
    if (error.code === "P0001") throw new Reply(409, error.message); // "You can follow up to 150 channels."
    throw new Error(`follows insert: ${error.message}`);
  }

  // Make sure the first videos show up within two minutes.
  const fetched = source.last_fetched_at ? Date.parse(source.last_fetched_at) : 0;
  const nowMs = Date.now();
  if (Date.parse(source.next_fetch_at) > nowMs && nowMs - fetched > 30 * MINUTE_MS) {
    await admin.from("sources").update({ next_fetch_at: new Date(nowMs).toISOString() }).eq("id", source.id);
  }
}

export interface ResolveResult {
  status: number;
  body:
    | { ok: true; source: { id: string; title: string; handle: string | null; thumbnail_url: string | null } }
    | { ok: false; error: string };
}

/** Rate limit, understand the input, find or create the channel, follow it. Never throws. */
export async function resolveAndFollow(admin: Admin, userId: string, rawInput: unknown): Promise<ResolveResult> {
  const fail = (status: number, error: string): ResolveResult => ({ status, body: { ok: false, error } });
  try {
    const limit = await admin.rpc("hit_rate_limit", {
      p_key: `resolve:${userId}`,
      p_window_seconds: 3600,
      // Enough for a whole pasted subscription list (a person can follow 150 channels).
      p_max: 200,
    });
    if (limit.error) throw new Error(`hit_rate_limit: ${limit.error.message}`);
    if (limit.data !== true) return fail(429, TEXT.tooMany);

    const input = parseChannelInput(rawInput);
    if (input.kind === "invalid") return fail(400, input.message);

    const source = await resolve(admin, input);
    await follow(admin, userId, source);
    return {
      status: 200,
      body: {
        ok: true,
        source: { id: source.id, title: source.title, handle: source.handle, thumbnail_url: source.thumbnail_url },
      },
    };
  } catch (e) {
    if (e instanceof Reply) return fail(e.status, e.message);
    console.error(`resolve-channel failed: ${describeError(e)}`);
    return fail(500, TEXT.failed);
  }
}
