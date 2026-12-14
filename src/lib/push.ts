import { renameString } from "@/core/texts";
import { serverOverrides } from "@/lib/texts";
import { sendNotification, setVapidDetails } from "web-push";
import { APP_URL } from "./env";
import type { Db } from "./supabase/server";

export interface PushPayload {
  title: string;
  body: string;
  /** Path inside the app that opens when the notification is tapped. */
  url: string;
  tag?: string;
}

let configured: boolean | null = null;
function configure(): boolean {
  if (configured != null) return configured;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  if (!pub || !priv) return (configured = false);
  setVapidDetails(process.env.VAPID_SUBJECT ?? APP_URL, pub, priv);
  return (configured = true);
}

/**
 * Send a notification to every device a person registered.
 * Devices that the push service reports as gone are removed.
 * Returns how many devices accepted it.
 */
export async function sendPushToUser(admin: Db, userId: string, payload: PushPayload): Promise<number> {
  if (!configure()) return 0;
  const { data: subs } = await admin.from("push_subscriptions").select("*").eq("user_id", userId);
  // The owner's renamed texts apply to notifications too.
  const renames = await serverOverrides();
  const message = JSON.stringify({ ...payload, title: renameString(payload.title, renames), body: renameString(payload.body, renames) });
  let ok = 0;
  for (const s of subs ?? []) {
    try {
      await sendNotification(
        { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } },
        message,
        { TTL: 3 * 60 * 60, urgency: "normal", timeout: 8000 },
      );
      ok++;
      await admin.from("push_subscriptions").update({ last_ok_at: new Date().toISOString(), fail_count: 0 }).eq("id", s.id);
    } catch (err) {
      const status = (err as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await admin.from("push_subscriptions").delete().eq("id", s.id);
      } else {
        await admin.from("push_subscriptions").update({ fail_count: s.fail_count + 1 }).eq("id", s.id);
      }
    }
  }
  return ok;
}
