import assert from "node:assert/strict";
import { test } from "node:test";
import {
  PLAN_STATUS_LABEL,
  demoTimeNote,
  feeRateText,
  filterPlans,
  minutesText,
  monthsText,
  paymentState,
  planLabel,
  sortPlans,
  storeOrderId,
  tenorChoiceText,
} from "./plans.ts";
import { STORE_ITEMS } from "./store-catalog.ts";
import type { Installment, Plan, PlanStatus } from "./types.ts";

const UUID = "3f2a7c1e-9b4d-4e8a-8c2f-1d6e5b7a9c0f";

function inst(due: number, paidAt: number | null = null, onTime: boolean | null = null): Installment {
  return { due, amount: "5000000", principal_part: "5000000", fee_part: "0", paid_at: paidAt, on_time: onTime };
}

function plan(id: number, status: PlanStatus, installments: Installment[], extra: Partial<Plan> = {}): Plan {
  return {
    id,
    account: "me1anon",
    kind: "paylater",
    merchant: "me1shop",
    order_id: `order-${id}`,
    principal: "15000000",
    fee: "0",
    tenor: installments.length,
    start: 0,
    installments,
    status,
    ...extra,
  };
}

const paidPlan = (id: number) => plan(id, "paid", [inst(100, 90, true)]);

test("plans that still need payments come first, the soonest next payment on top", () => {
  const sorted = sortPlans([
    paidPlan(1),
    plan(2, "open", [inst(100, 90, true), inst(500)]),
    plan(3, "default", [inst(200)]),
    plan(4, "open", [inst(300)]),
    paidPlan(5),
  ]);
  assert.deepEqual(
    sorted.map((p) => p.id),
    [3, 4, 2, 5, 1],
  );
});

test("sortPlans leaves its input alone", () => {
  const input = [paidPlan(1), plan(2, "open", [inst(100)])];
  sortPlans(input);
  assert.deepEqual(
    input.map((p) => p.id),
    [1, 2],
  );
});

test("the Missed filter shows the plans the contract marked as defaulted", () => {
  const plans = [paidPlan(1), plan(2, "open", [inst(100)]), plan(3, "default", [inst(100)])];
  assert.deepEqual(filterPlans(plans, "all").map((p) => p.id), [1, 2, 3]);
  assert.deepEqual(filterPlans(plans, "open").map((p) => p.id), [2]);
  assert.deepEqual(filterPlans(plans, "paid").map((p) => p.id), [1]);
  assert.deepEqual(filterPlans(plans, "missed").map((p) => p.id), [3]);
});

test("a defaulted plan reads as a missed payment, never as a default", () => {
  assert.equal(PLAN_STATUS_LABEL.default, "Missed payment");
  assert.equal(PLAN_STATUS_LABEL.open, "Open");
  assert.equal(PLAN_STATUS_LABEL.paid, "Paid");
});

test("a payment is upcoming until its due time, due during the grace period, then missed", () => {
  const grace = 120;
  assert.equal(paymentState(inst(1_000), null, grace), "upcoming");
  assert.equal(paymentState(inst(1_000), 1_000, grace), "upcoming");
  assert.equal(paymentState(inst(1_000), 1_001, grace), "due");
  assert.equal(paymentState(inst(1_000), 1_120, grace), "due");
  assert.equal(paymentState(inst(1_000), 1_121, grace), "missed");
});

test("a paid payment is paid or paid late, whatever the clock says", () => {
  assert.equal(paymentState(inst(1_000, 900, true), 5_000, 120), "paid");
  assert.equal(paymentState(inst(1_000, 1_100, false), 5_000, 120), "paid-late");
});

test("a store order id names the item, so the plan shows the item name", () => {
  for (const item of STORE_ITEMS) {
    const orderId = storeOrderId(item.slug, UUID);
    assert.ok(orderId.length <= 64, `${orderId} is over the contract's 64-byte order id limit`);
    assert.equal(planLabel({ kind: "paylater", order_id: orderId }), item.name);
  }
});

test("a plan without a known item is a store purchase, and a cash plan is a cash loan", () => {
  assert.equal(planLabel({ kind: "paylater", order_id: UUID }), "Store purchase");
  assert.equal(planLabel({ kind: "paylater", order_id: "ORD-482910" }), "Store purchase");
  assert.equal(planLabel({ kind: "paylater", order_id: null }), "Store purchase");
  assert.equal(planLabel({ kind: "cash", order_id: null }), "Cash loan");
});

test("demo durations read as whole minutes", () => {
  assert.equal(minutesText(120), "2 minutes");
  assert.equal(minutesText(60), "1 minute");
  assert.equal(minutesText(90), "2 minutes");
  assert.equal(demoTimeNote(120), "Demo time: 1 month = 2 minutes");
});

test("months and fee rates read as plain words", () => {
  assert.equal(monthsText(1), "1 month");
  assert.equal(monthsText(12), "12 months");
  assert.equal(feeRateText(0), "No fee");
  assert.equal(feeRateText(260), "2.6% a month");
  assert.equal(feeRateText(300), "3% a month");
});

test("the store card lists the plan lengths an item allows", () => {
  assert.equal(tenorChoiceText([1, 3, 6, 12]), "Pay in 1, 3, 6 or 12 months");
  assert.equal(tenorChoiceText([1, 3]), "Pay in 1 or 3 months");
  assert.equal(tenorChoiceText([1]), "Pay in 1 month");
  assert.equal(tenorChoiceText([]), "Too cheap to split");
});
