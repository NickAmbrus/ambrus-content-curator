/**
 * Shows the digest the current rules would build, without storing anything.
 * It reads the live data with the keys in .env.local.
 *
 *   npm run preview                         the first person's digest with their own goal
 *   npm run preview -- --goal entertain     with another goal (all, learn, entertain, company, scroll, custom1, custom2)
 *   npm run preview -- --top 60             more rows (default 40)
 *   npm run preview -- --period 7           as if the digest came once a week
 *   npm run preview -- --email a@b.c        another person
 *   npm run preview -- --channels           the kind of every followed channel, and where it comes from
 *
 * To tune the order: change src/core/tuning.ts (numbers, topic lists) or src/core/modes.ts (goals), then run this again.
 */
import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { explainFeed } from "../src/core/feed";
import { isFeedMode, resolveRule } from "../src/core/modes";
import { autoChannelKind, channelKind, KIND_LABEL } from "../src/core/tuning";
import { gatherDigest } from "../src/lib/digest";

for (const line of readFileSync(new URL("../.env.local", import.meta.url), "utf8").split("\n")) {
  const m = /^([A-Z0-9_]+)=(.*)$/.exec(line.trim());
  if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
}
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? "") : undefined;
};
const cut = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1)}…` : s.padEnd(n));

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be in .env.local");
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const admin = createClient(url, key, { auth: { persistSession: false } }) as any;

  let userId: string | undefined;
  const email = arg("email");
  if (email) {
    const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
    userId = data?.users.find((u: { email?: string }) => u.email === email)?.id;
    if (!userId) throw new Error(`No account with the email ${email}`);
  }
  const query = admin.from("profiles").select("*").order("created_at").limit(1);
  const { data: profiles, error } = await (userId ? query.eq("user_id", userId) : query);
  if (error || !profiles?.[0]) throw new Error(`No profile found: ${error?.message ?? "none"}`);
  const profile = profiles[0];

  if (process.argv.includes("--channels")) {
    const { data: follows } = await admin.from("follows").select("kind, sources(id, title, topics)").eq("user_id", profile.user_id);
    const { data: rows } = await admin.rpc("digest_candidates", { p_user: profile.user_id, p_since: new Date().toISOString() });
    const main = new Map<string, number | null>((rows ?? []).map((r: { source_id: string; main_category: number | null }) => [r.source_id, r.main_category]));
    const lines = (follows ?? []).map((f: { kind: string | null; sources: { id: string; title: string; topics: string[] | null } }) => {
      const cat = main.get(f.sources.id) ?? null;
      const auto = autoChannelKind(f.sources.topics, cat);
      const kind = channelKind({ chosen: f.kind, topics: f.sources.topics, mainCategory: cat });
      return `${cut(f.sources.title, 34)} ${cut(KIND_LABEL[kind], 14)} ${cut(f.kind ? `set by hand (automatic: ${KIND_LABEL[auto]})` : "automatic", 34)} ${(f.sources.topics ?? []).join(", ") || "no topics"}${cat != null ? ` | category ${cat}` : ""}`;
    });
    console.log(lines.sort().join("\n"));
    return;
  }

  const now = new Date();
  const { candidates, options } = await gatherDigest(admin, profile, now);
  const goal = arg("goal");
  if (goal !== undefined) {
    if (!isFeedMode(goal)) throw new Error(`Unknown goal "${goal}"`);
    options.rule = resolveRule(goal, profile.custom_modes);
  }
  const period = Number(arg("period"));
  if (Number.isFinite(period) && period >= 1) options.periodDays = period;
  const top = Number(arg("top")) || 40;

  const ids = [...new Set(candidates.map((c) => c.sourceId))];
  const titles = new Map<string, string>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await admin.from("sources").select("id, title").in("id", ids.slice(i, i + 200));
    for (const s of data ?? []) titles.set(s.id, s.title);
  }
  const byId = new Map(candidates.map((c) => [c.id, c]));
  const feed = explainFeed(candidates, options);
  const counts: Record<string, number> = {};
  for (const e of feed) counts[e.group ?? "suggested"] = (counts[e.group ?? "suggested"] ?? 0) + 1;

  console.log(`Goal: ${options.rule?.label}. ${options.rule?.description}`);
  console.log(`Days between digests: ${options.periodDays}. Videos that could go in: ${candidates.length}. In the digest: ${feed.length} (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(", ")}).`);
  console.log("");
  console.log(["#", "pg", cut("group", 9), cut("age", 6), cut("len", 5), cut("kind", 9), cut("opens", 5), cut("channel", 24), "title"].join("  "));
  feed.slice(0, top).forEach((e, i) => {
    const c = byId.get(e.id);
    if (!c) return;
    const hours = (now.getTime() - Date.parse(c.publishedAt)) / 3_600_000;
    const age = hours < 48 ? `${Math.round(hours)}h` : `${Math.round(hours / 24)}d`;
    const len = c.durationSeconds == null ? "?" : `${Math.round(c.durationSeconds / 60)}m`;
    console.log(
      [String(i + 1).padStart(2), String(e.page).padStart(2), cut(e.group ?? e.reason, 9), cut(age + (c.seen === "shown" ? "*" : ""), 6), cut(len, 5), cut(c.channelKind ?? "", 9), cut(String(c.channelOpens ?? 0), 5), cut(titles.get(c.sourceId) ?? "", 24), cut(c.title ?? "", 60)].join("  "),
    );
  });
  console.log("\n* was in an earlier digest and not opened. opens: videos of that channel the reader opened lately.");
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
