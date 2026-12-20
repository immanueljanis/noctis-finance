"use client";

import Link from "next/link";
import { useState } from "react";
import { ActionButton, AddressName, Badge, Glyph, MetricTile, Panel } from "@/components/app/ui";
import { usePlans, useProtocolConfig, useSetAutodebit } from "@/lib/hooks/useNoctis";
import { formatTusdt, type AccountResponse } from "@/lib/noctis";

/** On-time payments per tier step, the same rule as the contract's `tier()`. */
const PAYMENTS_PER_TIER = 3;
const TOP_TIER = 2;

/** The ready private account: what the person can spend, what they hold, what they owe, and automatic payments. */
export function AccountSummary({ account, noctisAddress }: { account: AccountResponse; noctisAddress: string }) {
  const plans = usePlans(noctisAddress);
  const config = useProtocolConfig();
  const setAutodebit = useSetAutodebit();
  const [autodebitError, setAutodebitError] = useState<string | null>(null);

  const a = account.account;
  const limit = BigInt(account.limit);
  const free = BigInt(account.free_limit);
  const openPlans = plans.data?.filter((p) => p.status === "open").length;
  const nextLimit = account.tier < TOP_TIER ? config.data?.limits[account.tier + 1] : undefined;
  const paymentsLeft = PAYMENTS_PER_TIER * (account.tier + 1) - a.on_time;

  async function toggleAutodebit() {
    setAutodebitError(null);
    try {
      await setAutodebit.mutateAsync({ on: !a.autodebit });
    } catch (err) {
      setAutodebitError(err instanceof Error ? err.message : "The change did not save. Try again.");
    }
  }

  return (
    <Panel
      eyebrow="Private account"
      title={a.blocked ? "A payment was missed" : "Ready to pay later"}
      aside={
        <div className="flex flex-wrap items-center gap-[8px]">
          <Badge tone={a.blocked ? "alert" : "live"}>{a.blocked ? "Blocked" : "Active"}</Badge>
          <AddressName address={noctisAddress} head={8} tail={5} className="text-[12px] text-black" />
        </div>
      }
    >
      <div className="flex flex-col gap-[16px]">
        {a.blocked && (
          <div
            role="alert"
            className="arche-mono flex flex-wrap items-center justify-between gap-[10px] border border-app-alert bg-app-alert/8 px-[14px] py-[10px] text-[12px] leading-[18px] text-app-alert"
          >
            <span className="inline-flex items-start gap-[8px]">
              <Glyph name="lock" size={14} className="mt-[2px]" />
              <span>
                You missed a payment on {a.default_plans_open === 1 ? "1 plan" : `${a.default_plans_open} plans`}. Your
                account cannot buy or borrow until you pay it.
              </span>
            </span>
            <Link href="/plans" className="inline-flex">
              <ActionButton label="Pay overdue plans" hoverLabel="Open my plans" tone="primary" size="small" />
            </Link>
          </div>
        )}

        <div className="grid grid-cols-4 gap-[12px] tablet:grid-cols-2 phone:grid-cols-2">
          <MetricTile
            icon="card"
            label="Free to spend"
            value={formatTusdt(free)}
            unit={`of ${formatTusdt(limit, 0)} tUSDT`}
            tone={a.blocked ? "alert" : "accent"}
            barPct={limit > 0n ? Number((free * 100n) / limit) : 0}
          />
          <MetricTile icon="wallet" label="Balance" value={formatTusdt(a.balance)} unit="tUSDT" />
          <MetricTile icon="layers" label="Tier" value={`${account.tier}`} unit={`${a.on_time} on time`} />
          <Link href="/plans" className="app-focus group flex" aria-label={`Open plans: ${openPlans ?? "loading"}. View my plans`}>
            <span className="flex w-full flex-col transition-opacity group-hover:opacity-85">
              <MetricTile icon="activity" label="Open plans" value={openPlans ?? "…"} unit="View →" />
            </span>
          </Link>
        </div>

        <p className="arche-mono text-[12px] leading-[18px] text-app-muted">
          {nextLimit && paymentsLeft > 0
            ? `${paymentsLeft} more on-time ${paymentsLeft === 1 ? "payment raises" : "payments raise"} your credit limit to ${formatTusdt(nextLimit, 0)} tUSDT.`
            : "You have the highest credit limit."}{" "}
          Your balance pays installments, so keep enough tUSDT in it.
        </p>

        <div className="flex flex-wrap items-center justify-between gap-[12px] border border-dashed border-arche-line bg-white px-[14px] py-[12px]">
          <div className="flex min-w-0 items-start gap-[10px]">
            <Glyph
              name={a.autodebit ? "bolt" : "clock"}
              size={16}
              className={`mt-[2px] ${a.autodebit ? "text-arche-accent" : "text-app-muted"}`}
            />
            <div className="min-w-0">
              <div id="autodebit-label" className="arche-mono text-[12px] font-semibold text-black">
                Automatic payments
              </div>
              <div className="arche-mono text-[12px] leading-[18px] text-app-muted">
                {a.autodebit
                  ? "On: each installment is paid from your balance when it is due."
                  : "Off: you pay each installment yourself on the plan page."}
              </div>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={a.autodebit}
            aria-labelledby="autodebit-label"
            disabled={setAutodebit.isPending}
            onClick={() => void toggleAutodebit()}
            className={`app-focus arche-mono inline-flex h-[30px] w-[74px] cursor-pointer items-center border p-[3px] transition-colors disabled:cursor-wait disabled:opacity-60 ${
              a.autodebit ? "justify-end border-arche-accent bg-arche-accent" : "justify-start border-arche-line bg-arche-bg"
            }`}
          >
            <span className="inline-flex h-[22px] items-center bg-white px-[6px] text-[10px] font-semibold uppercase tracking-[0.04em] text-black">
              {setAutodebit.isPending ? "…" : a.autodebit ? "On" : "Off"}
            </span>
          </button>
          {autodebitError && (
            <p role="alert" className="arche-mono w-full text-[12px] text-app-alert">
              {autodebitError}
            </p>
          )}
        </div>
      </div>
    </Panel>
  );
}
