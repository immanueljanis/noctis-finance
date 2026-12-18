import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { applySchemaSteps } from "./db.ts";
import { clientIp, hitRateWindow, ipKey, sweepRateWindows, rateSubject } from "./rate-limit.ts";

test("hitRateWindow allows `limit` hits per window per key, then a new window starts", async () => {
  const db = new PGlite();
  await applySchemaSteps(db);
  const hit = (key: string, now: number) => hitRateWindow(db, key, 2, 60_000, now);
  assert.deepEqual([await hit("a", 1000), await hit("a", 2000), await hit("a", 3000)], [true, true, false]);
  assert.equal(await hit("b", 3000), true);
  assert.equal(await hit("a", 61_000), true);
  assert.equal(await hit("a", 61_500), true);
  assert.equal(await hit("a", 62_000), false);
  assert.equal(await sweepRateWindows(db, 63_001), 1);
  assert.equal((await db.query("SELECT key FROM rate_windows")).rows.length, 1);
  await db.close();
});

test("hitRateWindow counts every concurrent hit exactly once", async () => {
  const db = new PGlite();
  await applySchemaSteps(db);
  const results = await Promise.all(Array.from({ length: 8 }, () => hitRateWindow(db, "k", 3, 60_000, 1000)));
  assert.equal(results.filter(Boolean).length, 3);
  await db.close();
});

test("clientIp takes the address the proxy appended, and ipKey hides it", () => {
  const req = (headers: Record<string, string>) => new Request("http://x/", { headers });
  assert.equal(clientIp(req({ "x-forwarded-for": "6.6.6.6, 1.2.3.4" })), "1.2.3.4");
  assert.equal(clientIp(req({ "x-real-ip": "5.6.7.8" })), "5.6.7.8");
  assert.equal(clientIp(req({})), "local");
  assert.match(ipKey("1.2.3.4"), /^[0-9a-f]{32}$/);
  assert.equal(ipKey("1.2.3.4"), ipKey("1.2.3.4"));
  assert.notEqual(ipKey("1.2.3.4"), ipKey("1.2.3.5"));
});

test("rateSubject keys an IPv6 address by its /64 and unwraps an IPv4-mapped address", () => {
  assert.equal(rateSubject("2001:db8:1:2:aaaa::1"), rateSubject("2001:db8:1:2:ffff:ffff:ffff:ffff"));
  assert.notEqual(rateSubject("2001:db8:1:2::1"), rateSubject("2001:db8:1:3::1"));
  assert.equal(rateSubject("2001:DB8::1"), "2001:db8:0:0::/64");
  assert.equal(rateSubject("fe80::1%eth0"), "fe80:0:0:0::/64");
  assert.equal(rateSubject("::ffff:1.2.3.4"), "1.2.3.4");
  assert.equal(rateSubject("1.2.3.4"), "1.2.3.4");
  assert.equal(rateSubject("local"), "local");
  assert.equal(ipKey("2001:db8:1:2::1"), ipKey("2001:db8:1:2::9"));
});
