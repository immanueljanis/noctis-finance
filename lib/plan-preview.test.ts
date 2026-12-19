import assert from "node:assert/strict";
import { test } from "node:test";
import { allowedTenors, previewPlan } from "./plan-preview.ts";

const T = 1_000_000n;

test("earbuds: 20 tUSDT over 6 months at 2.6% matches money.rs notion_paylater_examples", () => {
  const p = previewPlan(20n * T, 6, 260, 300);
  assert.equal(p.fee, 3_120_000n);
  assert.deepEqual(p.installments, [3_853_333n, 3_853_333n, 3_853_333n, 3_853_333n, 3_853_333n, 3_853_335n]);
  assert.equal(p.total, 23_120_000n);
});

test("phone: 90 tUSDT over 12 months gives twelve equal 9.84 installments", () => {
  const p = previewPlan(90n * T, 12, 260, 300);
  assert.equal(p.fee, 28_080_000n);
  assert.equal(p.installments.length, 12);
  assert.ok(p.installments.every((a) => a === 9_840_000n));
});

test("15 tUSDT over 3 months at 0% is three installments of 5", () => {
  const p = previewPlan(15n * T, 3, 0, 300);
  assert.equal(p.fee, 0n);
  assert.deepEqual(p.installments, [5n * T, 5n * T, 5n * T]);
});

test("cash example: 20 tUSDT over 3 months at 2.6% matches money.rs notion_cash_loan_example", () => {
  const p = previewPlan(20n * T, 3, 260, 300);
  assert.equal(p.fee, 1_560_000n);
  assert.deepEqual(p.installments, [7_186_666n, 7_186_666n, 7_186_668n]);
});

test("principal and fee split separately, so the last installment takes both remainders", () => {
  const p = previewPlan(12_000_011n, 12, 260, 300);
  assert.equal(p.fee, 3_744_003n);
  assert.deepEqual(p.installments.slice(0, 11), Array(11).fill(1_312_000n));
  assert.equal(p.installments[11], 1_312_014n);
  assert.equal(p.total, 15_744_014n);
});

test("merchant gets 97% of the price: money.rs merchant_split(20, 300)", () => {
  const p = previewPlan(20n * T, 1, 0, 300);
  assert.equal(p.merchantGets, 19_400_000n);
  assert.equal(p.merchantFee, 600_000n);
});

test("a tenor is allowed only when price >= tenor x min installment", () => {
  assert.deepEqual(allowedTenors(2n * T, T), [1]);
  assert.deepEqual(allowedTenors(3n * T, T), [1, 3]);
  assert.deepEqual(allowedTenors(11_999_999n, T), [1, 3, 6]);
  assert.deepEqual(allowedTenors(12n * T, T), [1, 3, 6, 12]);
  assert.deepEqual(allowedTenors(T - 1n, T), []);
});
