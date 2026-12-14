/**
 * Feed goals. A goal is a fixed rule the reader picks and can read in full.
 * Nothing here measures popularity: a goal only decides
 * which lengths, kinds of video and kinds of channel go in, and which come first.
 * The order inside a digest (newest uploads first, channels taking turns, the reader's own opens) is set in tuning.ts.
 *
 * Five goals are built in. Two more ("custom1", "custom2") are written by the
 * reader: a name, a length range, words to look for in titles and words to
 * leave out. They are plain rules as well, so no outside service reads them.
 */

import type { ChannelKind } from "./tuning";

export const BUILT_IN_MODES = ["all", "learn", "entertain", "company", "scroll"] as const;
export const CUSTOM_MODES = ["custom1", "custom2"] as const;
export const FEED_MODES = [...BUILT_IN_MODES, ...CUSTOM_MODES] as const;
export type BuiltInMode = (typeof BUILT_IN_MODES)[number];
export type CustomMode = (typeof CUSTOM_MODES)[number];
export type FeedMode = (typeof FEED_MODES)[number];

export function isFeedMode(value: unknown): value is FeedMode {
  return typeof value === "string" && (FEED_MODES as readonly string[]).includes(value);
}
export function isCustomMode(value: unknown): value is CustomMode {
  return typeof value === "string" && (CUSTOM_MODES as readonly string[]).includes(value);
}

export interface ModeRule {
  label: string;
  /** One plain sentence shown under the label. It states the whole rule. */
  description: string;
  /** Videos shorter than this are left out. Videos of unknown length are left out too. */
  minSeconds?: number;
  /** Videos longer than this are left out. Videos of unknown length are left out too. */
  maxSeconds?: number;
  /** "setting" follows the Hide Shorts switch, "never" leaves Shorts out, "only" keeps nothing else. */
  shorts: "setting" | "never" | "only";
  /** Followed channels of another kind are left out. A channel of the kind "both" always fits. */
  kinds?: readonly ChannelKind[];
  /** YouTube category numbers a suggestion must carry. Followed channels go by their kind instead. */
  prefer?: readonly number[];
  /** Videos with one of these words in the title come first. Lower case. */
  firstWords?: readonly string[];
  /** Videos with one of these words in the title are left out. Lower case. */
  skipWords?: readonly string[];
  /** "as-set" follows the Suggestions setting, "none" shows followed channels only. */
  suggestions: "as-set" | "none";
}

// YouTube's category numbers: 1 Film, 2 Autos, 10 Music, 15 Pets, 17 Sports, 19 Travel, 20 Gaming,
// 22 People and blogs, 23 Comedy, 24 Entertainment, 25 News, 26 How-to, 27 Education, 28 Science and technology.
export const MODE_RULES: Record<BuiltInMode, ModeRule> = {
  all: {
    label: "Everything new",
    description: "New videos from all your channels. Uploads since your last digest come first. The days before follow, starting with the channels you open most.",
    shorts: "setting",
    suggestions: "as-set",
  },
  learn: {
    label: "Teach me",
    description: "Videos of 8 minutes or more from your learning channels.",
    minSeconds: 8 * 60,
    shorts: "never",
    kinds: ["learn"],
    prefer: [27, 28, 26, 25],
    suggestions: "as-set",
  },
  entertain: {
    label: "Entertain me",
    description: "Videos of 3 minutes or more from your entertainment channels.",
    minSeconds: 3 * 60,
    shorts: "never",
    kinds: ["entertain"],
    prefer: [24, 23, 1, 20, 17, 19, 15, 10],
    suggestions: "as-set",
  },
  company: {
    label: "Keep me company",
    description: "Videos of 10 minutes or more, from your channels only. Good with a meal.",
    minSeconds: 10 * 60,
    shorts: "never",
    suggestions: "none",
  },
  scroll: {
    label: "Quick scroll",
    description: "Shorts only, from your channels only. It still comes in pages and it still ends.",
    shorts: "only",
    suggestions: "none",
  },
};

/**
 * The last choice in the goal row. It changes nothing about the digest:
 * it opens Search, where the reader types a creator's name and opens the channel.
 */
export const CREATOR_GOAL = {
  label: "Check on a specific creator",
  description: "Opens Search. Type the creator's name and open the channel.",
  href: "/search?creator=1",
} as const;

/** A goal the reader wrote. Stored in the profile as plain data. */
export interface CustomGoal {
  name: string;
  /** Shortest and longest video in minutes. Null means no bound. */
  minMinutes: number | null;
  maxMinutes: number | null;
  shorts: "setting" | "never" | "only";
  firstWords: string[];
  skipWords: string[];
  suggestions: boolean;
}

export const CUSTOM_LABEL: Record<CustomMode, string> = { custom1: "Custom 1", custom2: "Custom 2" };

