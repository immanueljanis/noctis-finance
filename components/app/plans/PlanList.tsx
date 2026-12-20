"use client";

import Link from "next/link";
import { useState } from "react";
import {
  ActionButton,
  Countdown,
  EmptyState,
  Glyph,
  Loading,
  Panel,
  TxStep,
  useNow,
  type TxStepState,
} from "@/components/app/ui";
import { DEPLOYMENT } from "@/lib/deployment";
import { usePayInstallment, usePlans, useProtocolConfig } from "@/lib/hooks/useNoctis";
import { formatTusdt, nextUnpaid, type AccountResponse, type Installment } from "@/lib/noctis";
import {
  PLAN_FILTERS,
  PLAN_FILTER_LABEL,
  demoTimeNote,
  filterPlans,
  minutesText,
  paymentState,
  planLabel,
  sortPlans,
  type PlanFilter,
} from "@/lib/plans";
import { PlanBadge } from "./PlanBadge";

/** When the next payment is due, in words plus a live countdown. */
function DueText({ next, nowSec, graceSeconds }: { next: Installment; nowSec: number | null; graceSeconds: number }) {
  const state = paymentState(next, nowSec, graceSeconds);
  if (state === "missed") return <span className="text-app-alert">Missed · pay it now</span>;
  if (state === "due") {
    return (
      <span className="text-app-expired-ink">
        Due now · <Countdown targetSeconds={next.due + graceSeconds} doneLabel="0:00" /> left
      </span>
    );
  }
  return (
    <span>
      Due in <Countdown targetSeconds={next.due} doneLabel="0:00" />
    </span>
  );
}

