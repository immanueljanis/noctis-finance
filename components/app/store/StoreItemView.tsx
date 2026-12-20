"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import {
  ActionButton,
  AddressName,
  Glyph,
  PageHead,
  Panel,
  Table,
  TxStep,
  type TxStepState,
} from "@/components/app/ui";
import { AccountGate } from "@/components/app/plans/AccountGate";
import { HalftoneImage } from "@/components/arche/primitives/HalftoneImage";
import { TenorPicker } from "@/components/app/plans/TenorPicker";
import { queryOrder } from "@/lib/chain";
import { DEPLOYMENT } from "@/lib/deployment";
import { useAccountStatus } from "@/lib/hooks/useAccountStatus";
import { useCheckout, useProtocolConfig } from "@/lib/hooks/useNoctis";
import { formatTusdt } from "@/lib/noctis";
import { allowedTenors, previewPlan } from "@/lib/plan-preview";
import { demoTimeNote, minutesText, monthsText, storeOrderId } from "@/lib/plans";
import { STORE_NAME, findItem, storeImage } from "@/lib/store-catalog";

/** Deployed `paylater_fee_bps_per_month` (spec §5.1), used until the config query answers. */
const FALLBACK_FEE_BPS: Record<number, number> = { 1: 0, 3: 0, 6: 260, 12: 260 };

