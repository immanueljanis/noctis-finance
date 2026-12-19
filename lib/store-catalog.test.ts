import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedTenors } from "./plan-preview.ts";
import { STORE_ITEMS, findItem } from "./store-catalog.ts";

const T = 1_000_000n;
const TIER0_LIMIT = 25n * T;

test("the catalog has 4 to 6 items with unique slugs, names and descriptions", () => {
  assert.ok(STORE_ITEMS.length >= 4 && STORE_ITEMS.length <= 6);
  assert.equal(new Set(STORE_ITEMS.map((i) => i.slug)).size, STORE_ITEMS.length);
  for (const item of STORE_ITEMS) {
    assert.match(item.slug, /^[a-z0-9-]+$/);
    assert.ok(item.name.length > 0 && item.description.length > 0);
  }
});

test("every price fits the tier-0 limit and allows at least the 1-month tenor", () => {
  for (const item of STORE_ITEMS) {
    assert.ok(item.price <= TIER0_LIMIT, `${item.slug} is over 25 tUSDT`);
    assert.ok(allowedTenors(item.price, T).includes(1), `${item.slug} is under the 1 tUSDT minimum installment`);
  }
});

test("the catalog shows both short and long tenors", () => {
  const counts = new Set(STORE_ITEMS.map((i) => allowedTenors(i.price, T).length));
  assert.ok(counts.has(1) && counts.has(4));
});

test("findItem returns the item for a slug and undefined for an unknown slug", () => {
  assert.equal(findItem(STORE_ITEMS[0].slug), STORE_ITEMS[0]);
  assert.equal(findItem("no-such-item"), undefined);
});