function cleanWords(raw: unknown): string[] {
  const list = Array.isArray(raw) ? raw : typeof raw === "string" ? raw.split(/[,\n]/) : [];
  const out: string[] = [];
  for (const w of list) {
    const s = String(w).trim().toLowerCase().slice(0, 40);
    if (s.length >= 2 && !out.includes(s)) out.push(s);
    if (out.length >= 12) break;
  }
  return out;
}

function minutes(raw: unknown): number | null {
  const n = typeof raw === "number" ? raw : typeof raw === "string" && raw.trim() !== "" ? Number(raw) : NaN;
  return Number.isFinite(n) && n >= 1 && n <= 600 ? Math.floor(n) : null;
}

/** Accepts stored data or form values. Returns null when there is no usable goal in it. */
export function parseCustomGoal(raw: unknown): CustomGoal | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const name = String(r.name ?? "").trim().replace(/\s+/g, " ").slice(0, 24);
  if (!name) return null;
  let min = minutes(r.minMinutes);
  let max = minutes(r.maxMinutes);
  if (min != null && max != null && min > max) [min, max] = [max, min];
  const shorts = r.shorts === "never" || r.shorts === "only" ? r.shorts : "setting";
  return {
    name,
    minMinutes: min,
    maxMinutes: max,
    shorts,
    firstWords: cleanWords(r.firstWords),
    skipWords: cleanWords(r.skipWords),
    suggestions: r.suggestions === true || r.suggestions === "on",
  };
}

export function readCustomGoals(stored: unknown): Partial<Record<CustomMode, CustomGoal>> {
  const out: Partial<Record<CustomMode, CustomGoal>> = {};
  if (!stored || typeof stored !== "object") return out;
  for (const key of CUSTOM_MODES) {
    const goal = parseCustomGoal((stored as Record<string, unknown>)[key]);
    if (goal) out[key] = goal;
  }
  return out;
}

const quote = (words: readonly string[]) => words.map((w) => `"${w}"`).join(", ");

/** The whole rule of a custom goal as plain sentences. */
export function describeCustomGoal(goal: CustomGoal): string {
  const parts: string[] = [];
  if (goal.shorts === "only") parts.push("Shorts only.");
  else if (goal.minMinutes != null && goal.maxMinutes != null) parts.push(`Videos of ${goal.minMinutes} to ${goal.maxMinutes} minutes.`);
  else if (goal.minMinutes != null) parts.push(`Videos of ${goal.minMinutes} minutes or more.`);
  else if (goal.maxMinutes != null) parts.push(`Videos of ${goal.maxMinutes} minutes or less.`);
  else parts.push("Videos of any length.");
  if (goal.shorts === "never") parts.push("No Shorts.");
  if (goal.firstWords.length) parts.push(`First: titles with ${quote(goal.firstWords)}.`);
  if (goal.skipWords.length) parts.push(`Left out: titles with ${quote(goal.skipWords)}.`);
  parts.push(goal.suggestions ? "With suggestions." : "From your channels only.");
  return parts.join(" ");
}

export function customRule(goal: CustomGoal): ModeRule {
  return {
    label: goal.name,
    description: describeCustomGoal(goal),
    minSeconds: goal.shorts === "only" || goal.minMinutes == null ? undefined : goal.minMinutes * 60,
    maxSeconds: goal.shorts === "only" || goal.maxMinutes == null ? undefined : goal.maxMinutes * 60,
    shorts: goal.shorts,
    firstWords: goal.firstWords,
    skipWords: goal.skipWords,
    suggestions: goal.suggestions ? "as-set" : "none",
  };
}

/** The rule a digest is built with. A custom goal that was never written falls back to "Everything new". */
export function resolveRule(mode: unknown, storedCustom: unknown): ModeRule {
  if (isCustomMode(mode)) {
    const goal = readCustomGoals(storedCustom)[mode];
    return goal ? customRule(goal) : MODE_RULES.all;
  }
  return isFeedMode(mode) ? MODE_RULES[mode as BuiltInMode] : MODE_RULES.all;
}

export interface GoalChoice {
  mode: FeedMode;
  label: string;
  description: string;
  /** False for a custom goal that has not been written yet. */
  ready: boolean;
  hidden: boolean;
}

/** Every goal with its label, in display order, for Settings and for the bar above the digests. */
export function goalChoices(storedCustom: unknown, hidden: readonly string[] = []): GoalChoice[] {
  const custom = readCustomGoals(storedCustom);
  return FEED_MODES.map((mode) => {
    if (isCustomMode(mode)) {
      const goal = custom[mode];
      return {
        mode,
        label: goal ? goal.name : CUSTOM_LABEL[mode],
        description: goal ? describeCustomGoal(goal) : "Not set up yet. Write your own rule.",
        ready: Boolean(goal),
        hidden: hidden.includes(mode),
      };
    }
    const rule = MODE_RULES[mode];
    return { mode, label: rule.label, description: rule.description, ready: true, hidden: hidden.includes(mode) };
  });
}
