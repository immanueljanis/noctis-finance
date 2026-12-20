import { Badge, type BadgeTone } from "@/components/app/ui";
import { PAYMENT_LABEL, PLAN_STATUS_LABEL, type PaymentState } from "@/lib/plans";
import type { PlanStatus } from "@/lib/types";

const PLAN_TONE: Record<PlanStatus, BadgeTone> = { open: "live", paid: "accent", default: "alert" };

const PAYMENT_TONE: Record<PaymentState, BadgeTone> = {
  paid: "accent",
  "paid-late": "expired",
  upcoming: "neutral",
  due: "expired",
  missed: "alert",
};

/** A plan status in plain words: a defaulted plan reads "Missed payment". */
export function PlanBadge({ status }: { status: PlanStatus }) {
  return <Badge tone={PLAN_TONE[status]}>{PLAN_STATUS_LABEL[status]}</Badge>;
}

export function PaymentBadge({ state }: { state: PaymentState }) {
  return <Badge tone={PAYMENT_TONE[state]}>{PAYMENT_LABEL[state]}</Badge>;
}
