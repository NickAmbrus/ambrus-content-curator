import { renameHtml, renameLines, renameString } from "@/core/texts";
import { serverOverrides } from "@/lib/texts";
import { APP_URL, DONATE_URL } from "./env";
import { spokenDuration, type MonthReport } from "./report";

export interface DigestEmailItem {
  title: string;
  sourceTitle: string;
  /** YouTube's id of the video, for its thumbnail. */
  videoId: string;
  /** Where the video sits in the digest. The link opens it inside the app. */
  position: number;
}

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;

/** The lines of the monthly report, in words. Shared by the text and the HTML version. */
export function reportLines(report: MonthReport, monthName: string): string[] {
  const lines = [`Time in Curator in ${monthName}: ${spokenDuration(report.totalSeconds)}.`];
  if (report.usualHour != null) lines.push(`You most often start around ${hourLabel(report.usualHour)}.`);
  if (report.medianSeconds != null) lines.push(`A typical sitting lasts ${spokenDuration(report.medianSeconds)}.`);
  return lines;
}

/**
 * The digest email. From the top: one button into the digest, then this
 * month's use, and only below that the videos. Every link leads into the app,
 * never straight to YouTube, so the email does not become a second feed.
 */
export function digestEmail(input: {
  feedId: string;
  items: DigestEmailItem[];
  total: number;
  pages: number;
  report?: MonthReport | null;
  monthName?: string;
  unsubscribeUrl?: string | null;
}) {
  const url = `${APP_URL}/f/${input.feedId}`;
  const shown = input.items.slice(0, 12);
  const more = input.total - shown.length;
  const count = `${input.total} new ${input.total === 1 ? "video" : "videos"} on ${input.pages} ${input.pages === 1 ? "page" : "pages"}`;
  const subject = `Your digest: ${input.total} new ${input.total === 1 ? "video" : "videos"}`;
  const report = input.report ? reportLines(input.report, input.monthName ?? "this month") : [];
  const stop = input.unsubscribeUrl ?? `${APP_URL}/settings#email`;

  const text = [
    `Your digest is ready: ${count}.`,
    `Open it: ${url}`,
    "",
    ...(report.length ? ["Your month in Curator", ...report.map((l) => `- ${l}`), ""] : []),
    "In this digest",
    ...shown.map((i) => `- ${i.title} (${i.sourceTitle})`),
    more > 0 ? `...and ${more} more.` : "",
    "",
    DONATE_URL ? `Support this project: ${APP_URL}/support` : "",
    `Unsubscribe: ${stop}`,
  ]
    .filter((l, i, a) => !(l === "" && a[i - 1] === ""))
    .join("\n");

  const muted = "color:#6b6a65";
  const html = `<div style="font-family:system-ui,-apple-system,sans-serif;max-width:520px;margin:0 auto;padding:24px;color:#1d1d1b">
<p style="font-size:20px;font-weight:600;margin:0 0 4px">Your digest is ready</p>
<p style="font-size:14px;${muted};margin:0 0 20px">${count}.</p>
<p style="margin:0 0 36px"><a href="${url}" style="display:inline-block;background:#2f5d50;color:#ffffff;text-decoration:none;padding:14px 24px;border-radius:10px;font-weight:600">Open your digest</a></p>
${
  report.length
    ? `<div style="border:1px solid #e3e1da;border-radius:12px;padding:20px;margin:0 0 36px">
<p style="font-size:13px;${muted};text-transform:uppercase;letter-spacing:0.06em;margin:0 0 12px">Your month in Curator</p>
${report.map((l) => `<p style="font-size:16px;line-height:1.5;margin:0 0 8px">${esc(l)}</p>`).join("")}
</div>`
    : ""
}
<p style="font-size:13px;${muted};text-transform:uppercase;letter-spacing:0.06em;margin:0 0 12px">In this digest</p>
<table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse">${shown
    .map((i) => {
      const href = `${url}/${i.position}`;
      return `<tr>
<td style="padding:0 12px 14px 0;width:132px;vertical-align:top"><a href="${href}"><img src="https://i.ytimg.com/vi/${encodeURIComponent(i.videoId)}/mqdefault.jpg" width="132" height="74" alt="" style="display:block;border-radius:8px;border:0"></a></td>
<td style="padding:0 0 14px;vertical-align:top"><a href="${href}" style="color:#1d1d1b;text-decoration:none;font-size:15px;font-weight:600;line-height:1.35">${esc(i.title)}</a><br><span style="${muted};font-size:13px">${esc(i.sourceTitle)}</span></td>
</tr>`;
    })
    .join("")}</table>
${more > 0 ? `<p style="font-size:14px;${muted};margin:0 0 16px">...and ${more} more.</p>` : ""}
<p style="font-size:12px;${muted};margin:24px 0 0">Videos from YouTube. ${
    DONATE_URL ? `<a href="${APP_URL}/support" style="${muted}">Support this project</a> · ` : ""
  }<a href="${esc(stop)}" style="${muted}">Unsubscribe</a></p>
</div>`;
  return { subject, text, html };
}

/** Send one email through Resend. Returns a short status for the delivery log. */
export async function sendEmail(input: {
  to: string;
  subject: string;
  html: string;
  text: string;
  /** Extra mail headers, for example List-Unsubscribe. */
  headers?: Record<string, string>;
}): Promise<string> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  if (!key || !from) return "not_configured";
  // The owner's renamed texts apply to emails too.
  const renames = await serverOverrides();
  const subject = renameString(input.subject, renames);
  const html = renameHtml(input.html, renames);
  const text = renameLines(input.text, renames);
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${key}`, "content-type": "application/json" },
      body: JSON.stringify({ from, to: [input.to], subject, html, text, headers: input.headers }),
      signal: AbortSignal.timeout(10_000),
    });
    if (res.ok) return "sent";
    return res.status === 429 ? "rate_limited" : `error_${res.status}`;
  } catch {
    return "error_network";
  }
}