export function StoreItemView({ slug }: { slug: string }) {
  const item = findItem(slug);
  const { status, account: acc, failed, retry } = useAccountStatus();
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
        This item costs less than {formatTusdt(minInstallment)} tUSDT per payment, the minimum, so Pay Later cannot
        split it.
      </PageHead>
    );
  }
  const feeBpsOf = (t: number) =>
    config.data?.paylater_fees.find((f) => f.tenor === t)?.bps_per_month ?? FALLBACK_FEE_BPS[t] ?? 0;
  const merchantFeeBps = config.data?.merchant_fee_bps ?? 300;
  const monthSeconds = config.data?.month_seconds ?? DEPLOYMENT.params.monthSeconds;
  const preview = previewPlan(item.price, tenor, feeBpsOf(tenor), merchantFeeBps);

  const blocker = acc?.account.blocked
    ? "A missed payment blocks your account. Pay it on My Plans first."
    : acc && BigInt(acc.free_limit) < item.price
      ? `You can spend up to ${formatTusdt(acc.free_limit)} tUSDT now, less than this price.`
      : null;

  /**
   * One order id per item view, kept across retries: a retry after a lost answer then hits DuplicateOrder, which the
   * checkout hook reports as done when the chain shows this account's plan, instead of opening a second plan.
   */
  async function payLater() {
    if (!item || tenor === undefined) return;
    const id = orderId ?? storeOrderId(item.slug, crypto.randomUUID());
    setOrderId(id);
    setTxState({ status: "mining" });
    try {
      const res = await checkout.mutateAsync({ merchant: DEPLOYMENT.merchant, orderId: id, price: item.price, tenor });
      setTxState({ status: "done", hash: res.txHash });
    } catch (err) {
      setTxState({ status: "failed", message: err instanceof Error ? err.message : "The purchase failed." });
    }
  }

  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead
        eyebrow="STORE · ITEM"
        title={item.name}
        aside={
          <div className="w-[360px] max-w-full overflow-hidden border border-dashed border-arche-line bg-white">
            <HalftoneImage src={storeImage(item.slug)} alt={item.imageAlt} width={960} height={640} priority />
          </div>
        }
      >
        {item.description}
      </PageHead>
      <div className="-mt-[16px] flex flex-wrap items-center gap-[12px]">
        <Link href="/store" className="inline-flex">
          <ActionButton label="← Store" hoverLabel="All items" tone="secondary" size="small" />
        </Link>
        <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] text-app-muted">
          <Glyph name="clock" size={13} className="text-arche-accent" />
          {demoTimeNote(monthSeconds)}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
        <Panel eyebrow="Pay later" title="Choose how many months" className="lg:col-span-7">
          <div className="flex flex-col gap-[16px]">
            <div className="arche-mono flex flex-wrap items-center gap-[10px] text-[12px] text-app-muted">
              <span className="app-num text-[32px] leading-none font-semibold tracking-[-0.04em] text-black">
                {formatTusdt(item.price)}
              </span>
              <span>tUSDT from</span>
              <AddressName address={DEPLOYMENT.merchant} label={STORE_NAME} />
            </div>

            <TenorPicker
              label="Plan length"
              tenors={tenors}
              value={tenor}
              onChange={setPickedTenor}
              feeBps={feeBpsOf}
              disabled={checkout.isPending || txState.status === "done"}
            />
            {tenors.length < 4 && (
              <span className="arche-mono text-[11px] text-app-faint">
                Longer plans need at least {formatTusdt(minInstallment)} tUSDT per payment.
              </span>
            )}

            {status !== "ready" ? (
              <AccountGate status={status} unlockLabel="Unlock to pay later" onRetry={failed ? retry : undefined} />
            ) : (
              <div className="flex flex-wrap items-center gap-[12px]">
                <ActionButton
                  size="large"
                  tone="primary"
                  label={checkout.isPending ? "Confirming…" : "Buy with Pay Later"}
                  hoverLabel={`${tenor} × ${formatTusdt(preview.installments[0])} tUSDT`}
                  disabled={checkout.isPending || !acc || !config.data || Boolean(blocker) || txState.status === "done"}
                  onClick={() => void payLater()}
                />
                {blocker && (
                  <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] text-app-muted">
                    <Glyph name="alert" size={13} className="text-app-expired" />
                    {blocker}
                  </span>
                )}
                {acc?.account.blocked && (
                  <Link href="/plans" className="arche-mono app-link text-[12px]">
                    Go to My Plans →
                  </Link>
                )}
              </div>
            )}

            {txState.status !== "idle" && (
              <ol>
                <TxStep index={1} label="Pay Later purchase" state={txState} />
              </ol>
            )}

            {txState.status === "done" && (
              <div
                role="status"
                className="flex flex-col gap-[12px] border border-arche-accent bg-arche-accent/6 px-[16px] py-[14px]"
              >
                <p className="arche-mono flex items-start gap-[8px] text-[13px] leading-[20px] text-black">
                  <Glyph name="check" size={16} className="mt-[2px] text-arche-accent" />
                  <span>
                    Bought. {STORE_NAME} got {formatTusdt(preview.merchantGets)} tUSDT now. Your first payment of{" "}
                    {formatTusdt(preview.installments[0])} tUSDT is due in about {minutesText(monthSeconds)}.
                  </span>
                </p>
                <div className="arche-mono flex flex-wrap items-center gap-[16px] text-[12px]">
                  {order.data ? (
                    <Link href={`/plan/${order.data.id}`} className="app-link">
                      View this plan →
                    </Link>
                  ) : (
                    <span className="text-app-faint">Finding your plan…</span>
                  )}
                  <Link href="/plans" className="app-link">
                    All my plans →
                  </Link>
                </div>
              </div>
            )}
          </div>
        </Panel>

        <Panel eyebrow="Schedule" title="Your payments" className="lg:col-span-5">
          <div className="flex flex-col gap-[14px]">
            <div className="flex items-baseline gap-[8px]">
              <span className="arche-mono app-num text-[44px] leading-none font-semibold tracking-[-0.04em] text-arche-accent phone:text-[34px]">
                {formatTusdt(preview.installments[0])}
              </span>
              <span className="arche-mono text-[12px] text-app-faint">
                tUSDT a month for {monthsText(tenor)}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-[8px]">
              {[
                { label: "Fee", value: preview.fee },
                { label: "You pay", value: preview.total },
                { label: `Store gets ${(10_000 - merchantFeeBps) / 100}%`, value: preview.merchantGets },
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
                  <th>Payment</th>
                  <th>Due in</th>
                  <th className="text-right">Amount</th>
                </tr>
              </thead>
              <tbody>
                {preview.installments.map((amount, k) => (
                  <tr key={k}>
                    <td className="font-medium text-black">{String(k + 1).padStart(2, "0")}</td>
                    <td className="text-app-muted">{minutesText((k + 1) * monthSeconds)}</td>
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
