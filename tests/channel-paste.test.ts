import { describe, expect, it } from "vitest";
import { extractChannelInputs } from "@/core/channel-paste";

// Copied from youtube.com/feed/channels with select all, copy. Shortened.
const SUBSCRIPTION_PAGE = `Home
Shorts
Subscriptions
All subscriptions
Alex Becker Business
@alexbeckerbusiness•151k subscribers
Alex Becker teaches you about SaaS and building software companies.

Subscribed

duplee
@Duplee•273k subscribers
the quiet part out loud Business inquiries: dupleebusiness@gmail.com

Subscribed

Hamza
@Hamza97•2.18m subscribers
Self improvement

Subscribed

Hamza Advanced
@HamzaAdvanced-d4l•59.4k subscribers
This channel is for my advanced followers.

Subscribed

Hamza Ahmed | Influencer School
@HamzaAhmedInfluencerSchool•9.82k subscribers
Spotify: hamza_ahmed97 Main YouTube: hamza97 Instagram: cultleaderhamza Follow @someoneelse on X

Subscribed

Iman Gadzhi Unscripted
@ImanGadzhiUnscripted•454k subscribers

Subscribed

est living
@est_living•103k subscribers
Our award-winning website estliving.com is the central hub.

Subscribed
`;

describe("extractChannelInputs", () => {
  it("takes exactly the channel names from a copied YouTube subscription list", () => {
    const r = extractChannelInputs(SUBSCRIPTION_PAGE);
    expect(r.fromSubscriptionList).toBe(true);
    expect(r.inputs).toEqual([
      "@alexbeckerbusiness",
      "@Duplee",
      "@Hamza97",
      "@HamzaAdvanced-d4l",
      "@HamzaAhmedInfluencerSchool",
      "@ImanGadzhiUnscripted",
      "@est_living",
    ]);
  });

  it("ignores email addresses and names mentioned inside descriptions", () => {
    const r = extractChannelInputs(SUBSCRIPTION_PAGE);
    expect(r.inputs).not.toContain("@gmail.com");
    expect(r.inputs).not.toContain("@someoneelse");
  });

  it("understands a list written in another language", () => {
    const r = extractChannelInputs("Kurzgesagt\n@kurzgesagt•24,3 M feliratkozó\nLeírás\n\nFeliratkozva");
    expect(r.inputs).toEqual(["@kurzgesagt"]);
  });

  it("reads links and @names typed by hand, in order and without repeats", () => {
    const r = extractChannelInputs(
      "https://www.youtube.com/@veritasium\n@kurzgesagt, @Veritasium\nWatch this: https://youtu.be/dQw4w9WgXcQ.\nUCsXVk37bltHxD1rDPwtNM8Q",
    );
    expect(r.fromSubscriptionList).toBe(false);
    expect(r.inputs).toEqual([
      "https://www.youtube.com/@veritasium",
      "@kurzgesagt",
      "@Veritasium",
      "https://youtu.be/dQw4w9WgXcQ",
      "UCsXVk37bltHxD1rDPwtNM8Q",
    ]);
  });

  it("does not read an email address as a channel", () => {
    expect(extractChannelInputs("write to me at someone@gmail.com").inputs).toEqual(["write to me at someone@gmail.com"]);
  });

  it("passes plain words on so the server can explain them", () => {
    const r = extractChannelInputs("Veritasium\nKurzgesagt");
    expect(r.inputs).toEqual(["Veritasium", "Kurzgesagt"]);
  });

  it("keeps to the limit and says how many were left out", () => {
    const many = Array.from({ length: 160 }, (_, i) => `Name ${i}\n@channel${i}•1k subscribers`).join("\n");
    const r = extractChannelInputs(many);
    expect(r.inputs).toHaveLength(150);
    expect(r.leftOut).toBe(10);
  });

  it("returns nothing for empty text", () => {
    expect(extractChannelInputs("  \n ").inputs).toEqual([]);
  });
});
