import { createHmac, timingSafeEqual } from "node:crypto";
import { APP_URL } from "./env";

/**
 * Unsubscribe links work without signing in. The link carries the account id
 * and a signature only this server can make, so nobody can switch off
 * somebody else's emails by guessing an address.
 */
function sign(userId: string): string | null {
  const key = process.env.CRON_SECRET;
  if (!key) return null;
  return createHmac("sha256", `unsubscribe:${key}`).update(userId).digest("hex").slice(0, 40);
}

export function unsubscribeToken(userId: string): string | null {
  return sign(userId);
}

export function checkUnsubscribe(userId: string, token: string): boolean {
  if (!/^[0-9a-f-]{36}$/i.test(userId) || !/^[0-9a-f]{40}$/.test(token)) return false;
  const good = sign(userId);
  return good != null && timingSafeEqual(Buffer.from(good), Buffer.from(token));
}

/** The page a person opens, and the address mail programs call for one-press unsubscribe. */
export function unsubscribeLinks(userId: string): { page: string; oneClick: string } | null {
  const t = sign(userId);
  if (!t) return null;
  const q = `u=${userId}&t=${t}`;
  return { page: `${APP_URL}/unsubscribe?${q}`, oneClick: `${APP_URL}/api/unsubscribe?${q}` };
}
