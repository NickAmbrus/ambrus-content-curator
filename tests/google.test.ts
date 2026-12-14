import { describe, expect, it } from "vitest";
import { importMessage } from "@/core/google-text";
import { backPath, consentUrl, GOOGLE_SCOPE, newState, sameState, withResult } from "@/lib/google";

describe("Google subscription import", () => {
  it("asks Google for one permission and nothing that lasts", () => {
    const url = new URL(consentUrl("abc", "client-1"));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(url.searchParams.get("scope")).toBe(GOOGLE_SCOPE);
    expect(url.searchParams.get("access_type")).toBe("online");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("state")).toBe("abc");
    expect(url.searchParams.get("client_id")).toBe("client-1");
    expect(url.searchParams.get("redirect_uri")).toMatch(/\/api\/google\/callback$/);
  });

  it("only accepts the state it handed out", () => {
    const state = newState();
    expect(state.length).toBeGreaterThanOrEqual(32);
    expect(sameState(state, state)).toBe(true);
    expect(sameState(state, newState())).toBe(false);
    expect(sameState(state, undefined)).toBe(false);
    expect(sameState("", "")).toBe(false);
  });

  it("returns only to the two pages that have the button", () => {
    expect(backPath("onboarding")).toBe("/onboarding?step=1");
    expect(backPath("settings")).toBe("/settings");
    expect(backPath("https://evil.example")).toBe("/settings");
    expect(withResult("/onboarding?step=1", { ok: "imported", n: 3 })).toBe("/onboarding?step=1&ok=imported&n=3");
    expect(withResult("/settings", { err: "google_denied" })).toBe("/settings?err=google_denied");
  });

  it("says what the import did", () => {
    expect(importMessage({ ok: "imported", n: "12", had: "3", over: "0", missed: "0" })).toBe("Imported from YouTube: 12 channels added. 3 you followed already.");
    expect(importMessage({ ok: "imported", n: "1", over: "40" })).toBe("Imported from YouTube: 1 channel added. 40 left out, because 150 channels is the most.");
    expect(importMessage({ ok: "imported", n: "0" })).toBe("YouTube shows no subscriptions for this Google account.");
    expect(importMessage({ err: "google_denied" })).toContain("Nothing was changed");
    expect(importMessage({ ok: "removed" })).toBeUndefined();
  });
});
