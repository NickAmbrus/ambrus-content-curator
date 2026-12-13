/**
 * Feed goals. A goal is a fixed rule the reader picks and can read in full.
 * Nothing here predicts interest or measures popularity: a goal only decides
 * which lengths and kinds of video go in, and which come first.
 */

export const FEED_MODES = ["all", "learn", "entertain", "company", "scroll"] as const;
export type FeedMode = (typeof FEED_MODES)[number];

export function isFeedMode(value: unknown): value is FeedMode {
  return typeof value === "string" && (FEED_MODES as readonly string[]).includes(value);
}

export interface ModeRule {
  label: string;
  /** One plain sentence shown under the label. It states the whole rule. */
  description: string;
  /** Videos shorter than this are left out. Videos of unknown length are left out too. */
  minSeconds?: number;
  /** "setting" follows the Hide Shorts switch, "never" leaves Shorts out, "only" keeps nothing else. */
  shorts: "setting" | "never" | "only";
  /** YouTube category numbers that come first. For suggestions these are the only ones allowed. */
  prefer?: readonly number[];
  /** "as-set" follows the Suggestions setting, "none" shows followed channels only. */
  suggestions: "as-set" | "none";
}

// YouTube's category numbers: 1 Film, 2 Autos, 10 Music, 15 Pets, 17 Sports, 19 Travel, 20 Gaming,
// 22 People and blogs, 23 Comedy, 24 Entertainment, 25 News, 26 How-to, 27 Education, 28 Science and technology.
export const MODE_RULES: Record<FeedMode, ModeRule> = {
  all: {
    label: "Everything new",
    description: "Every new video from your channels, newest first.",
    shorts: "setting",
    suggestions: "as-set",
  },
  learn: {
    label: "Teach me",
    description: "Videos of 8 minutes or more. Education, science and how-to come first.",
    minSeconds: 8 * 60,
    shorts: "never",
    prefer: [27, 28, 26, 25],
    suggestions: "as-set",
  },
  entertain: {
    label: "Entertain me",
    description: "Videos of 3 minutes or more. Entertainment, comedy, film, games and sport come first.",
    minSeconds: 3 * 60,
    shorts: "never",
    prefer: [24, 23, 1, 20, 17, 19, 15, 10],
    suggestions: "as-set",
  },
  company: {
    label: "Keep me company",
    description: "Podcasts and long talks of 20 minutes or more, from your channels only. Good with a meal.",
    minSeconds: 20 * 60,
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
