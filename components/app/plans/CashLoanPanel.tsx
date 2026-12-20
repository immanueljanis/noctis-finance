"use client";

import { useState } from "react";
import { ActionButton, Glyph, Panel, TxStep, type TxStepState } from "@/components/app/ui";
import { DEPLOYMENT } from "@/lib/deployment";
import { useBorrow, useProtocolConfig } from "@/lib/hooks/useNoctis";
import { formatTusdt, parseTusdt, type AccountResponse } from "@/lib/noctis";
import { TENORS, previewPlan } from "@/lib/plan-preview";
import { feeRateText, minutesText, monthsText } from "@/lib/plans";
import { TenorPicker } from "./TenorPicker";

/** Deployed `cash_fee_bps_per_month`, used until the config query answers. */
const FALLBACK_CASH_FEE_BPS = 260;

/** Borrow tUSDT into the private account balance and pay it back in monthly payments. Opens at tier 1. */
export function CashLoanPanel({ account }: { account: AccountResponse }) {
  const config = useProtocolConfig();
  const borrow = useBorrow();
  const [amountText, setAmountText] = useState("10");
  const [tenor, setTenor] = useState(3);
  const [txState, setTxState] = useState<TxStepState>({ status: "idle" });

  const feeBps = config.data?.cash_fee_bps_per_month ?? FALLBACK_CASH_FEE_BPS;
  const monthSeconds = config.data?.month_seconds ?? DEPLOYMENT.params.monthSeconds;
  const minInstallment = BigInt(config.data?.min_installment ?? DEPLOYMENT.params.minInstallment);
  const amount = parseTusdt(amountText);
  const preview = previewPlan(amount ?? 0n, tenor, feeBps, 0);
  const freeCash = BigInt(account.free_cash_limit);
  const minAmount = minInstallment * BigInt(tenor);

  const reason = account.account.blocked
    ? "A missed payment blocks new loans."
    : account.tier < 1
      ? `Cash loans open after 3 on-time payments. You have made ${account.account.on_time}.`
      : !amount
        ? "Enter an amount, for example 10."
        : amount < minAmount
          ? `${monthsText(tenor)} needs at least ${formatTusdt(minAmount)} tUSDT.`
          : amount > freeCash
            ? `You can borrow up to ${formatTusdt(freeCash)} tUSDT now.`
            : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (reason || !amount) return;
    setTxState({ status: "mining" });
    try {
      const res = await borrow.mutateAsync({ amount, tenor });
      setTxState({ status: "done", hash: res.txHash });
    } catch (err) {
      setTxState({ status: "failed", message: err instanceof Error ? err.message : "The loan failed." });
    }
  }

  return (
    <Panel
      eyebrow="Cash loan"
      title="Borrow cash"
      description={`Get tUSDT in your private account balance now. Pay it back in monthly payments. Fee: ${feeRateText(feeBps)}.`}
    >
      <form onSubmit={(e) => void submit(e)} className="grid grid-cols-1 gap-[20px] lg:grid-cols-12">
        <div className="flex flex-col gap-[16px] lg:col-span-7">
          <div className="flex flex-col gap-[6px]">
            <div className="flex items-center justify-between gap-[8px]">
              <label htmlFor="cash-amount" className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-faint">
                Amount (tUSDT)
              </label>
              {freeCash > 0n && (
                <button
                  type="button"
                  onClick={() => setAmountText(formatTusdt(freeCash, 6).replace(/\.?0+$/, "") || "0")}
                  className="app-focus arche-mono cursor-pointer text-[11px] uppercase text-arche-accent underline decoration-dashed underline-offset-4"
                >
                  Up to {formatTusdt(freeCash)}
                </button>
              )}
            </div>
            <input
              id="cash-amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              placeholder="10.00"
              className="wl-field h-[44px] w-full px-[12px] text-[13px]"
            />
          </div>

          <div className="flex flex-col gap-[8px]">
            <span className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-faint">Pay back over</span>
            <TenorPicker
              label="Pay back over"
              tenors={TENORS}
              value={tenor}
              onChange={setTenor}
              feeBps={() => feeBps}
              disabled={borrow.isPending}
            />
          </div>

          <div className="flex flex-wrap items-center gap-[12px] pt-[2px]">
            <ActionButton
              type="submit"
              size="large"
              tone="accent"
              label={borrow.isPending ? "Borrowing…" : amount ? `Borrow ${formatTusdt(amount)} tUSDT` : "Borrow"}
              hoverLabel="Into your balance"
              disabled={borrow.isPending || Boolean(reason)}
            />
            {reason && (
              <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] text-app-muted">
                <Glyph name="alert" size={13} className="text-app-expired" />
                {reason}
              </span>
            )}
          </div>

          {txState.status !== "idle" && (
            <ol>
              <TxStep
                index={1}
                label="Cash loan"
                state={txState}
                detail={
                  txState.status === "done"
                    ? `The cash is in your balance. Your first payment is due in about ${minutesText(monthSeconds)}.`
                    : undefined
                }
              />
            </ol>
          )}
        </div>

        <div className="flex flex-col gap-[14px] border border-dashed border-arche-line bg-white p-[18px] lg:col-span-5">
          <span className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-faint">Each payment</span>
          <div className="flex items-baseline gap-[8px]">
            <span className="arche-mono app-num text-[44px] leading-none font-semibold tracking-[-0.04em] text-arche-accent phone:text-[34px]">
              {formatTusdt(preview.installments[0])}
            </span>
            <span className="arche-mono text-[12px] text-app-faint">tUSDT a month × {tenor}</span>
          </div>
          <div className="grid grid-cols-2 gap-[8px]">
            {[
              { label: "Fee", value: preview.fee },
              { label: "You pay back", value: preview.total },
            ].map((cell) => (
              <div key={cell.label} className="border border-dashed border-arche-line bg-app-wash px-[10px] py-[8px]">
                <div className="arche-mono text-[9px] uppercase tracking-[0.06em] text-app-faint">{cell.label}</div>
                <div className="arche-mono app-num mt-[3px] text-[13px] font-semibold text-black">
                  {formatTusdt(cell.value)}
                </div>
              </div>
            ))}
          </div>
        </div>
      </form>
    </Panel>
  );
}
