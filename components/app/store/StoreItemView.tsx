"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  ActionButton,
  AddressName,
  Badge,
  Glyph,
  PageHead,
  Panel,
  Table,
  TxStep,
  type TxStepState,
} from "@/components/app/ui";
import { Square } from "@/components/arche/primitives/Square";
import { queryOrder } from "@/lib/chain";
import { DEPLOYMENT } from "@/lib/deployment";
import { useAccount, useCheckout, useProtocolConfig } from "@/lib/hooks/useNoctis";
import { formatTusdt } from "@/lib/noctis";
import { allowedTenors, previewPlan } from "@/lib/plan-preview";
import { STORE_NAME, findItem } from "@/lib/store-catalog";
import { useNoctisWallet } from "@/lib/wallet";

/** Deployed `paylater_fee_bps_per_month` (spec §5.1), used until the config query answers. */
const FALLBACK_FEE_BPS: Record<number, number> = { 1: 0, 3: 0, 6: 260, 12: 260 };

export function StoreItemView({ slug }: { slug: string }) {
  const item = findItem(slug);
  const { noctisAddress } = useNoctisWallet();
  const account = useAccount(noctisAddress);
  const config = useProtocolConfig();
  const checkout = useCheckout();
  const [pickedTenor, setPickedTenor] = useState<number | null>(null);
  const [orderId, setOrderId] = useState<string | null>(null);
  const [txState, setTxState] = useState<TxStepState>({ status: "idle" });
  const order = useQuery({
    queryKey: ["noctis", "order", DEPLOYMENT.merchant, orderId],
    queryFn: () => queryOrder(DEPLOYMENT.merchant, orderId ?? ""),
    enabled: txState.status === "done" && orderId !== null,
    refetchInterval: (query) => (query.state.data ? false : 3_000),
  });

  if (!item) return null;

  const minInstallment = BigInt(config.data?.min_installment ?? DEPLOYMENT.params.minInstallment);
  const tenors = allowedTenors(item.price, minInstallment);
  const tenor = pickedTenor ?? (tenors.includes(3) ? 3 : tenors[0]);
  if (tenor === undefined) {
    return (
      <PageHead eyebrow="STORE · ITEM" title={item.name}>
        This item costs less than {formatTusdt(minInstallment)} tUSDT per installment, the contract minimum, so no
        tenor fits it.
      </PageHead>
    );
  }
  const feeBps =
    config.data?.paylater_fees.find((f) => f.tenor === tenor)?.bps_per_month ?? FALLBACK_FEE_BPS[tenor] ?? 0;
  const merchantFeeBps = config.data?.merchant_fee_bps ?? 300;
  const monthSeconds = config.data?.month_seconds ?? DEPLOYMENT.params.monthSeconds;
  const preview = previewPlan(item.price, tenor, feeBps, merchantFeeBps);
  const acc = account.data;

  const gate = !noctisAddress
    ? "Connect your ME ID wallet and derive your Noctis identity first."
    : account.isLoading
      ? null
      : !acc
        ? "Open your anonymous Noctis account first."
        : null;
  const blocker = acc?.account.blocked
    ? "Account blocked · repay the defaulted plan on /checkout."
    : acc && BigInt(acc.free_limit) < item.price
      ? `Over your free limit of ${formatTusdt(acc.free_limit)} tUSDT.`
      : null;

  /**
   * One order id per item view, kept across retries: a retry after a lost answer then hits DuplicateOrder, which the
   * checkout hook reports as done when the chain shows this account's plan, instead of opening a second plan.
   */
  async function payLater() {
    if (!item || tenor === undefined) return;
    const id = orderId ?? crypto.randomUUID();
    setOrderId(id);
    setTxState({ status: "mining" });
    try {
      const res = await checkout.mutateAsync({ merchant: DEPLOYMENT.merchant, orderId: id, price: item.price, tenor });
      setTxState({ status: "done", hash: res.txHash });
    } catch (err) {
      setTxState({ status: "failed", message: err instanceof Error ? err.message : "Checkout failed." });
    }
  }

  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead eyebrow="STORE · ITEM" title={item.name}>
        {item.description}
      </PageHead>
      <div className="-mt-[16px] flex flex-wrap items-center gap-[8px]">
        <Link href="/store" className="inline-flex">
          <ActionButton label="← Store" hoverLabel="All items" tone="secondary" size="small" />
        </Link>
        <Badge tone="neutral">1 month = {Math.round(monthSeconds / 60)} min</Badge>
      </div>

      <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
        <Panel eyebrow="Pay later" title="Choose a tenor" className="lg:col-span-7">
          <div className="flex flex-col gap-[16px]">
            <div className="arche-mono flex flex-wrap items-center gap-[10px] text-[12px] text-app-muted">
              <span className="app-num text-[32px] leading-none font-semibold tracking-[-0.04em] text-black">
                {formatTusdt(item.price)}
              </span>
              <span>tUSDT from</span>
              <AddressName address={DEPLOYMENT.merchant} label={STORE_NAME} />
            </div>

            <div className="grid grid-cols-4 gap-[8px] phone:grid-cols-2" role="radiogroup" aria-label="Tenor">
              {tenors.map((t) => {
                const active = t === tenor;
                const bps = config.data?.paylater_fees.find((f) => f.tenor === t)?.bps_per_month ?? FALLBACK_FEE_BPS[t] ?? 0;
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    disabled={checkout.isPending}
                    onClick={() => setPickedTenor(t)}
                    className={`app-focus arche-mono relative flex cursor-pointer flex-col gap-[10px] p-[12px] text-left transition-colors ${
                      active ? "bg-arche-accent text-white" : "bg-white text-black hover:bg-arche-accent/[0.04]"
                    }`}
                  >
                    <Square tone={active ? "white" : "accent"} />
                    <span className="relative flex items-baseline justify-between gap-[6px]">
                      <span className="text-[13px] font-semibold uppercase">{t} MO</span>
                      <span className={`text-[11px] ${active ? "text-white/85" : "text-app-muted"}`}>{bps / 100}%/mo</span>
                    </span>
                    <span className="relative flex items-center gap-[2px]" aria-hidden>
                      {Array.from({ length: t }, (_, i) => (
                        <span key={i} className={`h-[6px] flex-1 ${active ? "bg-white/85" : i === 0 ? "bg-arche-accent" : "bg-black/15"}`} />
                      ))}
                    </span>
                  </button>
                );
              })}
            </div>
            {tenors.length < 4 && (
              <span className="arche-mono text-[11px] text-app-faint">
                Longer tenors need at least {formatTusdt(minInstallment)} tUSDT per installment.
              </span>
            )}

            {gate ? (
              <div className="relative flex flex-wrap items-center justify-between gap-[12px] bg-arche-bg px-[18px] py-[14px]">
                <Square tone="accent" className="pointer-events-none" />
                <span className="arche-mono relative inline-flex items-center gap-[10px] text-[12px] text-black">
                  <Glyph name="key" size={16} className="text-arche-accent" />
                  {gate}
                </span>
                <Link href="/account" className="relative inline-flex">
                  <ActionButton label="Open Account" hoverLabel="/account →" tone="primary" size="small" />
                </Link>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-[12px]">
                <ActionButton
                  size="large"
                  tone="primary"
                  label={checkout.isPending ? "Executing…" : `Pay later · ${formatTusdt(preview.installments[0])} × ${tenor}`}
                  hoverLabel="Gasless checkout"
                  disabled={checkout.isPending || !acc || !config.data || Boolean(blocker) || txState.status === "done"}
                  onClick={() => void payLater()}
                />
                {blocker && (
                  <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] text-app-muted">
                    <Glyph name="alert" size={13} className="text-app-expired" />
                    {blocker}
                  </span>
                )}
              </div>
            )}

            {txState.status !== "idle" && (
              <ol>
                <TxStep index={1} label="checkout" state={txState} detail={orderId ? `order ${orderId}` : undefined} />
              </ol>
            )}

            {txState.status === "done" && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-[10px] border border-arche-accent bg-arche-accent/6 px-[12px] py-[9px]"
              >
                <span className="arche-mono inline-flex items-center gap-[8px] text-[12px] text-black">
                  <Glyph name="check" size={14} className="text-arche-accent" />
                  Plan opened · the store got {formatTusdt(preview.merchantGets)} tUSDT
                </span>
                {order.data ? (
                  <Link href={`/plan/${order.data.id}`} className="arche-mono app-link text-[12px]">
                    View plan #{order.data.id} →
                  </Link>
                ) : (
                  <span className="arche-mono text-[12px] text-app-faint">Finding the plan…</span>
                )}
              </div>
            )}
          </div>
        </Panel>

        <Panel eyebrow="Schedule" title="Preview" className="lg:col-span-5">
          <div className="flex flex-col gap-[14px]">
            <div className="flex items-baseline gap-[8px]">
              <span className="arche-mono app-num text-[44px] leading-none font-semibold tracking-[-0.04em] text-arche-accent phone:text-[34px]">
                {formatTusdt(preview.installments[0])}
              </span>
              <span className="arche-mono text-[12px] text-app-faint">tUSDT / mo × {tenor}</span>
            </div>

            <div className="grid grid-cols-3 gap-[8px]">
              {[
                { label: "Fee", value: preview.fee },
                { label: "Total", value: preview.total },
                { label: `Merchant ${(10_000 - merchantFeeBps) / 100}%`, value: preview.merchantGets },
              ].map((cell) => (
                <div key={cell.label} className="border border-dashed border-arche-line bg-app-wash px-[10px] py-[8px]">
                  <div className="arche-mono text-[9px] uppercase tracking-[0.06em] text-app-faint">{cell.label}</div>
                  <div className="arche-mono app-num mt-[3px] text-[13px] font-semibold text-black">{formatTusdt(cell.value)}</div>
                </div>
              ))}
            </div>

            <Table>
              <thead>
                <tr>
                  <th>#</th>
                  <th>Due after</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {preview.installments.map((amount, k) => (
                  <tr key={k}>
                    <td className="font-medium text-black">{String(k + 1).padStart(2, "0")}</td>
                    <td className="text-app-muted">{Math.round(((k + 1) * monthSeconds) / 60)} min</td>
                    <td className="text-right font-medium text-black">{formatTusdt(amount, 6)} tUSDT</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </div>
        </Panel>
      </div>
    </div>
  );
}
