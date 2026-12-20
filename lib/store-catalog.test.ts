import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedTenors } from "./plan-preview.ts";
import { existsSync } from "node:fs";
import { STORE_ITEMS, findItem, storeImage } from "./store-catalog.ts";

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

test("the catalog is the confirmed tier-0 list of digital and IT goods", () => {
  assert.deepEqual(
    STORE_ITEMS.map((i) => [i.name, i.price]),
    [
      ["Cloud VPS, 1 month", 5n * T],
      ["RPC API credits", 10n * T],
      ["Domain name, 1 year", 12n * T],
      ["Cloud VPS, 3 months", 15n * T],
      ["Security key (FIDO2)", 20n * T],
    ],
  );
});

test("the catalog shows short-only and 12-month items", () => {
  const tenors = STORE_ITEMS.map((i) => allowedTenors(i.price, T));
  assert.ok(tenors.some((t) => !t.includes(6)), "an item for short tenors only");
  assert.ok(tenors.some((t) => t.includes(12)), "an item that allows 12 months");
});

test("findItem returns the item for a slug and undefined for an unknown slug", () => {
  assert.equal(findItem(STORE_ITEMS[0].slug), STORE_ITEMS[0]);
  assert.equal(findItem("no-such-item"), undefined);
});

test("every store item has a product picture on disk and alt text", () => {
  for (const item of STORE_ITEMS) {
    assert.ok(item.imageAlt.length > 10, item.slug);
    assert.ok(existsSync(new URL(`../public${storeImage(item.slug)}`, import.meta.url)), item.slug);
  }
});
