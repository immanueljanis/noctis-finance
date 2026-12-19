"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  ActionButton,
  AddressName,
  Badge,
  Countdown,
  Glyph,
  Loading,
  MetricTile,
  PageHead,
  Panel,
  PlanStatusBadge,
  SplitBar,
  Table,
  TxStep,
  shortAddress,
  useNow,
  type SplitSegment,
  type TxStepState,
} from "@/components/app/ui";
import { Square } from "@/components/arche/primitives/Square";
import { DEPLOYMENT } from "@/lib/deployment";
import {
  useAccount,
  useBorrow,
  useCheckout,
  useMarkDefault,
  useMerchants,
  useOpenPlans,
  usePayInstallment,
  usePlans,
  useProtocolConfig,
} from "@/lib/hooks/useNoctis";
import { formatTusdt, nextUnpaid, parseTusdt, type Plan } from "@/lib/noctis";
import { useNoctisWallet } from "@/lib/wallet";

const FALLBACK_PAYLATER_FEES = [
  { tenor: 1, bps_per_month: 0 },
  { tenor: 3, bps_per_month: 0 },
  { tenor: 6, bps_per_month: 260 },
  { tenor: 12, bps_per_month: 260 },
];

function formatBpsRate(bps: number): string {
  if (bps === 0) return "0%";
  const pct = bps / 100;
  return `${pct % 1 === 0 ? pct.toFixed(0) : pct.toFixed(1)}%`;
}

