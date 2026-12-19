"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  ActionButton,
  AddressName,
  Badge,
  Countdown,
  EmptyState,
  Glyph,
  Loading,
  MetricTile,
  PageHead,
  Panel,
  PlanStatusBadge,
  Table,
  TxStep,
  useNow,
  type TxStepState,
} from "@/components/app/ui";
import { queryPlan } from "@/lib/chain";
import { DEPLOYMENT } from "@/lib/deployment";
import { useAccount, useMerchants, usePayInstallment, useProtocolConfig } from "@/lib/hooks/useNoctis";
import { formatTusdt, nextUnpaid, type Installment } from "@/lib/noctis";
import { useNoctisWallet } from "@/lib/wallet";

const utcClock = (unixSec: number) => `${new Date(unixSec * 1_000).toISOString().slice(11, 19)} UTC`;

function InstallmentBadge({ inst, nowSec, graceSeconds }: { inst: Installment; nowSec: number | null; graceSeconds: number }) {
  if (inst.paid_at !== null) return inst.on_time ? <Badge tone="accent">On time</Badge> : <Badge tone="expired">Late</Badge>;
  if (nowSec === null || nowSec <= inst.due) return <Badge tone="neutral">Queued</Badge>;
  if (nowSec <= inst.due + graceSeconds) return <Badge tone="expired">Grace</Badge>;
  return <Badge tone="alert">Overdue</Badge>;
}

export function PlanDetail({ id }: { id: string }) {
  const planId = Number(id);
  const validId = /^\d+$/.test(id) && Number.isSafeInteger(planId);
  const plan = useQuery({
    queryKey: ["noctis", "plan", planId],
    queryFn: () => queryPlan(planId),
    enabled: validId,
    retry: false,
  });
  const { noctisAddress } = useNoctisWallet();
  const account = useAccount(noctisAddress);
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
          <Link href="/store" className="inline-flex">
            <ActionButton label="Go to the store" tone="secondary" size="small" />
          </Link>
        }
      >
        {!validId
          ? "A plan id is a whole number."
          : missing
            ? "No plan has this id on ME Testnet."
            : "ME Testnet did not answer. Try again in a moment."}
      </EmptyState>
    );
  }
  if (!plan.data) return <Loading label={`Loading plan #${id} from ME Testnet…`} />;

  const p = plan.data;
  const next = nextUnpaid(p);
  const nextIndex = next ? p.installments.indexOf(next) : -1;
  const paidCount = p.installments.filter((i) => i.paid_at !== null).length;
  const merchantName = merchants.data?.find((m) => m.address === p.merchant)?.name;
  const isOwner = noctisAddress === p.account;
  const balance = BigInt(account.data?.account.balance ?? "0");
  const short = next && isOwner && account.data ? BigInt(next.amount) - balance : 0n;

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
      <PageHead eyebrow={`${p.kind === "paylater" ? "PAY LATER" : "CASH LOAN"} · PLAN`} title={`Plan #${p.id}`} />
      <div className="-mt-[16px] flex flex-wrap items-center gap-[8px]">
        <PlanStatusBadge status={p.status} />
        <Badge tone="neutral">1 month = {Math.round(monthSeconds / 60)} min</Badge>
        <Badge tone="neutral">Grace {Math.round(graceSeconds / 60)} min</Badge>
      </div>

      <section aria-label="Plan summary" className="grid grid-cols-4 gap-[12px] tablet:grid-cols-2 phone:grid-cols-2">
        <MetricTile icon="card" label="Principal" value={formatTusdt(p.principal)} unit="tUSDT" tone="accent" />
        <MetricTile icon="coins" label="Fee" value={formatTusdt(p.fee)} unit="tUSDT" />
        <MetricTile
          icon="layers"
          label="Tenor"
          value={`${paidCount}/${p.tenor}`}
          unit="paid"
          barPct={(paidCount / p.tenor) * 100}
        />
        <MetricTile
          icon={p.status === "default" ? "alert" : "check"}
          label="Status"
          value={p.status.toUpperCase()}
          tone={p.status === "default" ? "alert" : p.status === "paid" ? "accent" : "default"}
        />
      </section>

      <Panel eyebrow="Schedule" title="Installments">
        <dl className="arche-mono mb-[16px] grid grid-cols-4 gap-[12px] text-[12px] tablet:grid-cols-2 phone:grid-cols-1">
          <div className="flex flex-col gap-[4px]">
            <dt className="text-[11px] uppercase tracking-[0.05em] text-app-faint">Merchant</dt>
            <dd>{p.merchant ? <AddressName address={p.merchant} label={merchantName} /> : "Cash loan"}</dd>
          </div>
          <div className="flex min-w-0 flex-col gap-[4px]">
            <dt className="text-[11px] uppercase tracking-[0.05em] text-app-faint">Order</dt>
            <dd className="truncate text-black" title={p.order_id ?? ""}>{p.order_id ?? "—"}</dd>
          </div>
          <div className="flex flex-col gap-[4px]">
            <dt className="text-[11px] uppercase tracking-[0.05em] text-app-faint">Account</dt>
            <dd><AddressName address={p.account} /></dd>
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
                <td className="text-right font-medium text-black">
                  {formatTusdt(inst.amount, 6)} tUSDT
                  <span className="ml-[6px] text-[10px] font-normal text-app-faint">
                    ({formatTusdt(inst.principal_part, 6)}+{formatTusdt(inst.fee_part, 6)})
                  </span>
                </td>
                <td>
                  <InstallmentBadge inst={inst} nowSec={nowSec} graceSeconds={graceSeconds} />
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
              Every installment is paid.
            </span>
          ) : !isOwner ? (
            <div className="flex flex-wrap items-center justify-between gap-[12px]">
              <span className="arche-mono inline-flex items-center gap-[8px] text-[12px] text-app-muted">
                <Glyph name="key" size={14} className="text-arche-accent" />
                Only the anonymous account that owns this plan can pay it.
              </span>
              <Link href="/account" className="inline-flex">
                <ActionButton label="Open Account" hoverLabel="/account →" tone="secondary" size="small" />
              </Link>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-[12px]">
              <ActionButton
                tone="accent"
                size="large"
                label={pay.isPending ? "Paying…" : `Pay #${nextIndex + 1} · ${formatTusdt(next.amount)} tUSDT`}
                hoverLabel="From Noctis balance"
                disabled={pay.isPending || plan.isFetching || short > 0n}
                onClick={() => void payNext()}
              />
              {short > 0n && (
                <Link href="/account" className="arche-mono app-link text-[12px] text-app-alert">
                  Top up {formatTusdt(short)} tUSDT on /account →
                </Link>
              )}
            </div>
          )}
          {payState.status !== "idle" && (
            <ol>
              <TxStep index={1} label={`pay_installment #${p.id}`} state={payState} />
            </ol>
          )}
        </div>
      </Panel>
    </div>
  );
}
