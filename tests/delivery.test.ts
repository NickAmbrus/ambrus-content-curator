import { summarizeMonth } from "@/lib/report";
import { checkUnsubscribe, unsubscribeToken } from "@/lib/unsubscribe";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { periodDaysFrom, periodMs, recentMs, TUNING } from "@/core/tuning";
import { digestEmail } from "@/lib/email";
import { describeWhen, feedLabel } from "@/lib/feeds";
import { isAuthorizedJob } from "@/lib/jobs";

const DAY = 24 * 3600_000;
const now = new Date("2026-12-12T12:00:00Z");

describe("how far back a digest looks", () => {
  it("takes the days between two digests from the weekdays set", () => {
    expect(periodDaysFrom([[1, 2, 3, 4, 5, 6, 7]])).toBe(1);
    expect(periodDaysFrom([[1], [1]])).toBe(7);
    expect(periodDaysFrom([[1, 4]])).toBe(4);
    expect(periodDaysFrom([[1, 3, 5], [2]])).toBe(2);
    expect(periodDaysFrom([])).toBe(1);
  });
  it("a daily digest has a day as its period and three days before it", () => {
    expect(periodMs(1)).toBe(DAY + TUNING.periodSlackHours * 3600_000);
    expect(recentMs(1)).toBe(3 * DAY);
  });
  it("a weekly digest has a week as its period and two weeks at most before it", () => {
    expect(periodMs(7)).toBe(7 * DAY + TUNING.periodSlackHours * 3600_000);
    expect(recentMs(7)).toBe(14 * DAY);
  });
});

describe("digest email", () => {
  const items = Array.from({ length: 15 }, (_, i) => ({ title: `Video <${i}> & more`, sourceTitle: "A \"channel\"", videoId: `vid${i}`, position: i }));
  const report = { totalSeconds: 3 * 3600 + 20 * 60, sittings: 9, usualHour: 19, medianSeconds: 14 * 60 };
  const mail = digestEmail({ feedId: "abc", items, total: 15, pages: 3, report, monthName: "December", unsubscribeUrl: "https://example.org/unsubscribe?u=1&t=2" });

  it("links every video into the app and never to YouTube", () => {
    expect(mail.html).toContain("/f/abc/0");
    expect(mail.html).toContain("/f/abc/11");
    expect(mail.text).toContain("/f/abc");
    expect(mail.html).not.toContain("youtube.com");
  });
  it("escapes titles", () => {
    expect(mail.html).toContain("Video &lt;0&gt; &amp; more");
    expect(mail.html).not.toContain("<0>");
  });
  it("shows a thumbnail for at most twelve videos and says how many more there are", () => {
    expect((mail.html.match(/<img /g) ?? []).length).toBe(12);
    expect(mail.html).toContain("i.ytimg.com/vi/vid0/");
    expect(mail.text).toContain("...and 3 more.");
    expect(mail.subject).toBe("Your digest: 15 new videos");
  });
  it("puts the button first, then the month, then the videos", () => {
    const button = mail.html.indexOf("Open your digest");
    const month = mail.html.indexOf("Your month in Curator");
    const list = mail.html.indexOf("In this digest");
    expect(button).toBeGreaterThan(0);
    expect(month).toBeGreaterThan(button);
    expect(list).toBeGreaterThan(month);
    expect(mail.html).toContain("Time in Curator in December: 3 hours 20 minutes.");
    expect(mail.html).toContain("You most often start around 19:00.");
    expect(mail.html).toContain("A typical sitting lasts 14 minutes.");
  });
  it("handles a single video and a month without enough sittings", () => {
    const one = digestEmail({ feedId: "x", items: items.slice(0, 1), total: 1, pages: 1, report: { totalSeconds: 20, sittings: 1, usualHour: null, medianSeconds: null }, monthName: "May" });
    expect(one.subject).toBe("Your digest: 1 new video");
    expect(one.text).not.toContain("more.");
    expect(one.text).toContain("Time in Curator in May: less than a minute.");
    expect(one.text).not.toContain("typical sitting");
  });
  it("offers Unsubscribe, with Settings as the fallback", () => {
    expect(mail.html).toContain(">Unsubscribe</a>");
    expect(mail.text).toContain("Unsubscribe: https://example.org/unsubscribe?u=1&t=2");
    expect(digestEmail({ feedId: "x", items, total: 15, pages: 3 }).text).toContain("/settings#email");
  });
});

