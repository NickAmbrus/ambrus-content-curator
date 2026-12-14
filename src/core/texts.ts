/**
 * Renamed texts. The owner can rename any text of the site in edit mode.
 * A rename is stored as "original text" -> "new text" and applied in the browser
 * to every text that reads exactly like the original.
 */
export type TextOverrides = Record<string, string>;

export const TEXT_MAX = 600;
export const TEXT_OVERRIDES_MAX = 500;

/** Texts are compared without the spaces and line breaks around and inside them. */
export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

const NUMBER = /\d+(?:[.,:]\d+)*/g;

/** Does the text hold a number that can change, such as a count or a time? */
export function hasNumbers(value: string): boolean {
  return /\d/.test(value);
}

/**
 * The text with its numbers swapped for {1}, {2} and so on, plus the numbers themselves.
 * "The 12 newest videos" becomes "The {1} newest videos", so one rename covers every count.
 */
export function numberPattern(value: string): { key: string; numbers: string[] } {
  const numbers: string[] = [];
  const key = normalizeText(value).replace(NUMBER, (n) => {
    numbers.push(n);
    return `{${numbers.length}}`;
  });
  return { key, numbers };
}

function lookup(key: string, overrides: TextOverrides): string | null {
  if (!key || !Object.hasOwn(overrides, key)) return null;
  const next = overrides[key];
  return typeof next === "string" && next && next !== key ? next : null;
}

/** The renamed wording of one whole text, without its outer spacing, or null when it has no rename. */
export function renameOf(text: string, overrides: TextOverrides): { key: string; value: string } | null {
  const exact = normalizeText(text);
  const direct = lookup(exact, overrides);
  if (direct !== null) return { key: exact, value: direct };
  if (!hasNumbers(exact)) return null;
  const { key, numbers } = numberPattern(exact);
  const pattern = lookup(key, overrides);
  if (pattern === null) return null;
  return { key, value: pattern.replace(/\{(\d+)\}/g, (whole, i) => numbers[Number(i) - 1] ?? whole) };
}

/** What a text should show: the renamed text with the original's outer spacing, or null when it has no rename. */
export function renamed(current: string, overrides: TextOverrides): string | null {
  const hit = renameOf(current, overrides);
  if (!hit) return null;
  const lead = /^\s/.test(current) ? " " : "";
  const trail = /\s$/.test(current) ? " " : "";
  return `${lead}${hit.value}${trail}`;
}

/** A whole string with its rename applied, for texts outside the page: notifications and email subjects. */
export function renameString(text: string, overrides: TextOverrides): string {
  return renameOf(text, overrides)?.value ?? text;
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const decode = (v: string) => v.replace(/&(?:amp|lt|gt|quot|#39);/g, (m) => ENTITIES[m]);
const encode = (v: string) => v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Apply renames to every text between the tags of an HTML document. Used for emails. */
export function renameHtml(html: string, overrides: TextOverrides): string {
  if (Object.keys(overrides).length === 0) return html;
  return html.replace(/>([^<>]+)</g, (whole, text: string) => {
    const next = renamed(decode(text), overrides);
    return next === null ? whole : `>${encode(next)}<`;
  });
}

/** Apply renames line by line. Used for the plain-text copy of emails. */
export function renameLines(text: string, overrides: TextOverrides): string {
  if (Object.keys(overrides).length === 0) return text;
  return text
    .split("\n")
    .map((line) => renamed(line, overrides)?.trim() ?? line)
    .join("\n");
}

/** Keep only well-formed renames. Used on everything that comes from the database or the browser. */
export function cleanOverrides(input: unknown): TextOverrides {
  const out: TextOverrides = {};
  if (!input || typeof input !== "object" || Array.isArray(input)) return out;
  for (const [rawKey, rawValue] of Object.entries(input as Record<string, unknown>)) {
    if (typeof rawValue !== "string") continue;
    const key = normalizeText(rawKey);
    const value = normalizeText(rawValue);
    if (!key || !value || key === value || key.length > TEXT_MAX || value.length > TEXT_MAX) continue;
    out[key] = value;
    if (Object.keys(out).length >= TEXT_OVERRIDES_MAX) break;
  }
  return out;
}

/** One rename added, changed or taken back. An empty new text, or the original itself, takes the rename back. */
export function withRename(overrides: TextOverrides, original: string, replacement: string): TextOverrides | { error: string } {
  const key = normalizeText(original);
  const value = normalizeText(replacement);
  if (!key) return { error: "There is no text to rename." };
  if (key.length > TEXT_MAX || value.length > TEXT_MAX) return { error: `A text can be ${TEXT_MAX} characters at most.` };
  const next = { ...overrides };
  if (!value || value === key) delete next[key];
  else next[key] = value;
  if (Object.keys(next).length > TEXT_OVERRIDES_MAX) return { error: `${TEXT_OVERRIDES_MAX} renamed texts is the limit. Take one back first.` };
  return next;
}
