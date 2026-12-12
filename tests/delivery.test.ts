import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lookbackStart } from "@/lib/digest";
import { digestEmail } from "@/lib/email";
import { describeWhen, feedLabel } from "@/lib/feeds";
import { isAuthorizedJob } from "@/lib/jobs";

const DAY = 24 * 3600_000;
const now = new Date("2026-12-12T12:00:00Z");

describe("how far back a digest looks", () => {
  it("looks back a week for the first digest", () => {
    expect(lookbackStart(null, now).getTime()).toBe(now.getTime() - 7 * DAY);
  });
  it("looks back at least four days, so a busy day's overflow is not lost", () => {
    expect(lookbackStart(new Date(now.getTime() - 3600_000), now).getTime()).toBe(now.getTime() - 4 * DAY);
  });
  it("reaches back to the previous digest for weekly schedules", () => {
    expect(lookbackStart(new Date(now.getTime() - 7 * DAY), now).getTime()).toBe(now.getTime() - 7 * DAY);
  });
  it("never looks back more than two weeks", () => {
    expect(lookbackStart(new Date(now.getTime() - 60 * DAY), now).getTime()).toBe(now.getTime() - 14 * DAY);
  });
});

describe("digest email", () => {
  const items = Array.from({ length: 12 }, (_, i) => ({ title: `Video <${i}> & more`, sourceTitle: "A \"channel\"" }));
  const mail = digestEmail({ feedId: "abc", items, total: 12, pages: 2 });

  it("links to the digest inside the app and never to YouTube", () => {
    expect(mail.html).toContain("/f/abc");
    expect(mail.text).toContain("/f/abc");
    expect(mail.html).not.toContain("youtube.com");
  });
  it("escapes titles", () => {
    expect(mail.html).toContain("Video &lt;0&gt; &amp; more");
    expect(mail.html).not.toContain("<0>");
  });
  it("lists at most eight titles and says how many more there are", () => {
    expect((mail.html.match(/<li /g) ?? []).length).toBe(8);
    expect(mail.text).toContain("...and 4 more.");
    expect(mail.subject).toBe("Your digest: 12 new videos");
  });
  it("handles a single video", () => {
    const one = digestEmail({ feedId: "x", items: items.slice(0, 1), total: 1, pages: 1 });
    expect(one.subject).toBe("Your digest: 1 new video");
    expect(one.text).not.toContain("more.");
  });
  it("tells the reader how to stop the emails", () => {
    expect(mail.text).toContain("/settings");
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