describe("monthly report", () => {
  const tz = "Europe/Budapest";
  const at = new Date("2026-12-20T12:00:00Z");
  it("adds up this month only and finds the usual hour and the middle sitting", () => {
    const days = [
      { local_date: "2026-11-30", seconds: 5000 },
      { local_date: "2026-12-01", seconds: 600 },
      { local_date: "2026-12-19", seconds: 1200 },
    ];
    const sessions = [
      { started_at: "2026-11-30T20:00:00Z", seconds: 900 },
      { started_at: "2026-12-01T18:10:00Z", seconds: 300 },
      { started_at: "2026-12-05T18:40:00Z", seconds: 900 },
      { started_at: "2026-12-19T06:00:00Z", seconds: 600 },
      { started_at: "2026-12-19T18:05:00Z", seconds: 10 },
    ];
    expect(summarizeMonth(days, sessions, tz, at)).toEqual({ totalSeconds: 1800, sittings: 3, usualHour: 19, medianSeconds: 600 });
  });
  it("gives no habits from a single sitting", () => {
    expect(summarizeMonth([], [{ started_at: "2026-12-01T18:10:00Z", seconds: 300 }], tz, at)).toEqual({ totalSeconds: 0, sittings: 1, usualHour: null, medianSeconds: null });
  });
});

describe("unsubscribe links", () => {
  it("accepts its own signature and nothing else", () => {
    process.env.CRON_SECRET = "test-secret-for-signing";
    const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
    const token = unsubscribeToken(id)!;
    expect(checkUnsubscribe(id, token)).toBe(true);
    expect(checkUnsubscribe("1f8fad5b-d9cb-469f-a165-70867728950e", token)).toBe(false);
    expect(checkUnsubscribe(id, token.replace(/.$/, token.endsWith("0") ? "1" : "0"))).toBe(false);
    expect(checkUnsubscribe(id, "")).toBe(false);
  });
});

describe("labels", () => {
  it("names a digest by day and time", () => {
    expect(feedLabel({ local_date: "2026-12-12", slot_time: "18:00:00" }, "2026-12-12")).toBe("Today 18:00");
    expect(feedLabel({ local_date: "2026-12-11", slot_time: "07:30:00" }, "2026-12-12")).toBe("Friday 07:30");
  });
  it("describes the next digest in the reader's timezone", () => {
    const tz = "Europe/Budapest";
    expect(describeWhen(new Date("2026-12-12T17:00:00Z"), now, tz)).toBe("today at 18:00");
    expect(describeWhen(new Date("2026-12-13T06:00:00Z"), now, tz)).toBe("tomorrow at 07:00");
    expect(describeWhen(new Date("2026-12-14T06:00:00Z"), now, tz)).toBe("on Monday at 07:00");
  });
});

describe("job secret", () => {
  const previous = process.env.CRON_SECRET;
  beforeEach(() => {
    process.env.CRON_SECRET = "s3cret-value";
  });
  afterEach(() => {
    process.env.CRON_SECRET = previous;
  });
  const req = (headers: Record<string, string>) => new Request("https://example.test/api/jobs/deliver", { method: "POST", headers });

  it("accepts the right secret in either header", () => {
    expect(isAuthorizedJob(req({ "x-cron-secret": "s3cret-value" }))).toBe(true);
    expect(isAuthorizedJob(req({ authorization: "Bearer s3cret-value" }))).toBe(true);
  });
  it("refuses a wrong, missing or unset secret", () => {
    expect(isAuthorizedJob(req({ "x-cron-secret": "nope" }))).toBe(false);
    expect(isAuthorizedJob(req({}))).toBe(false);
    delete process.env.CRON_SECRET;
    expect(isAuthorizedJob(req({ "x-cron-secret": "" }))).toBe(false);
  });
});
