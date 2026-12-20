import assert from "node:assert/strict";
import { test } from "node:test";
import { eventActionLabel, flowLabel, formatEventAmount, rejectionName, runCounts } from "./proof-format.ts";

test("contract actions read as plain names", () => {
  assert.equal(eventActionLabel("pay_installment"), "Payment");
  assert.equal(eventActionLabel("mark_default"), "Missed payment");
  assert.equal(eventActionLabel("open_account"), "Account opened");
  assert.equal(eventActionLabel("shield_deposit"), "Private transfer in");
  assert.equal(eventActionLabel("shield_withdraw"), "Private transfer out");
  assert.equal(eventActionLabel("pool_deposit"), "Lender deposit");
});

test("an unknown action becomes sentence case and an empty one a contract call", () => {
  assert.equal(eventActionLabel("new_thing_here"), "New thing here");
  assert.equal(eventActionLabel(""), "Contract call");
});

test("token amounts show as tUSDT, not dollars", () => {
  assert.equal(formatEventAmount("price", "12000000"), "12.00 tUSDT");
  assert.equal(formatEventAmount("amount", "14550000"), "14.55 tUSDT");
  assert.equal(formatEventAmount("fee", "0"), "0.00 tUSDT");
  assert.equal(formatEventAmount("denom", "10000000"), "10.00 tUSDT");
});

test("pool shares show with 6 decimals, not base units", () => {
  assert.equal(formatEventAmount("shares", "10000000"), "10.000000");
  assert.equal(formatEventAmount("shares", "9996401"), "9.996401");
});

test("other keys and non-numeric values stay raw", () => {
  assert.equal(formatEventAmount("plan_id", "3"), null);
  assert.equal(formatEventAmount("tenor", "12"), null);
  assert.equal(formatEventAmount("amount", "abc"), null);
  assert.equal(formatEventAmount("shares", "-5"), null);
});

test("a rejection keeps only the error name before the first colon", () => {
  assert.equal(rejectionName("NoActiveDid: me1abc has no active ME ID"), "NoActiveDid");
  assert.equal(rejectionName("LimitExceeded: free limit is 10000000"), "LimitExceeded");
  assert.equal(rejectionName("AlreadyRegistered"), "AlreadyRegistered");
});

test("run counts use unique tx hashes and every expected rejection", () => {
  const records = [
    { tx: "AA" },
    { tx: "AA", note: "same tx, read back" },
    { tx: "BB" },
    { rejectedWith: "Paused" },
    { rejectedWith: "NullifierUsed" },
    { note: "state check" },
  ];
  assert.deepEqual(runCounts(records), { txs: 2, rejections: 2 });
});

test("flows read as plain names with a fallback", () => {
  assert.equal(flowLabel("paylater"), "Pay later");
  assert.equal(flowLabel("shield"), "Private transfer");
  assert.equal(flowLabel("default"), "Missed payment");
  assert.equal(flowLabel("some_flow"), "Some flow");
});
