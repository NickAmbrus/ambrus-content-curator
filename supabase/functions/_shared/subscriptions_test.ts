import { assertEquals } from "jsr:@std/assert@1";
import { planImport, subscriptionChannels } from "./subscriptions.ts";

const id = (n: number) => `UC${String(n).padStart(22, "0")}`;
const sub = (n: number) => ({ channelId: id(n), title: `Channel ${n}` });

Deno.test("subscriptionChannels reads channel ids and titles and skips broken rows", () => {
  const body = {
    items: [
      { snippet: { title: " One ", resourceId: { kind: "youtube#channel", channelId: id(1) } } },
      { snippet: { title: "No id", resourceId: {} } },
      { snippet: { title: "Bad", resourceId: { channelId: "not-a-channel" } } },
    ],
  };
  assertEquals(subscriptionChannels(body), [{ channelId: id(1), title: "One" }]);
  assertEquals(subscriptionChannels(null), []);
});

Deno.test("planImport skips what is followed already and counts it", () => {
  const plan = planImport([sub(1), sub(2), sub(3), sub(2)], new Set([id(2)]), 1);
  assertEquals(plan.follow.map((s) => s.channelId), [id(1), id(3)]);
  assertEquals(plan.already, 1);
  assertEquals(plan.overLimit, 0);
});

Deno.test("planImport stops at the follow limit and says how many were left out", () => {
  const subs = Array.from({ length: 10 }, (_, i) => sub(i));
  const plan = planImport(subs, new Set(), 147);
  assertEquals(plan.follow.length, 3);
  assertEquals(plan.overLimit, 7);
  assertEquals(planImport(subs, new Set(), 150).follow.length, 0);
});