/** The private account's plans with a Pay button on each one that still has payments left. */
export function PlanList({ noctisAddress, account }: { noctisAddress: string; account: AccountResponse }) {
  const plans = usePlans(noctisAddress);
  const config = useProtocolConfig();
  const pay = usePayInstallment();
  const nowMs = useNow();
  const [filter, setFilter] = useState<PlanFilter>("all");
  const [payStates, setPayStates] = useState<Record<number, TxStepState>>({});
  const [payingId, setPayingId] = useState<number | null>(null);

  const monthSeconds = config.data?.month_seconds ?? DEPLOYMENT.params.monthSeconds;
  const graceSeconds = config.data?.grace_seconds ?? DEPLOYMENT.params.graceSeconds;
  const nowSec = nowMs === null ? null : Math.floor(nowMs / 1_000);
  const balance = BigInt(account.account.balance);
  const all = plans.data ?? [];
  const shown = sortPlans(filterPlans(all, filter));

  async function payNext(planId: number) {
    setPayingId(planId);
    setPayStates((prev) => ({ ...prev, [planId]: { status: "mining" } }));
    try {
      const res = await pay.mutateAsync({ planId });
      setPayStates((prev) => ({ ...prev, [planId]: { status: "done", hash: res.txHash } }));
    } catch (err) {
      setPayStates((prev) => ({
        ...prev,
        [planId]: { status: "failed", message: err instanceof Error ? err.message : "Payment failed." },
      }));
    } finally {
      setPayingId(null);
    }
  }

  return (
    <Panel
      eyebrow="Plans"
      description={`${demoTimeNote(monthSeconds)}. After a due time you have ${minutesText(graceSeconds)} more to pay before it counts as a missed payment.`}
      aside={
        <div className="flex flex-wrap items-center gap-[5px]" role="group" aria-label="Show plans">
          {PLAN_FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={`app-focus arche-mono cursor-pointer border px-[9px] py-[4px] text-[11px] uppercase tracking-[0.04em] transition-colors ${
                filter === f
                  ? "border-arche-accent bg-arche-accent text-white"
                  : "border-dashed border-arche-line bg-white text-app-muted hover:border-arche-accent hover:text-arche-accent"
              }`}
            >
              {PLAN_FILTER_LABEL[f]}
              {plans.data && <span className="app-num ml-[5px] opacity-75">{filterPlans(all, f).length}</span>}
            </button>
          ))}
        </div>
      }
    >
      <div className="arche-mono mb-[14px] flex flex-wrap items-center justify-between gap-[10px] text-[12px] text-app-muted">
        <span>
          Payments come from your private account balance:{" "}
          <span className="app-num font-semibold text-black">{formatTusdt(balance)} tUSDT</span>
        </span>
        <Link href="/account" className="app-link">
          Add funds →
        </Link>
      </div>

      {account.account.blocked && (
        <p
          role="alert"
          className="arche-mono mb-[14px] flex items-start gap-[8px] border border-dashed border-app-alert/50 bg-app-alert/5 px-[12px] py-[9px] text-[12px] leading-[18px] text-app-alert"
        >
          <Glyph name="alert" size={14} className="mt-[2px]" />
          <span>A missed payment blocks your account. Pay off every plan marked Missed payment to unblock it.</span>
        </p>
      )}

      {plans.isLoading ? (
        <Loading label="Loading your plans…" />
      ) : plans.isError ? (
        <EmptyState
          tone="alert"
          title="Could not load your plans"
          action={
            <ActionButton
              label={plans.isFetching ? "Trying…" : "Try again"}
              tone="secondary"
              size="small"
              disabled={plans.isFetching}
              onClick={() => void plans.refetch()}
            />
          }
        >
          ME Testnet did not answer. Try again in a moment.
        </EmptyState>
      ) : all.length === 0 ? (
        <EmptyState
          title="No plans yet"
          action={
            <Link href="/store" className="inline-flex">
              <ActionButton label="Go to the Store" hoverLabel="Pay later →" tone="primary" size="small" />
            </Link>
          }
        >
          Buy an item in the Store with Pay Later. Its payments show up here.
        </EmptyState>
      ) : shown.length === 0 ? (
        <EmptyState title={`No ${PLAN_FILTER_LABEL[filter].toLowerCase()} plans`} className="min-h-[100px]" />
      ) : (
        <ul className="flex flex-col">
          {shown.map((p) => {
            const next = nextUnpaid(p);
            const paidCount = p.installments.filter((i) => i.paid_at !== null).length;
            const short = next ? BigInt(next.amount) - balance : 0n;
            const payState = payStates[p.id];
            const label = planLabel(p);
            return (
              <li
                key={p.id}
                className="flex flex-col gap-[10px] border-t border-dashed border-arche-line py-[16px] first:border-t-0 first:pt-0"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-[20px] gap-y-[12px]">
                  <div className="flex min-w-0 flex-col gap-[6px]">
                    <div className="flex flex-wrap items-center gap-[8px]">
                      <span className="font-serif text-[24px] leading-[26px] text-black">{label}</span>
                      <PlanBadge status={p.status} />
                    </div>
                    <span className="arche-mono app-num text-[12px] text-app-muted">
                      Plan #{p.id} · {paidCount} of {p.tenor} payments made ·{" "}
                      {formatTusdt(BigInt(p.principal) + BigInt(p.fee))} tUSDT in total
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-[16px]">
                    {next ? (
                      <div className="arche-mono flex flex-col gap-[2px] text-[12px] text-app-muted">
                        <span className="app-num text-[18px] leading-[22px] font-semibold text-black">
                          {formatTusdt(next.amount)} tUSDT
                        </span>
                        <DueText next={next} nowSec={nowSec} graceSeconds={graceSeconds} />
                      </div>
                    ) : (
                      <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] text-black">
                        <Glyph name="check" size={14} className="text-arche-accent" />
                        All payments made
                      </span>
                    )}
                    {next && (
                      <ActionButton
                        label={payingId === p.id ? "Paying…" : "Pay"}
                        hoverLabel={short > 0n ? "Add funds first" : "From your balance"}
                        tone="accent"
                        size="small"
                        disabled={pay.isPending || short > 0n}
                        aria-label={`Pay ${formatTusdt(next.amount)} tUSDT for ${label}`}
                        onClick={() => void payNext(p.id)}
                      />
                    )}
                    <Link href={`/plan/${p.id}`} className="arche-mono app-link text-[12px]">
                      Details →
                    </Link>
                  </div>
                </div>

                {short > 0n && (
                  <Link href="/account" className="arche-mono app-link self-end text-[12px] text-app-alert">
                    Add {formatTusdt(short)} tUSDT to your balance to pay this →
                  </Link>
                )}
                {payState && payState.status !== "idle" && (
                  <ol>
                    <TxStep index={1} label={`Payment for ${label}`} state={payState} />
                  </ol>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
