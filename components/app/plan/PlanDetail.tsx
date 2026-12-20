"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  ActionButton,
  AddressName,
  Countdown,
  EmptyState,
  Glyph,
  Loading,
  MetricTile,
  PageHead,
  Panel,
  Table,
  TxStep,
  useNow,
  type TxStepState,
} from "@/components/app/ui";
import { AccountGate } from "@/components/app/plans/AccountGate";
import { PaymentBadge, PlanBadge } from "@/components/app/plans/PlanBadge";
import { queryPlan } from "@/lib/chain";
import { DEPLOYMENT } from "@/lib/deployment";
import { useAccountStatus } from "@/lib/hooks/useAccountStatus";
import { useMerchants, usePayInstallment, useProtocolConfig } from "@/lib/hooks/useNoctis";
import { formatTusdt, nextUnpaid } from "@/lib/noctis";
import { PLAN_STATUS_LABEL, demoTimeNote, minutesText, paymentState, planLabel } from "@/lib/plans";

const utcClock = (unixSec: number) => `${new Date(unixSec * 1_000).toISOString().slice(11, 19)} UTC`;

export function PlanDetail({ id }: { id: string }) {
  const planId = Number(id);
  const validId = /^\d+$/.test(id) && Number.isSafeInteger(planId);
  const plan = useQuery({
    queryKey: ["noctis", "plan", planId],
    queryFn: () => queryPlan(planId),
    enabled: validId,
    retry: false,
  });
  const { status, noctisAddress, account } = useAccountStatus();
  const merchants = useMerchants();
  const config = useProtocolConfig();
  const pay = usePayInstallment();
  const nowMs = useNow();
  const [payState, setPayState] = useState<TxStepState>({ status: "idle" });

  const graceSeconds = config.data?.grace_seconds ?? DEPLOYMENT.params.graceSeconds;
  const monthSeconds = config.data?.month_seconds ?? DEPLOYMENT.params.monthSeconds;
  const nowSec = nowMs === null ? null : Math.floor(nowMs / 1_000);

  if (!validId || plan.isError) {
    const missing = !validId || /not found/.test(plan.error?.message ?? "");
    return (
      <EmptyState
        title={missing ? `Plan ${id} not found` : `Could not load plan ${id}`}
        action={
          <Link href="/plans" className="inline-flex">
            <ActionButton label="Go to My Plans" tone="secondary" size="small" />
          </Link>
        }
      >
        {!validId
          ? "A plan number is a whole number."
          : missing
            ? "No plan has this number on ME Testnet."
            : "ME Testnet did not answer. Try again in a moment."}
      </EmptyState>
    );
  }
  if (!plan.data) return <Loading label={`Loading plan #${id} from ME Testnet…`} />;

  const p = plan.data;
  const next = nextUnpaid(p);
  const paidCount = p.installments.filter((i) => i.paid_at !== null).length;
  const merchantName = merchants.data?.find((m) => m.address === p.merchant)?.name;
  const isOwner = noctisAddress === p.account;
  const balance = BigInt(account?.account.balance ?? "0");
  const short = next && isOwner && account ? BigInt(next.amount) - balance : 0n;

  async function payNext() {
    setPayState({ status: "mining" });
    try {
      const res = await pay.mutateAsync({ planId: p.id });
      setPayState({ status: "done", hash: res.txHash });
      await plan.refetch();
    } catch (err) {
      setPayState({ status: "failed", message: err instanceof Error ? err.message : "Payment failed." });
      await plan.refetch();
    }
  }

  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead eyebrow={`PLAN #${p.id} · ${p.kind === "paylater" ? "PAY LATER" : "CASH LOAN"}`} title={planLabel(p)} />
      <div className="-mt-[16px] flex flex-wrap items-center gap-[12px]">
        <Link href="/plans" className="inline-flex">
          <ActionButton label="← My Plans" hoverLabel="All plans" tone="secondary" size="small" />
        </Link>
        <PlanBadge status={p.status} />
        <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] text-app-muted">
          <Glyph name="clock" size={13} className="text-arche-accent" />
          {demoTimeNote(monthSeconds)}. You have {minutesText(graceSeconds)} after each due time to pay.
        </span>
      </div>

      <section aria-label="Plan summary" className="grid grid-cols-4 gap-[12px] tablet:grid-cols-2 phone:grid-cols-2">
        <MetricTile
          icon="card"
          label={p.kind === "paylater" ? "Price" : "Borrowed"}
          value={formatTusdt(p.principal)}
          unit="tUSDT"
          tone="accent"
        />
        <MetricTile icon="coins" label="Fee" value={formatTusdt(p.fee)} unit="tUSDT" />
        <MetricTile
          icon="layers"
          label="Payments"
          value={`${paidCount}/${p.tenor}`}
          unit="made"
          barPct={(paidCount / p.tenor) * 100}
        />
        <MetricTile
          icon={p.status === "default" ? "alert" : "check"}
          label="Status"
          value={PLAN_STATUS_LABEL[p.status]}
          tone={p.status === "default" ? "alert" : p.status === "paid" ? "accent" : "default"}
        />
      </section>

      <Panel eyebrow="Schedule" title="Payments">
        <dl className="arche-mono mb-[16px] grid grid-cols-3 gap-[12px] text-[12px] tablet:grid-cols-2 phone:grid-cols-1">
          <div className="flex flex-col gap-[4px]">
            <dt className="text-[11px] uppercase tracking-[0.05em] text-app-faint">Store</dt>
            <dd>{p.merchant ? <AddressName address={p.merchant} label={merchantName} /> : "Cash loan"}</dd>
          </div>
          <div className="flex flex-col gap-[4px]">
            <dt className="text-[11px] uppercase tracking-[0.05em] text-app-faint">Private account</dt>
            <dd>
              <AddressName address={p.account} />
            </dd>
          </div>
          <div className="flex flex-col gap-[4px]">
            <dt className="text-[11px] uppercase tracking-[0.05em] text-app-faint">Started</dt>
            <dd className="app-num text-black">{utcClock(p.start)}</dd>
          </div>
        </dl>

        <Table>
          <thead>
            <tr>
              <th>#</th>
              <th>Due</th>
              <th className="text-right">Amount</th>
              <th>Status</th>
              <th className="text-right">Paid at</th>
            </tr>
          </thead>
          <tbody>
            {p.installments.map((inst, idx) => (
              <tr key={inst.due}>
                <td className="font-medium text-black">{String(idx + 1).padStart(2, "0")}</td>
                <td>
                  <span className="flex flex-wrap items-center gap-[8px]">
                    <span className="text-app-muted">{utcClock(inst.due)}</span>
                    {inst.paid_at === null && <Countdown targetSeconds={inst.due} doneLabel="Due" />}
                  </span>
                </td>
                <td className="text-right font-medium text-black">{formatTusdt(inst.amount, 6)} tUSDT</td>
                <td>
                  <PaymentBadge state={paymentState(inst, nowSec, graceSeconds)} />
                </td>
                <td className="text-right text-app-muted">{inst.paid_at === null ? "—" : utcClock(inst.paid_at)}</td>
              </tr>
            ))}
          </tbody>
        </Table>

        <div className="mt-[16px] flex flex-col gap-[10px] border-t border-dashed border-arche-line pt-[16px]">
          {!next ? (
            <span className="arche-mono inline-flex items-center gap-[8px] text-[12px] text-black">
              <Glyph name="check" size={14} className="text-arche-accent" />
              Every payment is made.
            </span>
          ) : status !== "ready" ? (
            <AccountGate status={status} unlockLabel="Unlock to pay" />
          ) : !isOwner ? (
            <span className="arche-mono inline-flex items-center gap-[8px] text-[12px] text-app-muted">
              <Glyph name="key" size={14} className="text-arche-accent" />
              This plan belongs to another private account. Only that account can pay it.
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-[12px]">
              <ActionButton
                tone="accent"
                size="large"
                label={pay.isPending ? "Paying…" : `Pay ${formatTusdt(next.amount)} tUSDT`}
                hoverLabel="From your balance"
                disabled={pay.isPending || plan.isFetching || short > 0n}
                onClick={() => void payNext()}
              />
              {short > 0n && (
                <Link href="/account" className="arche-mono app-link text-[12px] text-app-alert">
                  Add {formatTusdt(short)} tUSDT to your balance →
                </Link>
              )}
            </div>
          )}
          {payState.status !== "idle" && (
            <ol>
              <TxStep index={1} label="Payment" state={payState} />
            </ol>
          )}
        </div>
      </Panel>
    </div>
  );
}
