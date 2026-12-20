import { STORE_ITEMS } from "./store-catalog.ts";
import { nextUnpaid, type Installment, type Plan, type PlanStatus } from "./types.ts";

/** The filter tabs of My Plans. */
export type PlanFilter = "all" | "open" | "paid" | "missed";

export const PLAN_FILTERS: readonly PlanFilter[] = ["all", "open", "paid", "missed"];

export const PLAN_FILTER_LABEL: Record<PlanFilter, string> = { all: "All", open: "Open", paid: "Paid", missed: "Missed" };

/** `missed` is the contract's `default` status. */
const FILTER_STATUS: Record<Exclude<PlanFilter, "all">, PlanStatus> = { open: "open", paid: "paid", missed: "default" };

/** Plain names of the contract plan statuses. */
export const PLAN_STATUS_LABEL: Record<PlanStatus, string> = { open: "Open", paid: "Paid", default: "Missed payment" };

export function filterPlans(plans: readonly Plan[], filter: PlanFilter): Plan[] {
  return filter === "all" ? [...plans] : plans.filter((p) => p.status === FILTER_STATUS[filter]);
}

/** Plans that still need payments come first, the soonest next payment on top; paid plans follow, the newest first. */
export function sortPlans(plans: readonly Plan[]): Plan[] {
  const nextDue = (p: Plan) => nextUnpaid(p)?.due ?? Infinity;
  return [...plans].sort((a, b) => {
    const aPaid = a.status === "paid";
    if (aPaid !== (b.status === "paid")) return aPaid ? 1 : -1;
    return nextDue(a) - nextDue(b) || b.id - a.id;
  });
}

/** Where one payment stands: `due` is the grace period after the due time, `missed` is after it. */
export type PaymentState = "paid" | "paid-late" | "upcoming" | "due" | "missed";

export const PAYMENT_LABEL: Record<PaymentState, string> = {
  paid: "Paid",
  "paid-late": "Paid late",
  upcoming: "Upcoming",
  due: "Due now",
  missed: "Missed",
};

/** `nowSec` is null before the client clock starts, and the payment then reads as upcoming. */
export function paymentState(inst: Installment, nowSec: number | null, graceSeconds: number): PaymentState {
  if (inst.paid_at !== null) return inst.on_time ? "paid" : "paid-late";
  if (nowSec === null || nowSec <= inst.due) return "upcoming";
  return nowSec <= inst.due + graceSeconds ? "due" : "missed";
}

/**
 * The order id a store checkout sends: the item slug, so My Plans can name the item, then a nonce that makes it
 * unique. Slugs hold no colon, and the longest slug plus a UUID stays under the contract's 64-byte limit.
 */
export const storeOrderId = (slug: string, nonce: string): string => `${slug}:${nonce}`;

/** The item name of a store plan, "Store purchase" when the order id names no catalog item, or "Cash loan". */
export function planLabel(plan: Pick<Plan, "kind" | "order_id">): string {
  if (plan.kind === "cash") return "Cash loan";
  const slug = plan.order_id?.split(":")[0];
  return STORE_ITEMS.find((i) => i.slug === slug)?.name ?? "Store purchase";
}

export function minutesText(seconds: number): string {
  const minutes = Math.round(seconds / 60);
  return `${minutes} ${minutes === 1 ? "minute" : "minutes"}`;
}

/** The one note that explains the fast demo clock next to due times. */
export const demoTimeNote = (monthSeconds: number): string => `Demo time: 1 month = ${minutesText(monthSeconds)}`;

export const monthsText = (months: number): string => `${months} ${months === 1 ? "month" : "months"}`;

export const feeRateText = (bpsPerMonth: number): string =>
  bpsPerMonth === 0 ? "No fee" : `${bpsPerMonth / 100}% a month`;

/** The plan lengths a store item allows, as one short line. */
export function tenorChoiceText(tenors: readonly number[]): string {
  if (tenors.length === 0) return "Too cheap to split";
  const last = tenors[tenors.length - 1];
  const list = tenors.length === 1 ? `${last}` : `${tenors.slice(0, -1).join(", ")} or ${last}`;
  return `Pay in ${list} ${tenors.length === 1 && last === 1 ? "month" : "months"}`;
}