function formatDueClock(unixSec: number): string {
  const d = new Date(unixSec * 1_000);
  const hh = String(d.getUTCHours()).padStart(2, "0");
  const mm = String(d.getUTCMinutes()).padStart(2, "0");
  const ss = String(d.getUTCSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

function safeBigInt(val: string | undefined): bigint {
  if (!val) return 0n;
  try {
    return BigInt(val);
  } catch {
    return 0n;
  }
}

function toTusdtNumber(val: bigint): number {
  return Number(val) / 1_000_000;
}

function TenorCard({
  tenor,
  bps,
  active,
  onClick,
}: {
  tenor: number;
  bps: number;
  active: boolean;
  onClick: () => void;
}) {
  const ticks = Math.max(1, Math.min(12, tenor));
  return (
    <button
      type="button"
      onClick={onClick}
      className={`app-focus arche-mono relative flex cursor-pointer flex-col items-stretch justify-between gap-[10px] p-[12px] text-left transition-colors ${
        active
          ? "bg-arche-accent text-white"
          : "bg-white text-black hover:bg-arche-accent/[0.04]"
      }`}
    >
      <Square tone={active ? "white" : "accent"} />
      <div className="relative flex items-baseline justify-between gap-[6px]">
        <span className="text-[13px] font-semibold uppercase">{tenor} MO</span>
        <span
          className={`text-[11px] ${
            active ? "text-white/85" : bps === 0 ? "text-arche-accent font-medium" : "text-app-muted"
          }`}
        >
          {formatBpsRate(bps)}
        </span>
      </div>
      {/* Mini segmented installment tick bar */}
      <div
        className="relative flex items-center gap-[2px]"
        aria-label={`${tenor} installments`}
      >
        {Array.from({ length: ticks }).map((_, i) => (
          <span
            key={i}
            className={`h-[6px] flex-1 ${
              active ? "bg-white/85" : i === 0 ? "bg-arche-accent" : "bg-black/15"
            }`}
          />
        ))}
      </div>
    </button>
  );
}

export function CheckoutConsole() {
  const { meAddress, noctisAddress, deriving, deriveIdentity } = useNoctisWallet();
  const account = useAccount(noctisAddress);
  const plans = usePlans(noctisAddress);
  const openPlans = useOpenPlans();
  const merchants = useMerchants();
  const config = useProtocolConfig();
  const nowMs = useNow();

  const checkoutMut = useCheckout();
  const borrowMut = useBorrow();
  const payInstMut = usePayInstallment();
  const markDefaultMut = useMarkDefault();

  const [tab, setTab] = useState<"paylater" | "cash">("paylater");

  // Pay Later form state
  const [selectedMerchant, setSelectedMerchant] = useState<string>("");
  const [orderId, setOrderId] = useState<string>("");
  const [priceInput, setPriceInput] = useState<string>("15");
  const [paylaterTenor, setPaylaterTenor] = useState<number>(3);
  const [checkoutState, setCheckoutState] = useState<TxStepState>({ status: "idle" });

  // Cash Borrow form state
  const [cashInput, setCashInput] = useState<string>("10");
  const [cashTenor, setCashTenor] = useState<number>(3);
  const [borrowState, setBorrowState] = useState<TxStepState>({ status: "idle" });

  // Repayment state per plan
  const [payStateByPlan, setPayStateByPlan] = useState<Record<number, TxStepState>>({});
  const [payingPlanId, setPayingPlanId] = useState<number | null>(null);
  const [planFilter, setPlanFilter] = useState<"all" | "open" | "default" | "paid">("all");
  const [expandedPlans, setExpandedPlans] = useState<Record<number, boolean>>({});

  // Default enforcement state
  const [defaultTarget, setDefaultTarget] = useState<string>("");
  const [defaultState, setDefaultState] = useState<TxStepState>({ status: "idle" });

  // Auto-select first merchant once loaded
  useEffect(() => {
    if (!selectedMerchant && merchants.data && merchants.data.length > 0) {
      setSelectedMerchant(merchants.data[0].address);
    }
  }, [merchants.data, selectedMerchant]);

  const accData = account.data;
  const hasAccount = Boolean(accData);
  const paylaterFees = config.data?.paylater_fees?.length ? config.data.paylater_fees : FALLBACK_PAYLATER_FEES;
  const cashFeeBps = config.data?.cash_fee_bps_per_month ?? 260;
  const merchantFeeBps = config.data?.merchant_fee_bps ?? 300;
  const monthSeconds = config.data?.month_seconds ?? DEPLOYMENT.params.monthSeconds;
  const graceSeconds = config.data?.grace_seconds ?? DEPLOYMENT.params.graceSeconds;
  const minInstallment = safeBigInt(config.data?.min_installment ?? DEPLOYMENT.params.minInstallment);

  const merchantMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of merchants.data ?? []) {
      map.set(m.address, m.name);
    }
    return map;
  }, [merchants.data]);

  const freeLimit = safeBigInt(accData?.free_limit);
  const totalLimit = safeBigInt(accData?.limit);
  const freeCashLimit = safeBigInt(accData?.free_cash_limit);
  const totalCashLimit = safeBigInt(accData?.cash_limit);
  const accountBalance = safeBigInt(accData?.account.balance);

  // Pay Later math (exact contract formula from money.rs)
  const parsedPrice = parseTusdt(priceInput);
  const selectedPaylaterBps =
    paylaterFees.find((t) => t.tenor === paylaterTenor)?.bps_per_month ?? 0;

  const paylaterCalc = useMemo(() => {
    const principal = parsedPrice ?? 0n;
    const fee = (principal * BigInt(selectedPaylaterBps) * BigInt(paylaterTenor)) / 10_000n;
    const total = principal + fee;
    const n = BigInt(paylaterTenor);
    const perPeriod = n > 0n ? total / n : 0n;
    const remainder = n > 0n ? total - perPeriod * n : 0n;
    const merchantFee = (principal * BigInt(merchantFeeBps)) / 10_000n;
    const merchantPayout = principal - merchantFee;
    const minPrincipal = minInstallment * n;
    return {
      principal,
      fee,
      total,
      perPeriod,
      lastInstallment: perPeriod + remainder,
      merchantFee,
      merchantPayout,
      minPrincipal,
    };
  }, [parsedPrice, selectedPaylaterBps, paylaterTenor, merchantFeeBps, minInstallment]);

  const paylaterError = useMemo(() => {
    if (!hasAccount) return "Open account first";
    if (accData?.account.blocked) return "Account blocked · repay default";
    if (!selectedMerchant) return "Select a merchant";
    if (!orderId.trim()) return "Enter order ID";
    if (!parsedPrice || parsedPrice <= 0n) return "Enter valid price";
    if (parsedPrice < paylaterCalc.minPrincipal) {
      return `Min ${formatTusdt(paylaterCalc.minPrincipal)} tUSDT for ${paylaterTenor}m`;
    }
    if (parsedPrice > freeLimit) {
      return `Exceeds free limit (${formatTusdt(freeLimit)})`;
    }
    return null;
  }, [hasAccount, accData, selectedMerchant, orderId, parsedPrice, paylaterCalc.minPrincipal, paylaterTenor, freeLimit]);

  // Cash Borrow math
  const parsedCash = parseTusdt(cashInput);
  const cashCalc = useMemo(() => {
    const principal = parsedCash ?? 0n;
    const fee = (principal * BigInt(cashFeeBps) * BigInt(cashTenor)) / 10_000n;
    const total = principal + fee;
    const n = BigInt(cashTenor);
    const perPeriod = n > 0n ? total / n : 0n;
    const remainder = n > 0n ? total - perPeriod * n : 0n;
    const minPrincipal = minInstallment * n;
    return {
      principal,
      fee,
      total,
      perPeriod,
      lastInstallment: perPeriod + remainder,
      minPrincipal,
    };
  }, [parsedCash, cashFeeBps, cashTenor, minInstallment]);

  const cashError = useMemo(() => {
    if (!hasAccount) return "Open account first";
    if (accData?.account.blocked) return "Account blocked";
    if ((accData?.tier ?? 0) < 1) {
      return "Tier 1 required (3 on-time payments)";
    }
    if (!parsedCash || parsedCash <= 0n) return "Enter valid amount";
    if (parsedCash < cashCalc.minPrincipal) {
      return `Min ${formatTusdt(cashCalc.minPrincipal)} tUSDT for ${cashTenor}m`;
    }
    if (parsedCash > freeCashLimit) {
      return `Exceeds cash limit (${formatTusdt(freeCashLimit)})`;
    }
    return null;
  }, [hasAccount, accData, parsedCash, cashCalc.minPrincipal, cashTenor, freeCashLimit]);

  const paylaterSplit: SplitSegment[] = useMemo(
    () => [
      {
        key: "principal",
        label: "Principal",
        value: toTusdtNumber(paylaterCalc.principal),
        displayValue: `${formatTusdt(paylaterCalc.principal)}`,
        tone: "accent",
      },
      {
        key: "fee",
        label: "Fee",
        value: toTusdtNumber(paylaterCalc.fee),
        displayValue: `${formatTusdt(paylaterCalc.fee)}`,
        tone: "ink",
      },
    ],
    [paylaterCalc.principal, paylaterCalc.fee],
  );

  const cashSplit: SplitSegment[] = useMemo(
    () => [
      {
        key: "principal",
        label: "Principal",
        value: toTusdtNumber(cashCalc.principal),
        displayValue: `${formatTusdt(cashCalc.principal)}`,
        tone: "accent",
      },
      {
        key: "fee",
        label: "Fee",
        value: toTusdtNumber(cashCalc.fee),
        displayValue: `${formatTusdt(cashCalc.fee)}`,
        tone: "ink",
      },
    ],
    [cashCalc.principal, cashCalc.fee],
  );

  const generateRandomOrderId = () => {
    const num = Math.floor(100_000 + Math.random() * 900_000);
    setOrderId(`ORD-${num}`);
  };

  const handleCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (paylaterError || !parsedPrice) return;
    setCheckoutState({ status: "mining" });
    try {
      const res = await checkoutMut.mutateAsync({
        merchant: selectedMerchant,
        orderId: orderId.trim(),
        price: parsedPrice,
        tenor: paylaterTenor,
      });
      setCheckoutState({ status: "done", hash: res.txHash });
      setOrderId("");
    } catch (err) {
      setCheckoutState({
        status: "failed",
        message: err instanceof Error ? err.message : "Checkout failed.",
      });
    }
  };

  const handleBorrow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cashError || !parsedCash) return;
    setBorrowState({ status: "mining" });
    try {
      const res = await borrowMut.mutateAsync({
        amount: parsedCash,
        tenor: cashTenor,
      });
      setBorrowState({ status: "done", hash: res.txHash });
    } catch (err) {
      setBorrowState({
        status: "failed",
        message: err instanceof Error ? err.message : "Borrow failed.",
      });
    }
  };

  const handlePayInstallment = async (planId: number) => {
    setPayingPlanId(planId);
    setPayStateByPlan((prev) => ({ ...prev, [planId]: { status: "mining" } }));
    try {
      const res = await payInstMut.mutateAsync({ planId });
      setPayStateByPlan((prev) => ({
        ...prev,
        [planId]: { status: "done", hash: res.txHash },
      }));
    } catch (err) {
      setPayStateByPlan((prev) => ({
        ...prev,
        [planId]: {
          status: "failed",
          message: err instanceof Error ? err.message : "Payment failed.",
        },
      }));
    } finally {
      setPayingPlanId(null);
    }
  };

  const handleMarkDefault = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = defaultTarget.trim();
    if (!target) return;
    setDefaultState({ status: "mining" });
    try {
      const res = await markDefaultMut.mutateAsync({ account: target });
      setDefaultState({ status: "done", hash: res.txHash });
    } catch (err) {
      setDefaultState({
        status: "failed",
        message: err instanceof Error ? err.message : "Mark default failed.",
      });
    }
  };

  const myPlans = useMemo(() => {
    const list = [...(plans.data ?? [])];
    const rank: Record<Plan["status"], number> = { default: 0, open: 1, paid: 2 };
    list.sort((a, b) => rank[a.status] - rank[b.status] || b.id - a.id);
    if (planFilter === "all") return list;
    return list.filter((p) => p.status === planFilter);
  }, [plans.data, planFilter]);

  const openPlansCount = useMemo(
    () => (plans.data ?? []).filter((p) => p.status === "open" || p.status === "default").length,
    [plans.data],
  );

  // Overdue accounts from openPlans (past due + grace)
  const overdueAccounts = useMemo(() => {
    const nowSec = nowMs !== null ? Math.floor(nowMs / 1_000) : null;
    if (nowSec === null) return [];
    const seen = new Map<string, { account: string; planId: number; overdueBySec: number }>();
    for (const plan of openPlans.data ?? []) {
      const unpaid = nextUnpaid(plan);
      if (!unpaid) continue;
      const deadline = unpaid.due + graceSeconds;
      if (nowSec > deadline && !seen.has(plan.account)) {
        seen.set(plan.account, {
          account: plan.account,
          planId: plan.id,
          overdueBySec: nowSec - deadline,
        });
      }
    }
    return Array.from(seen.values());
  }, [openPlans.data, nowMs, graceSeconds]);

  const monthMin = Math.round(monthSeconds / 60);
  const graceMin = Math.round(graceSeconds / 60);
  const freeCreditPct = totalLimit > 0n ? Number((freeLimit * 100n) / totalLimit) : 0;
  const freeCashPct = totalCashLimit > 0n ? Number((freeCashLimit * 100n) / totalCashLimit) : 0;

  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead
        eyebrow="BNPL · BORROW · REPAY"
        title="Pay Later & Plans"
        aside={
          <div className="flex flex-wrap items-center gap-[8px]">
            <Badge tone="neutral">1m = {monthMin}m</Badge>
            <Badge tone="neutral">Grace {graceMin}m</Badge>
            <Link href="/account" className="inline-flex">
              <ActionButton
                label={hasAccount ? `Tier ${accData?.tier ?? 0}` : "Open Account"}
                hoverLabel="/account →"
                tone={hasAccount ? "secondary" : "primary"}
                size="small"
              />
            </Link>
          </div>
        }
      />

      {/* Top 4-Tile Metric Strip OR Sleek 1-Line Account CTA */}
      {accData ? (
        <section
          aria-label="Account credit summary"
          className="grid grid-cols-4 gap-[12px] tablet:grid-cols-2 phone:grid-cols-2"
        >
          <MetricTile
            icon="card"
            label="Free Credit"
            value={formatTusdt(accData.free_limit)}
            unit="tUSDT"
            tone="accent"
            barPct={freeCreditPct}
          />
          <MetricTile
            icon="coins"
            label="Free Cash"
            value={formatTusdt(accData.free_cash_limit)}
            unit={accData.tier === 0 ? "T1+" : "tUSDT"}
            barPct={freeCashPct}
          />
          <MetricTile
            icon="wallet"
            label="Balance"
            value={formatTusdt(accData.account.balance)}
            unit="tUSDT"
          />
          <MetricTile
            icon="layers"
            label="Open Plans"
            value={openPlansCount}
            unit={accData.account.blocked ? "BLOCKED" : accData.account.autodebit ? "AUTO" : "MANUAL"}
            tone={accData.account.blocked ? "alert" : "default"}
          />
        </section>
      ) : (
        <div className="relative flex flex-wrap items-center justify-between gap-[12px] bg-arche-bg px-[18px] py-[14px]">
          <Square tone="accent" className="pointer-events-none" />
          <span className="arche-mono relative inline-flex items-center gap-[10px] text-[12px] text-black">
            <Glyph name="key" size={16} className="text-arche-accent" />
            <span>Open an anonymous account to borrow</span>
          </span>
          <div className="relative flex flex-wrap items-center gap-[8px]">
            {meAddress && !noctisAddress && (
              <ActionButton
                label={deriving ? "Signing…" : "Derive ID"}
                tone="accent"
                size="small"
                disabled={deriving}
                onClick={() => void deriveIdentity()}
              />
            )}
            <Link href="/account" className="inline-flex">
              <ActionButton
                label="Open Account"
                hoverLabel="Start ZK →"
                tone="primary"
                size="small"
              />
            </Link>
          </div>
        </div>
      )}

      {/* Originate Credit Studio */}
      <Panel
        eyebrow="Originate"
        title={tab === "paylater" ? "Pay Later" : "Cash Borrow"}
        aside={
          <div
            className="inline-flex items-center border border-dashed border-arche-line bg-white p-[3px]"
            role="tablist"
            aria-label="Borrow mode"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tab === "paylater"}
              onClick={() => setTab("paylater")}
              className={`app-focus arche-mono inline-flex cursor-pointer items-center gap-[6px] px-[12px] py-[6px] text-[11px] font-semibold uppercase tracking-[0.04em] transition-colors ${
                tab === "paylater"
                  ? "bg-arche-accent text-white"
                  : "text-app-muted hover:text-black"
              }`}
            >
              <Glyph name="card" size={13} />
              <span>Pay Later</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "cash"}
              onClick={() => setTab("cash")}
              className={`app-focus arche-mono inline-flex cursor-pointer items-center gap-[6px] px-[12px] py-[6px] text-[11px] font-semibold uppercase tracking-[0.04em] transition-colors ${
                tab === "cash"
                  ? "bg-arche-accent text-white"
                  : "text-app-muted hover:text-black"
              }`}
            >
              <Glyph name="coins" size={13} />
              <span>Cash Borrow</span>
            </button>
          </div>
        }
      >
        {tab === "paylater" ? (
          <form onSubmit={(e) => void handleCheckout(e)} className="grid grid-cols-1 gap-[20px] lg:grid-cols-12">
            {/* Left: Inputs */}
            <div className="flex flex-col gap-[16px] lg:col-span-7">
              {/* Merchant Picker Cards */}
              <div className="flex flex-col gap-[8px]">
                <span className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-faint">
                  Merchant
                </span>
                {merchants.isLoading ? (
                  <div className="arche-mono border border-dashed border-arche-line bg-white px-[14px] py-[12px] text-[12px] text-app-faint">
                    Loading merchants…
                  </div>
                ) : !merchants.data || merchants.data.length === 0 ? (
                  <div className="arche-mono border border-dashed border-app-alert/50 bg-app-alert/5 px-[14px] py-[12px] text-[12px] text-app-alert">
                    No allowlisted merchants
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-[8px] sm:grid-cols-3">
                    {merchants.data.map((m) => {
                      const active = selectedMerchant === m.address;
                      return (
                        <button
                          key={m.address}
                          type="button"
                          onClick={() => setSelectedMerchant(m.address)}
                          aria-pressed={active}
                          className={`app-focus relative flex cursor-pointer items-center gap-[10px] p-[12px] text-left transition-colors ${
                            active
                              ? "bg-arche-accent text-white"
                              : "bg-white text-black hover:bg-arche-accent/[0.04]"
                          }`}
                        >
                          <Square tone={active ? "white" : "accent"} />
                          <span
                            className={`relative inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center border border-dashed ${
                              active ? "border-white/50 text-white" : "border-arche-line text-arche-accent"
                            }`}
                          >
                            <Glyph name="store" size={14} />
                          </span>
                          <div className="relative min-w-0">
                            <div className="arche-mono truncate text-[12px] font-semibold">{m.name}</div>
                            <div
                              className={`arche-mono truncate text-[10px] ${
                                active ? "text-white/75" : "text-app-faint"
                              }`}
                            >
                              {shortAddress(m.address, 5, 4)}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Order ID + Price */}
              <div className="grid grid-cols-1 gap-[12px] sm:grid-cols-2">
                <div className="flex flex-col gap-[6px]">
                  <div className="flex items-center justify-between gap-[8px]">
                    <label htmlFor="order-id" className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-faint">
                      Order ID
                    </label>
                    <button
                      type="button"
                      onClick={generateRandomOrderId}
                      className="app-focus arche-mono inline-flex cursor-pointer items-center gap-[4px] text-[11px] uppercase text-arche-accent underline decoration-dashed underline-offset-4"
                    >
                      <Glyph name="refresh" size={11} />
                      <span>Random</span>
                    </button>
                  </div>
                  <input
                    id="order-id"
                    type="text"
                    maxLength={64}
                    value={orderId}
                    onChange={(e) => setOrderId(e.target.value)}
                    placeholder="ORD-482910"
                    className="wl-field h-[44px] w-full px-[12px] text-[13px]"
                  />
                </div>

                <div className="flex flex-col gap-[6px]">
                  <div className="flex items-center justify-between gap-[8px]">
                    <label htmlFor="checkout-price" className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-faint">
                      Price (tUSDT)
                    </label>
                    {accData && (
                      <button
                        type="button"
                        onClick={() => setPriceInput(formatTusdt(accData.free_limit, 6).replace(/\.?0+$/, "") || "0")}
                        className="app-focus arche-mono cursor-pointer text-[11px] uppercase text-arche-accent underline decoration-dashed underline-offset-4"
                      >
                        MAX {formatTusdt(accData.free_limit)}
                      </button>
                    )}
                  </div>
                  <input
                    id="checkout-price"
                    type="text"
                    inputMode="decimal"
                    value={priceInput}
                    onChange={(e) => setPriceInput(e.target.value)}
                    placeholder="15.00"
                    className="wl-field h-[44px] w-full px-[12px] text-[13px]"
                  />
                </div>
              </div>

              {/* Visual Tenor Cards */}
              <div className="flex flex-col gap-[8px]">
                <span className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-faint">
                  Tenor
                </span>
                <div className="grid grid-cols-4 gap-[8px] phone:grid-cols-2">
                  {paylaterFees.map((tf) => (
                    <TenorCard
                      key={tf.tenor}
                      tenor={tf.tenor}
                      bps={tf.bps_per_month}
                      active={paylaterTenor === tf.tenor}
                      onClick={() => setPaylaterTenor(tf.tenor)}
                    />
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-[12px] pt-[2px]">
                <ActionButton
                  type="submit"
                  size="large"
                  tone="primary"
                  label={
                    checkoutMut.isPending
                      ? "Executing…"
                      : `Checkout ${parsedPrice ? `${formatTusdt(parsedPrice)} tUSDT` : ""}`
                  }
                  hoverLabel="Gasless checkout"
                  disabled={checkoutMut.isPending || Boolean(paylaterError)}
                />
                {paylaterError && (
                  <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] text-app-muted">
                    <Glyph name="alert" size={13} className="text-app-expired" />
                    <span>{paylaterError}</span>
                  </span>
                )}
              </div>

              {checkoutState.status !== "idle" && (
                <ol>
                  <TxStep index={1} label="Pay Later Checkout" state={checkoutState} />
                </ol>
              )}
            </div>

            {/* Right: Live Split Preview Card */}
            <div className="flex flex-col justify-between gap-[16px] border border-dashed border-arche-line bg-white p-[18px] lg:col-span-5">
              <div className="flex flex-col gap-[14px]">
                <div className="flex items-center justify-between gap-[8px]">
                  <span className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-faint">
                    Per Installment ({paylaterTenor}×)
                  </span>
                  <Badge tone={selectedPaylaterBps === 0 ? "accent" : "neutral"}>
                    {selectedPaylaterBps === 0 ? "0% FEE" : `${formatBpsRate(selectedPaylaterBps)}/mo`}
                  </Badge>
                </div>

                <div className="flex items-baseline gap-[8px]">
                  <span className="arche-mono app-num text-[44px] leading-none font-semibold tracking-[-0.04em] text-arche-accent phone:text-[34px]">
                    {formatTusdt(paylaterCalc.perPeriod)}
                  </span>
                  <span className="arche-mono text-[12px] text-app-faint">tUSDT / mo</span>
                </div>
                {paylaterCalc.lastInstallment !== paylaterCalc.perPeriod && (
                  <span className="arche-mono -mt-[8px] text-[11px] text-app-faint">
                    last: {formatTusdt(paylaterCalc.lastInstallment)} tUSDT
                  </span>
                )}

                <SplitBar
                  segments={paylaterSplit}
                  height={22}
                  showLegend={false}
                  ariaLabel="Principal vs fee split"
                />

                <div className="grid grid-cols-3 gap-[8px]">
                  <div className="border border-dashed border-arche-line bg-app-wash px-[10px] py-[8px]">
                    <div className="arche-mono text-[9px] uppercase tracking-[0.06em] text-app-faint">Principal</div>
                    <div className="arche-mono app-num mt-[3px] text-[13px] font-semibold text-arche-accent">
                      {formatTusdt(paylaterCalc.principal)}
                    </div>
                  </div>
                  <div className="border border-dashed border-arche-line bg-app-wash px-[10px] py-[8px]">
                    <div className="arche-mono text-[9px] uppercase tracking-[0.06em] text-app-faint">Fee</div>
                    <div className="arche-mono app-num mt-[3px] text-[13px] font-semibold text-black">
                      {formatTusdt(paylaterCalc.fee)}
                    </div>
                  </div>
                  <div className="border border-dashed border-arche-line bg-app-wash px-[10px] py-[8px]">
                    <div className="arche-mono text-[9px] uppercase tracking-[0.06em] text-app-faint">
                      Merchant {((10_000 - merchantFeeBps) / 100).toFixed(0)}%
                    </div>
                    <div className="arche-mono app-num mt-[3px] text-[13px] font-semibold text-black">
                      {formatTusdt(paylaterCalc.merchantPayout)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="arche-mono flex items-center justify-between border-t border-dashed border-arche-line pt-[12px] text-[12px]">
                <span className="text-app-muted">Total Repayable</span>
                <span className="app-num text-[15px] font-semibold text-black">
                  {formatTusdt(paylaterCalc.total)} tUSDT
                </span>
              </div>
            </div>
          </form>
        ) : (
          <form onSubmit={(e) => void handleBorrow(e)} className="grid grid-cols-1 gap-[20px] lg:grid-cols-12">
            {/* Left: Cash Form */}
            <div className="flex flex-col gap-[16px] lg:col-span-7">
              {accData && accData.tier < 1 && (
                <div className="arche-mono flex items-center gap-[8px] border border-dashed border-app-expired bg-app-expired/10 px-[12px] py-[9px] text-[12px] text-app-expired-ink">
                  <Glyph name="lock" size={14} />
                  <span>Tier 1 locked · {accData.account.on_time}/3 on-time payments</span>
                </div>
              )}

              <div className="flex flex-col gap-[6px]">
                <div className="flex items-center justify-between gap-[8px]">
                  <label htmlFor="cash-amount" className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-faint">
                    Cash Amount (tUSDT)
                  </label>
                  {accData && (
                    <button
                      type="button"
                      onClick={() => setCashInput(formatTusdt(accData.free_cash_limit, 6).replace(/\.?0+$/, "") || "0")}
                      className="app-focus arche-mono cursor-pointer text-[11px] uppercase text-arche-accent underline decoration-dashed underline-offset-4"
                    >
                      MAX {formatTusdt(accData.free_cash_limit)}
                    </button>
                  )}
                </div>
                <input
                  id="cash-amount"
                  type="text"
                  inputMode="decimal"
                  value={cashInput}
                  onChange={(e) => setCashInput(e.target.value)}
                  placeholder="10.00"
                  className="wl-field h-[44px] w-full px-[12px] text-[13px]"
                />
              </div>

              <div className="flex flex-col gap-[8px]">
                <span className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-faint">
                  Tenor ({formatBpsRate(cashFeeBps)}/mo)
                </span>
                <div className="grid grid-cols-4 gap-[8px] phone:grid-cols-2">
                  {paylaterFees.map((tf) => (
                    <TenorCard
                      key={tf.tenor}
                      tenor={tf.tenor}
                      bps={cashFeeBps}
                      active={cashTenor === tf.tenor}
                      onClick={() => setCashTenor(tf.tenor)}
                    />
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-[12px] pt-[2px]">
                <ActionButton
                  type="submit"
                  size="large"
                  tone="accent"
                  label={
                    borrowMut.isPending
                      ? "Borrowing…"
                      : `Borrow ${parsedCash ? `${formatTusdt(parsedCash)} tUSDT` : ""}`
                  }
                  hoverLabel="Credit balance"
                  disabled={borrowMut.isPending || Boolean(cashError)}
                />
                {cashError && (
                  <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] text-app-muted">
                    <Glyph name="alert" size={13} className="text-app-expired" />
                    <span>{cashError}</span>
                  </span>
                )}
              </div>

              {borrowState.status !== "idle" && (
                <ol>
                  <TxStep index={1} label="Cash Borrow" state={borrowState} />
                </ol>
              )}
            </div>

            {/* Right: Cash Split Preview */}
            <div className="flex flex-col justify-between gap-[16px] border border-dashed border-arche-line bg-white p-[18px] lg:col-span-5">
              <div className="flex flex-col gap-[14px]">
                <div className="flex items-center justify-between gap-[8px]">
                  <span className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-faint">
                    Per Installment ({cashTenor}×)
                  </span>
                  <Badge tone="neutral">{formatBpsRate(cashFeeBps)}/mo</Badge>
                </div>

                <div className="flex items-baseline gap-[8px]">
                  <span className="arche-mono app-num text-[44px] leading-none font-semibold tracking-[-0.04em] text-arche-accent phone:text-[34px]">
                    {formatTusdt(cashCalc.perPeriod)}
                  </span>
                  <span className="arche-mono text-[12px] text-app-faint">tUSDT / mo</span>
                </div>
                {cashCalc.lastInstallment !== cashCalc.perPeriod && (
                  <span className="arche-mono -mt-[8px] text-[11px] text-app-faint">
                    last: {formatTusdt(cashCalc.lastInstallment)} tUSDT
                  </span>
                )}

                <SplitBar
                  segments={cashSplit}
                  height={22}
                  showLegend={false}
                  ariaLabel="Cash principal vs fee split"
                />

                <div className="grid grid-cols-2 gap-[8px]">
                  <div className="border border-dashed border-arche-line bg-app-wash px-[10px] py-[8px]">
                    <div className="arche-mono text-[9px] uppercase tracking-[0.06em] text-app-faint">Disbursed</div>
                    <div className="arche-mono app-num mt-[3px] text-[13px] font-semibold text-arche-accent">
                      {formatTusdt(cashCalc.principal)}
                    </div>
                  </div>
                  <div className="border border-dashed border-arche-line bg-app-wash px-[10px] py-[8px]">
                    <div className="arche-mono text-[9px] uppercase tracking-[0.06em] text-app-faint">Fee</div>
                    <div className="arche-mono app-num mt-[3px] text-[13px] font-semibold text-black">
                      {formatTusdt(cashCalc.fee)}
                    </div>
                  </div>
                </div>
              </div>

              <div className="arche-mono flex items-center justify-between border-t border-dashed border-arche-line pt-[12px] text-[12px]">
                <span className="text-app-muted">Total Repayable</span>
                <span className="app-num text-[15px] font-semibold text-black">
                  {formatTusdt(cashCalc.total)} tUSDT
                </span>
              </div>
            </div>
          </form>
        )}
      </Panel>

      {/* My Plans Visual Cards */}
      <Panel
        eyebrow="Ledger"
        title="My plans"
        aside={
          <div className="flex flex-wrap items-center gap-[5px]">
            {(["all", "open", "default", "paid"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => setPlanFilter(f)}
                className={`app-focus arche-mono cursor-pointer border px-[9px] py-[4px] text-[11px] uppercase tracking-[0.04em] transition-colors ${
                  planFilter === f
                    ? "border-arche-accent bg-arche-accent text-white"
                    : "border-dashed border-arche-line bg-white text-app-muted hover:border-arche-accent hover:text-arche-accent"
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        }
      >
        {!noctisAddress ? (
          <div className="flex flex-wrap items-center justify-between gap-[12px] border border-dashed border-arche-line bg-white px-[16px] py-[14px]">
            <span className="arche-mono inline-flex items-center gap-[8px] text-[12px] text-app-muted">
              <Glyph name="key" size={14} className="text-arche-accent" />
              No anonymous identity derived
            </span>
            <Link href="/account" className="inline-flex">
              <ActionButton label="Open Account" tone="secondary" size="small" />
            </Link>
          </div>
        ) : plans.isLoading ? (
          <Loading label="Loading plans…" />
        ) : myPlans.length === 0 ? (
          <div className="arche-mono flex items-center gap-[8px] border border-dashed border-arche-line bg-white px-[16px] py-[14px] text-[12px] text-app-muted">
            <Glyph name="card" size={14} className="text-arche-accent" />
            <span>{planFilter === "all" ? "No plans yet" : `No ${planFilter} plans`}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-[14px]">
            {myPlans.map((plan) => {
              const nextUnpaidIdx = plan.installments.findIndex((i) => i.paid_at === null);
              const nextInst = nextUnpaidIdx >= 0 ? plan.installments[nextUnpaidIdx] : null;
              const paidCount = plan.installments.filter((i) => i.paid_at !== null).length;
              const merchantName = plan.merchant ? merchantMap.get(plan.merchant) : undefined;
              const planPayState = payStateByPlan[plan.id];
              const nowSec = nowMs !== null ? Math.floor(nowMs / 1_000) : null;
              const nextOverdue =
                nextInst && nowSec !== null ? nowSec > nextInst.due + graceSeconds : false;
              const nextAmtBig = nextInst ? safeBigInt(nextInst.amount) : 0n;
              const nextInsufficient = nextInst !== null && accountBalance < nextAmtBig;
              const isExpanded = expandedPlans[plan.id] ?? plan.status !== "paid";

              return (
                <article key={plan.id} className="relative bg-white p-[18px] phone:p-[14px]">
                  <Square tone="accent" className="pointer-events-none" />

                  <div className="relative flex flex-wrap items-start justify-between gap-[14px]">
                    <div className="flex flex-col gap-[6px]">
                      <div className="flex flex-wrap items-center gap-[8px]">
                        <span className="font-serif text-[26px] leading-[24px] text-black">#{plan.id}</span>
                        <PlanStatusBadge status={plan.status} />
                        <Badge tone={plan.kind === "paylater" ? "accent" : "neutral"}>
                          {plan.kind === "paylater" ? "BNPL" : "CASH"}
                        </Badge>
                        {merchantName && (
                          <span className="arche-mono inline-flex items-center gap-[4px] text-[11px] text-black">
                            <Glyph name="store" size={11} className="text-arche-accent" />
                            {merchantName}
                          </span>
                        )}
                        {plan.order_id && (
                          <span className="arche-mono text-[11px] text-app-faint">{plan.order_id}</span>
                        )}
                      </div>

                      <div className="arche-mono app-num flex flex-wrap items-center gap-[12px] text-[12px] text-app-muted">
                        <span className="text-black font-medium">{formatTusdt(plan.principal)} tUSDT</span>
                        <span>+{formatTusdt(plan.fee)} fee</span>
                        <span className="text-arche-line">·</span>
                        <span>
                          {paidCount}/{plan.tenor} paid
                        </span>
                        {nextInst && (
                          <>
                            <span className="text-arche-line">·</span>
                            <Countdown
                              targetSeconds={nextInst.due}
                              warnAt={30}
                              doneLabel={nextOverdue ? "Past grace" : "In grace"}
                              className={nextOverdue ? "text-app-alert!" : ""}
                            />
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-[8px]">
                      {nextInst && (
                        <div className="flex flex-col items-end gap-[3px]">
                          <ActionButton
                            label={
                              payingPlanId === plan.id && payInstMut.isPending
                                ? "Paying…"
                                : `Pay #${nextUnpaidIdx + 1}`
                            }
                            hoverLabel={`${formatTusdt(nextInst.amount)} tUSDT`}
                            tone="accent"
                            size="small"
                            className="h-[38px]! px-[16px]! pt-[8px]!"
                            disabled={payInstMut.isPending || nextInsufficient}
                            onClick={() => void handlePayInstallment(plan.id)}
                          />
                          {nextInsufficient && (
                            <Link
                              href="/account"
                              className="arche-mono app-link text-[10px] text-app-alert"
                            >
                              +{formatTusdt(nextAmtBig - accountBalance)} needed →
                            </Link>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedPlans((prev) => ({ ...prev, [plan.id]: !isExpanded }))
                        }
                        aria-expanded={isExpanded}
                        className="app-focus arche-mono inline-flex h-[38px] cursor-pointer items-center gap-[5px] border border-dashed border-arche-line bg-arche-bg px-[10px] text-[11px] uppercase tracking-[0.04em] text-black hover:border-arche-accent hover:text-arche-accent"
                      >
                        <Glyph name="sliders" size={12} />
                        <span>{isExpanded ? "Hide" : "Rows"}</span>
                      </button>
                    </div>
                  </div>

                  {/* Segmented Visual Installment Progress Strip */}
                  <div className="relative mt-[14px] flex flex-col gap-[6px]">
                    <div
                      className="flex h-[14px] w-full items-stretch gap-[3px]"
                      aria-label={`Installment progress ${paidCount} of ${plan.tenor}`}
                    >
                      {plan.installments.map((inst, idx) => {
                        const paid = inst.paid_at !== null;
                        const isNext = idx === nextUnpaidIdx;
                        const isOverdue = !paid && nowSec !== null && nowSec > inst.due + graceSeconds;
                        const isInGrace = !paid && nowSec !== null && nowSec > inst.due && !isOverdue;
                        const segClass = paid
                          ? inst.on_time
                            ? "bg-arche-accent"
                            : "bg-app-expired"
                          : isOverdue
                            ? "app-hatch border border-app-alert bg-app-alert/15"
                            : isInGrace
                              ? "bg-app-expired/75"
                              : isNext
                                ? "bg-black"
                                : "border border-dashed border-arche-line/60 bg-black/[0.04]";
                        const label = paid
                          ? `#${idx + 1} Paid${inst.on_time ? " on time" : " late"}`
                          : isOverdue
                            ? `#${idx + 1} Overdue`
                            : isInGrace
                              ? `#${idx + 1} In grace`
                              : isNext
                                ? `#${idx + 1} Next due (${formatTusdt(inst.amount)} tUSDT)`
                                : `#${idx + 1} Upcoming`;
                        return <div key={idx} title={label} className={`flex-1 transition-colors ${segClass}`} />;
                      })}
                    </div>
                    <div className="arche-mono flex flex-wrap items-center gap-[12px] text-[10px] uppercase tracking-[0.05em] text-app-faint">
                      <span className="inline-flex items-center gap-[4px]">
                        <span className="inline-block h-[7px] w-[7px] bg-arche-accent" /> Paid
                      </span>
                      <span className="inline-flex items-center gap-[4px]">
                        <span className="inline-block h-[7px] w-[7px] bg-black" /> Next
                      </span>
                      <span className="inline-flex items-center gap-[4px]">
                        <span className="app-hatch inline-block h-[7px] w-[7px] border border-app-alert" /> Overdue
                      </span>
                      <span className="inline-flex items-center gap-[4px]">
                        <span className="inline-block h-[7px] w-[7px] border border-dashed border-arche-line/60 bg-black/[0.04]" /> Later
                      </span>
                    </div>
                  </div>

                  {/* Collapsible Compact Schedule Rows */}
                  {isExpanded && (
                    <div className="relative mt-[12px] border-t border-dashed border-arche-line pt-[10px]">
                      <Table>
                        <thead>
                          <tr>
                            <th>#</th>
                            <th>Due</th>
                            <th className="text-right">Amount</th>
                            <th>Status</th>
                            <th className="text-right">Pay</th>
                          </tr>
                        </thead>
                        <tbody>
                          {plan.installments.map((inst, idx) => {
                            const isNext = idx === nextUnpaidIdx;
                            const paid = inst.paid_at !== null;
                            const isOverdue = !paid && nowSec !== null && nowSec > inst.due + graceSeconds;
                            const isInGrace = !paid && nowSec !== null && nowSec > inst.due && !isOverdue;
                            const isDueSoon = !paid && nowSec !== null && !isOverdue && !isInGrace && inst.due - nowSec <= monthSeconds;
                            const instAmountBig = safeBigInt(inst.amount);
                            const insufficientBal = isNext && accountBalance < instAmountBig;

                            return (
                              <tr key={idx}>
                                <td className="font-medium text-black">{String(idx + 1).padStart(2, "0")}</td>
                                <td>
                                  <div className="flex flex-wrap items-center gap-[8px]">
                                    <span className="text-app-muted">{formatDueClock(inst.due)}</span>
                                    {!paid && (
                                      <Countdown
                                        targetSeconds={inst.due}
                                        warnAt={30}
                                        doneLabel={isOverdue ? "Past grace" : "In grace"}
                                        className={isOverdue ? "text-app-alert!" : ""}
                                      />
                                    )}
                                  </div>
                                </td>
                                <td className="text-right font-medium text-black whitespace-nowrap">
                                  {formatTusdt(inst.amount)} tUSDT
                                  <span className="ml-[6px] text-[10px] font-normal text-app-faint">
                                    ({formatTusdt(inst.principal_part)}+{formatTusdt(inst.fee_part)})
                                  </span>
                                </td>
                                <td>
                                  {paid ? (
                                    inst.on_time ? (
                                      <Badge tone="accent">On time</Badge>
                                    ) : (
                                      <Badge tone="expired">Late</Badge>
                                    )
                                  ) : isOverdue ? (
                                    <Badge tone="alert">Overdue</Badge>
                                  ) : isInGrace ? (
                                    <Badge tone="expired">Grace</Badge>
                                  ) : isDueSoon ? (
                                    <Badge tone="live">Soon</Badge>
                                  ) : (
                                    <Badge tone="neutral">Queued</Badge>
                                  )}
                                </td>
                                <td className="text-right">
                                  {isNext ? (
                                    <button
                                      type="button"
                                      disabled={payInstMut.isPending || insufficientBal}
                                      onClick={() => void handlePayInstallment(plan.id)}
                                      className="app-focus arche-mono cursor-pointer border border-arche-accent bg-arche-accent px-[10px] py-[4px] text-[11px] font-semibold uppercase tracking-[0.04em] text-white disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                      {payingPlanId === plan.id && payInstMut.isPending ? "…" : `Pay #${idx + 1}`}
                                    </button>
                                  ) : paid ? (
                                    <Glyph name="check" size={13} className="ml-auto text-arche-accent" />
                                  ) : (
                                    <span className="text-[11px] text-app-faint">—</span>
                                  )}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </Table>
                    </div>
                  )}

                  {planPayState && planPayState.status !== "idle" && (
                    <ol className="relative mt-[10px]">
                      <TxStep
                        index={1}
                        label={`Pay Plan #${plan.id}`}
                        state={planPayState}
                      />
                    </ol>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </Panel>

      {/* Default Tool (compact bottom bar) */}
      <Panel
        eyebrow="Enforcement"
        title="Default tool"
        aside={
          <Badge tone={overdueAccounts.length > 0 ? "alert" : "neutral"}>
            {overdueAccounts.length} overdue
          </Badge>
        }
      >
        <div className="flex flex-col gap-[12px]">
          <div className="flex flex-wrap items-center justify-between gap-[12px]">
            <div className="flex flex-wrap items-center gap-[8px]">
              {overdueAccounts.length === 0 ? (
                <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] text-app-muted">
                  <Glyph name="check" size={13} className="text-arche-accent" />
                  <span>0 overdue accounts (grace {graceMin}m)</span>
                </span>
              ) : (
                overdueAccounts.map((item) => {
                  const selected = defaultTarget === item.account;
                  return (
                    <button
                      key={item.account}
                      type="button"
                      onClick={() => setDefaultTarget(item.account)}
                      className={`app-focus arche-mono inline-flex cursor-pointer items-center gap-[6px] border px-[10px] py-[6px] text-[11px] transition-colors ${
                        selected
                          ? "border-app-alert bg-app-alert text-white"
                          : "border-dashed border-app-alert bg-white text-app-alert hover:bg-app-alert/10"
                      }`}
                    >
                      <Glyph name="alert" size={12} />
                      <AddressName
                        address={item.account}
                        head={6}
                        tail={4}
                        link={false}
                        copyable={false}
                        className={selected ? "text-white" : "text-app-alert"}
                      />
                      <span className="opacity-80">#{item.planId} · {item.overdueBySec}s</span>
                    </button>
                  );
                })
              )}
            </div>

            <form onSubmit={(e) => void handleMarkDefault(e)} className="flex flex-wrap items-center gap-[8px]">
              <input
                id="default-target"
                type="text"
                aria-label="Overdue anonymous account address"
                value={defaultTarget}
                onChange={(e) => setDefaultTarget(e.target.value)}
                placeholder="me1..."
                className="wl-field h-[40px] w-[220px] px-[12px] text-[12px] phone:w-full"
              />
              <ActionButton
                type="submit"
                tone="primary"
                size="small"
                className="h-[40px]! px-[16px]! pt-[9px]!"
                label={markDefaultMut.isPending ? "Marking…" : "Mark Default"}
                hoverLabel="Execute"
                disabled={
                  markDefaultMut.isPending ||
                  !defaultTarget.trim() ||
                  (!meAddress && !noctisAddress)
                }
              />
            </form>
          </div>

          {defaultState.status !== "idle" && (
            <ol>
              <TxStep index={1} label="mark_default" state={defaultState} />
            </ol>
          )}
        </div>
      </Panel>
    </div>
  );
}
