import assert from "node:assert/strict";
import { test } from "node:test";
import { formatTusdt, noteScopeText, parseTusdt } from "./noctis.ts";

test("tUSDT amounts use 6 decimals in both directions", () => {
  assert.equal(formatTusdt(15_000_000n), "15.00");
  assert.equal(parseTusdt("15"), 15_000_000n);
  assert.equal(parseTusdt("0.000001"), 1n);
  assert.equal(noteScopeText(10_000_000n), "noctis-note-10");
});
