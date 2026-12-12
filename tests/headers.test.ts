import { describe, expect, it } from "vitest";
import nextConfig from "../next.config";

describe("response headers", () => {
  it("sends a referrer policy the YouTube player accepts", async () => {
    const rules = await nextConfig.headers!();
    const all = rules.find((r) => r.source === "/(.*)");
    const policy = all?.headers.find((h) => h.key === "Referrer-Policy")?.value;
    // no-referrer and same-origin make the embedded player fail with error 153.
    expect(policy).toBe("strict-origin-when-cross-origin");
  });

  it("never caches the service worker", async () => {
    const rules = await nextConfig.headers!();
    const sw = rules.find((r) => r.source === "/sw.js");
    expect(sw?.headers.find((h) => h.key === "Cache-Control")?.value).toContain("no-store");
  });
});
