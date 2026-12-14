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

/** What a text should show: the renamed text with the original's outer spacing, or null when it has no rename. */
export function renamed(current: string, overrides: TextOverrides): string | null {
  const key = normalizeText(current);
  if (!key || !Object.hasOwn(overrides, key)) return null;
  const next = overrides[key];
  if (typeof next !== "string" || !next || next === key) return null;
  const lead = /^\s*/.exec(current)?.[0] ?? "";
  const trail = /\s*$/.exec(current)?.[0] ?? "";
  return `${lead ? " " : ""}${next}${trail ? " " : ""}`;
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
