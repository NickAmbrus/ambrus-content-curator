import { assertEquals } from "jsr:@std/assert@1";
import { capFrom, chunk, cronAuthorized, safeEqual } from "./admin.ts";

const req = (secret?: string) =>
  new Request("https://example.test/fn", { method: "POST", headers: secret === undefined ? {} : { "x-cron-secret": secret } });

Deno.test("cronAuthorized needs the exact shared secret", () => {
  assertEquals(cronAuthorized(req("s3cret"), "s3cret"), true);
  assertEquals(cronAuthorized(req("s3cret1"), "s3cret"), false);
  assertEquals(cronAuthorized(req("s3cre"), "s3cret"), false);
  assertEquals(cronAuthorized(req("S3CRET"), "s3cret"), false);
  assertEquals(cronAuthorized(req(), "s3cret"), false);
});

Deno.test("cronAuthorized refuses everything when no secret is configured", () => {
  assertEquals(cronAuthorized(req(""), ""), false);
  assertEquals(cronAuthorized(req("anything"), ""), false);
  assertEquals(cronAuthorized(req("undefined"), undefined), false);
  assertEquals(cronAuthorized(req(), undefined), false);
});

Deno.test("safeEqual compares whole strings", () => {
  assertEquals(safeEqual("abc", "abc"), true);
  assertEquals(safeEqual("abc", "abd"), false);
  assertEquals(safeEqual("abc", "abcd"), false);
  assertEquals(safeEqual("", ""), true);
});

Deno.test("capFrom reads a number from settings and falls back when it is missing or wrong", () => {
  assertEquals(capFrom({ general_daily_cap: 8000 }, "general_daily_cap", 1), 8000);
  assertEquals(capFrom({ general_daily_cap: "80" }, "general_daily_cap", 1), 80);
  assertEquals(capFrom({}, "general_daily_cap", 7), 7);
  assertEquals(capFrom({ general_daily_cap: "lots" }, "general_daily_cap", 7), 7);
  assertEquals(capFrom({ general_daily_cap: -5 }, "general_daily_cap", 7), 7);
});

Deno.test("chunk splits a list into groups", () => {
  assertEquals(chunk([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assertEquals(chunk([], 3), []);
});
