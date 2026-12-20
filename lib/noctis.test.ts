import assert from "node:assert/strict";
import { test } from "node:test";
import { formatMec, formatTusdt, noteScopeText, parseTusdt, stableSignature } from "./noctis.ts";

test("tUSDT amounts use 6 decimals in both directions", () => {
  assert.equal(formatTusdt(15_000_000n), "15.00");
  assert.equal(parseTusdt("15"), 15_000_000n);
  assert.equal(parseTusdt("0.000001"), 1n);
  assert.equal(noteScopeText(10_000_000n), "noctis-note-10");
});

test("MEC amounts use 8 decimals", () => {
  assert.equal(formatMec(100_000_000n), "1.00");
  assert.equal(formatMec("50000000"), "0.50");
  assert.equal(formatMec(123_456_789n, 4), "1.2345");
  assert.equal(formatMec(5_000_000n, 4), "0.0500");
  assert.equal(formatMec(1_000_000_000n, 0), "10");
});

test("the identity signature is asked twice and must repeat", async () => {
  let calls = 0;
  const steady = async () => {
    calls++;
    return "c2lnbmF0dXJl";
  };
  assert.equal(await stableSignature(steady), "c2lnbmF0dXJl");
  assert.equal(calls, 2);

  let n = 0;
  const changing = async () => `sig-${n++}`;
  await assert.rejects(stableSignature(changing), {
    message: "This wallet cannot recover a Noctis account. Use Keplr.",
  });
});

test("a signature that rebuilds an account already on chain is asked only once", async () => {
  let calls = 0;
  const steady = async () => {
    calls++;
    return "c2lnbmF0dXJl";
  };
  const checked: string[] = [];
  const rebuildsAccount = async (sig: string) => {
    checked.push(sig);
    return true;
  };
  assert.equal(await stableSignature(steady, rebuildsAccount), "c2lnbmF0dXJl");
  assert.equal(calls, 1);
  assert.deepEqual(checked, ["c2lnbmF0dXJl"]);
});

test("a signature with no account on chain yet is asked twice and must repeat", async () => {
  let n = 0;
  const changing = async () => `sig-${n++}`;
  await assert.rejects(stableSignature(changing, async () => false), {
    message: "This wallet cannot recover a Noctis account. Use Keplr.",
  });
  assert.equal(n, 2);
});

test("a failed account check falls back to asking twice", async () => {
  let calls = 0;
  const steady = async () => {
    calls++;
    return "c2lnbmF0dXJl";
  };
  const offline = async (): Promise<boolean> => {
    throw new Error("RPC down");
  };
  assert.equal(await stableSignature(steady, offline), "c2lnbmF0dXJl");
  assert.equal(calls, 2);
});

test("an amount that is not a whole number of base units shows a dash", () => {
  assert.equal(formatMec("not-a-number"), "—");
  assert.equal(formatMec("1.5"), "—");
  assert.equal(formatTusdt(""), "—");
});
