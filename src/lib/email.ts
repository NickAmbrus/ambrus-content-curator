import { APP_URL } from "./env";

export interface DigestEmailItem {
  title: string;
  sourceTitle: string;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * The digest email. It lists titles and links to the digest inside the app,
 * never straight to YouTube, so the email does not become a second feed.
 */
export function digestEmail(input: { feedId: string; items: DigestEmailItem[]; total: number; pages: number }) {
  const url = `${APP_URL}/f/${input.feedId}`;
  const shown = input.items.slice(0, 8);
  const more = input.total - shown.length;
  const subject = `Your digest: ${input.total} new ${input.total === 1 ? "video" : "videos"}`;
  const text = [
    `Your digest is ready: ${input.total} new ${input.total === 1 ? "video" : "videos"} on ${input.pages} ${input.pages === 1 ? "page" : "pages"}.`,
    "",
    ...shown.map((i) => `- ${i.title} (${i.sourceTitle})`),
    more > 0 ? `...and ${more} more.` : "",
    "",
    `Open it: ${url}`,
    "",
    `Change or stop these emails: ${APP_URL}/settings`,
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n");
  const html = `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1d1d1b">
<p style="font-size:18px;font-weight:600;margin:0 0 4px">Your digest is ready</p>
<p style="font-size:14px;color:#6b6a65;margin:0 0 16px">${input.total} new ${input.total === 1 ? "video" : "videos"} on ${input.pages} ${input.pages === 1 ? "page" : "pages"}. Then it ends.</p>
<ul style="padding-left:18px;margin:0 0 16px">${shown
    .map((i) => `<li style="margin:0 0 8px;font-size:15px">${esc(i.title)}<br><span style="color:#6b6a65;font-size:13px">${esc(i.sourceTitle)}</span></li>`)
    .join("")}</ul>
${more > 0 ? `<p style="font-size:14px;color:#6b6a65;margin:0 0 16px">...and ${more} more.</p>` : ""}
<p style="margin:0 0 24px"><a href="${url}" style="display:inline-block;background:#2f5d50;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:10px;font-weight:600">Open your digest</a></p>
<p style="font-size:12px;color:#6b6a65;margin:0">You get this because email digests are switched on. <a href="${APP_URL}/settings" style="color:#6b6a65">Change or stop these emails</a>.</p>
</div>`;
  return { subject, text, html };
}

/** Send one email through Resend. Returns a short status for the delivery log. */
export async function sendEmail(input: { to: string; subject: string; html: string; text: string }): Promise<string> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return "not_configured";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [input.to], subject: input.subject, html: input.html, text: input.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return "sent";
    return res.status === 429 ? "rate_limited" : `error_${res.status}`;
  } catch {
    return "error_network";
  }
}
