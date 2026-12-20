"use client";

import { useState } from "react";
import {
  ActionButton,
  AddressName,
  Badge,
  EmptyState,
  FlowRail,
  Glyph,
  MetricTile,
  Panel,
  RingGauge,
  Skeleton,
  SplitBar,
  Stat,
  TxLink,
  type SplitSegment,
  type TxStepState,
} from "@/components/app/ui";
import { DEPLOYMENT } from "@/lib/deployment";
import {
  useFaucet,
  usePool,
  usePoolDeposit,
  usePoolWithdraw,
  usePosition,
  useProtocolConfig,
  useTusdtBalance,
} from "@/lib/hooks/useNoctis";
import { TUSDT, parseTusdt } from "@/lib/noctis";
import { useNoctisWallet } from "@/lib/wallet";
import {
  PoolAmountField,
  formatExactBaseUnits,
  formatGroupedTusdt,
} from "./PoolAmountField";

function formatShareValue(decimalStr: string | undefined, digits = 4): string {
  if (!decimalStr) return "1.0000";
  const [wholeRaw, fracRaw = ""] = decimalStr.split(".");
  const whole = (wholeRaw || "0").replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = fracRaw.padEnd(digits, "0").slice(0, digits);
  return `${whole}.${frac}`;
}

function sharesForDeposit(amount: bigint, totalShares: bigint, poolValue: bigint): bigint | null {
  if (totalShares === 0n) return amount;
  if (poolValue === 0n) return null;
  return (amount * totalShares) / poolValue;
}

function amountForShares(shares: bigint, totalShares: bigint, poolValue: bigint): bigint {
  if (totalShares === 0n) return 0n;
  return (shares * poolValue) / totalShares;
}

function maxLiquidShares(
  ownedShares: bigint,
  poolCash: bigint,
  totalShares: bigint,
  poolValue: bigint,
): bigint {
  if (ownedShares === 0n || poolCash === 0n || totalShares === 0n || poolValue === 0n) {
    return 0n;
  }
  const byCash = (poolCash * totalShares) / poolValue;
  return byCash < ownedShares ? byCash : ownedShares;
}

function toTusdtNumber(baseUnits: bigint): number {
  return Number(baseUnits) / Number(TUSDT);
}

/** The state of one pool transaction in plain words, without the contract message name. */
function TxStatus({ state }: { state: TxStepState }) {
  if (state.status === "idle") return null;
  return (
    <div className="flex flex-wrap items-center gap-[10px] border-t border-dashed border-arche-line pt-[10px]">
      {state.status === "failed" ? (
        <span className="arche-mono text-[12px] leading-[18px] text-app-alert">{state.message}</span>
      ) : state.status === "done" ? (
        <Badge tone="accent">Confirmed</Badge>
      ) : (
        <Badge tone="live">Confirm in Keplr</Badge>
      )}
      {"hash" in state && state.hash && <TxLink hash={state.hash} />}
    </div>
  );
}

export function PoolConsole() {
  const { meAddress, connectKeplr, connecting } = useNoctisWallet();
  const poolQuery = usePool();
  const configQuery = useProtocolConfig();
  const positionQuery = usePosition(meAddress);
  const balanceQuery = useTusdtBalance(meAddress);

  const faucetMutation = useFaucet();
  const depositMutation = usePoolDeposit();
  const withdrawMutation = usePoolWithdraw();

  const [depositInput, setDepositInput] = useState("");
  const [withdrawInput, setWithdrawInput] = useState("");

  const [depositStep, setDepositStep] = useState<TxStepState>({ status: "idle" });
  const [withdrawStep, setWithdrawStep] = useState<TxStepState>({ status: "idle" });
  const [faucetStep, setFaucetStep] = useState<TxStepState>({ status: "idle" });

  const pool = poolQuery.data;
  const config = configQuery.data;
  const position = positionQuery.data;

  const poolCash = pool ? BigInt(pool.cash) : 0n;
  const poolOutstanding = pool ? BigInt(pool.outstanding) : 0n;
  const poolValue = pool ? BigInt(pool.value) : 0n;
  const totalShares = pool ? BigInt(pool.total_shares) : 0n;
  const writtenOff = pool ? BigInt(pool.written_off) : 0n;
  const recovered = pool ? BigInt(pool.recovered) : 0n;
  const feesToLenders = pool ? BigInt(pool.fees_to_lenders) : 0n;
  const protocolFees = pool ? BigInt(pool.protocol_fees) : 0n;

  const walletBalance = balanceQuery.data ? BigInt(balanceQuery.data) : 0n;
  const userShares = position ? BigInt(position.shares) : 0n;
  const userValue = position ? BigInt(position.value) : 0n;

  const utilizationPct =
    poolValue > 0n ? Number((poolOutstanding * 10_000n) / poolValue) / 100 : 0;
  const liquidPct = poolValue > 0n ? Number((poolCash * 10_000n) / poolValue) / 100 : 0;
  const userPoolSharePct =
    totalShares > 0n ? Number((userShares * 10_000n) / totalShares) / 100 : 0;

  const lenderSharePct = config ? (config.lender_share_bps / 100).toFixed(0) : "80";
  const merchantPayoutPct = config
    ? ((10_000 - config.merchant_fee_bps) / 100).toFixed(
        config.merchant_fee_bps % 100 === 0 ? 0 : 1,
      )
    : "97";

  const splitSegments: SplitSegment[] = [
    {
      key: "cash",
      label: "Free cash",
      value: toTusdtNumber(poolCash),
      displayValue: `${formatGroupedTusdt(poolCash, 2)}`,
      tone: "accent",
    },
    {
      key: "outstanding",
      label: "Lent out",
      value: toTusdtNumber(poolOutstanding),
      displayValue: `${formatGroupedTusdt(poolOutstanding, 2)}`,
      tone: "ink",
    },
    {
      key: "written_off",
      label: "Written off",
      value: toTusdtNumber(writtenOff),
      displayValue: `${formatGroupedTusdt(writtenOff, 2)}`,
      tone: "hatch",
    },
  ];

  const parsedDeposit = depositInput.trim() === "" ? null : parseTusdt(depositInput);
  const depositInvalidFormat = depositInput.trim() !== "" && parsedDeposit === null;
  const estMintedShares =
    parsedDeposit !== null && parsedDeposit > 0n && pool
      ? sharesForDeposit(parsedDeposit, totalShares, poolValue)
      : null;
  const poolWiped = Boolean(pool && totalShares > 0n && poolValue === 0n);

  let depositProblem: string | null = null;
  if (!meAddress) {
    depositProblem = "Connect Keplr to deposit";
  } else if (depositInvalidFormat) {
    depositProblem = "Invalid amount (max 6 decimals)";
  } else if (parsedDeposit !== null && parsedDeposit > walletBalance) {
    depositProblem = `More than your wallet (${formatGroupedTusdt(walletBalance, 2)} tUSDT)`;
  } else if (poolWiped) {
    depositProblem = "The pool value is zero, so deposits are stopped";
  } else if (parsedDeposit !== null && parsedDeposit > 0n && estMintedShares === 0n) {
    depositProblem = "Amount too small for one share unit";
  }

  const canDeposit =
    Boolean(meAddress) &&
    !depositMutation.isPending &&
    parsedDeposit !== null &&
    parsedDeposit > 0n &&
    estMintedShares !== null &&
    estMintedShares > 0n &&
    !depositProblem;

  const parsedWithdraw = withdrawInput.trim() === "" ? null : parseTusdt(withdrawInput);
  const withdrawInvalidFormat = withdrawInput.trim() !== "" && parsedWithdraw === null;
  const estWithdrawPayout =
    parsedWithdraw !== null && parsedWithdraw > 0n && pool
      ? amountForShares(parsedWithdraw, totalShares, poolValue)
      : null;
  const exceedsLiquidCash =
    estWithdrawPayout !== null && pool !== undefined && estWithdrawPayout > poolCash;
  const maxLiquidUserShares = pool
    ? maxLiquidShares(userShares, poolCash, totalShares, poolValue)
    : 0n;

  let withdrawProblem: string | null = null;
  if (!meAddress) {
    withdrawProblem = "Connect Keplr to withdraw";
  } else if (userShares === 0n) {
    withdrawProblem = "You have no shares yet";
  } else if (withdrawInvalidFormat) {
    withdrawProblem = "Invalid shares (max 6 decimals)";
  } else if (parsedWithdraw !== null && parsedWithdraw > userShares) {
    withdrawProblem = `More than your ${formatGroupedTusdt(userShares, 4)} shares`;
  } else if (exceedsLiquidCash) {
    withdrawProblem = `More than the pool's free cash (${formatGroupedTusdt(poolCash, 2)} tUSDT)`;
  }

  const canWithdraw =
    Boolean(meAddress) &&
    !withdrawMutation.isPending &&
    parsedWithdraw !== null &&
    parsedWithdraw > 0n &&
    !withdrawProblem;

  const postDepositSharePct =
    estMintedShares !== null && totalShares + estMintedShares > 0n
      ? Number(((userShares + estMintedShares) * 10_000n) / (totalShares + estMintedShares)) / 100
      : userPoolSharePct;

  async function handleFaucet() {
    if (!meAddress) return;
    setFaucetStep({ status: "signing" });
    try {
      const tx = await faucetMutation.mutateAsync({ target: "me" });
      setFaucetStep({ status: "done", hash: tx.txHash });
    } catch (err) {
      setFaucetStep({
        status: "failed",
        message: err instanceof Error ? err.message : "Faucet claim failed.",
      });
    }
  }

  async function handleDeposit() {
    if (!canDeposit || parsedDeposit === null) return;
    setDepositStep({ status: "signing" });
    try {
      const tx = await depositMutation.mutateAsync({ amount: parsedDeposit });
      setDepositStep({ status: "done", hash: tx.txHash });
      setDepositInput("");
    } catch (err) {
      setDepositStep({
        status: "failed",
        message: err instanceof Error ? err.message : "Pool deposit failed.",
      });
    }
  }

  async function handleWithdraw() {
    if (!canWithdraw || parsedWithdraw === null) return;
    setWithdrawStep({ status: "signing" });
    try {
      const tx = await withdrawMutation.mutateAsync({ shares: parsedWithdraw });
      setWithdrawStep({ status: "done", hash: tx.txHash });
      setWithdrawInput("");
    } catch (err) {
      setWithdrawStep({
        status: "failed",
        message: err instanceof Error ? err.message : "Pool withdrawal failed.",
      });
    }
  }

  return (
    <div className="grid grid-cols-12 gap-[20px]">
      <Panel
        eyebrow="POOL · LIVE"
        aside={
          <div className="flex flex-wrap items-center gap-[8px]">
            <Badge tone="live">{utilizationPct.toFixed(1)}% lent out</Badge>
            <Badge tone="neutral">{DEPLOYMENT.chainId}</Badge>
            <AddressName address={DEPLOYMENT.contracts.noctis} head={8} tail={5} />
          </div>
        }
        className="col-span-12"
      >
        {poolQuery.error && !pool ? (
          <EmptyState tone="alert" title="Pool query failed">
            {poolQuery.error.message}
          </EmptyState>
        ) : (
          <div className="flex flex-col gap-[22px]">
            <div className="flex flex-wrap items-center justify-between gap-[24px]">
              <Stat
                size="xl"
                tone="accent"
                label="Value of 1 share"
                value={
                  pool ? (
                    formatShareValue(pool.share_value, 4)
                  ) : (
                    <Skeleton className="h-[88px] w-[260px] phone:h-[56px] phone:w-[190px]" />
                  )
                }
                unit="tUSDT"
              />

              <div className="flex flex-wrap items-center gap-[24px] phone:w-full phone:justify-around phone:gap-[16px]">
                <RingGauge
                  value={utilizationPct}
                  max={100}
                  size={116}
                  stroke={8}
                  center={pool ? `${utilizationPct.toFixed(0)}%` : "—"}
                  label="Lent out"
                  sub={pool ? `${formatGroupedTusdt(poolOutstanding, 0)} out` : undefined}
                  tone={utilizationPct > 85 ? "expired" : "accent"}
                />
                <RingGauge
                  value={liquidPct}
                  max={100}
                  size={116}
                  stroke={8}
                  center={pool ? `${liquidPct.toFixed(0)}%` : "—"}
                  label="Free cash"
                  sub={pool ? `${formatGroupedTusdt(poolCash, 0)} free` : undefined}
                  tone="ink"
                />
              </div>
            </div>

            <FlowRail
              compact
              nodes={[
                { label: "You", sub: "Deposit tUSDT", icon: "wallet" },
                {
                  label: "Pool",
                  sub: `Earns ${lenderSharePct}% of fees`,
                  icon: "pool",
                  tone: "accent",
                },
                {
                  label: "Stores",
                  sub: `Paid ${merchantPayoutPct}% upfront`,
                  icon: "store",
                  tone: "ink",
                },
              ]}
            />

            <SplitBar
              segments={splitSegments}
              height={26}
              ariaLabel="Pool money: free cash, lent out and written off"
            />

            <div className="grid grid-cols-4 gap-[12px] tablet:grid-cols-2 phone:grid-cols-2">
              <MetricTile
                icon="layers"
                label="Pool value"
                value={pool ? formatGroupedTusdt(poolValue, 2) : <Skeleton className="h-[24px] w-[80px]" />}
                unit="tUSDT"
              />
              <MetricTile
                icon="coins"
                label="Free cash"
                tone="accent"
                value={pool ? formatGroupedTusdt(poolCash, 2) : <Skeleton className="h-[24px] w-[80px]" />}
                unit="tUSDT"
                barPct={liquidPct}
              />
              <MetricTile
                icon="activity"
                label="Lent out"
                value={pool ? formatGroupedTusdt(poolOutstanding, 2) : <Skeleton className="h-[24px] w-[80px]" />}
                unit="tUSDT"
                barPct={utilizationPct}
              />
              <MetricTile
                icon="pool"
                label="Total shares"
                value={pool ? formatGroupedTusdt(totalShares, 2) : <Skeleton className="h-[24px] w-[80px]" />}
              />
              <MetricTile
                icon="bolt"
                label="Fees to lenders"
                tone={feesToLenders > 0n ? "accent" : "default"}
                value={pool ? formatGroupedTusdt(feesToLenders, 2) : <Skeleton className="h-[24px] w-[72px]" />}
                unit="tUSDT"
              />
              <MetricTile
                icon="shield"
                label="Protocol fees"
                value={pool ? formatGroupedTusdt(protocolFees, 2) : <Skeleton className="h-[24px] w-[72px]" />}
                unit="tUSDT"
              />
              <MetricTile
                icon="alert"
                label="Written off"
                tone={writtenOff > 0n ? "expired" : "default"}
                value={pool ? formatGroupedTusdt(writtenOff, 2) : <Skeleton className="h-[24px] w-[72px]" />}
                unit="tUSDT"
              />
              <MetricTile
                icon="refresh"
                label="Recovered"
                value={pool ? formatGroupedTusdt(recovered, 2) : <Skeleton className="h-[24px] w-[72px]" />}
                unit="tUSDT"
              />
            </div>
          </div>
        )}
      </Panel>

      <Panel
        eyebrow="YOUR POSITION"
        aside={
          meAddress ? (
            <div className="flex flex-wrap items-center gap-[8px]">
              <AddressName address={meAddress} head={8} tail={5} />
              <button
                type="button"
                disabled={faucetMutation.isPending}
                onClick={() => void handleFaucet()}
                className="wl-btn app-focus arche-mono inline-flex h-[32px] cursor-pointer items-center gap-[6px] border border-arche-accent bg-white px-[12px] text-[11px] font-semibold uppercase tracking-[0.05em] text-arche-accent transition-colors hover:bg-arche-accent hover:text-white"
              >
                <Glyph name="coins" size={13} />
                {faucetMutation.isPending ? "Claiming…" : "Get 1K test tUSDT"}
              </button>
            </div>
          ) : (
            <ActionButton
              tone="primary"
              size="small"
              label={connecting ? "Connecting…" : "Connect Keplr"}
              hoverLabel="ME Testnet"
              disabled={connecting}
              onClick={() => void connectKeplr()}
            />
          )
        }
        className="col-span-12"
      >
        {!meAddress ? (
          <div className="flex flex-wrap items-center justify-between gap-[12px] border border-dashed border-arche-line bg-white px-[16px] py-[14px]">
            <div className="flex items-center gap-[10px]">
              <span className="inline-flex h-[32px] w-[32px] items-center justify-center border border-dashed border-arche-line text-arche-accent">
                <Glyph name="wallet" size={16} />
              </span>
              <span className="arche-mono text-[12px] uppercase tracking-[0.05em] text-app-muted">
                Wallet disconnected · {DEPLOYMENT.chainId}
              </span>
            </div>
            <ActionButton
              tone="accent"
              size="small"
              label={connecting ? "Connecting…" : "Connect Keplr"}
              hoverLabel="ME Testnet"
              disabled={connecting}
              onClick={() => void connectKeplr()}
            />
          </div>
        ) : (
          <div className="flex flex-col gap-[12px]">
            <div className="grid grid-cols-4 gap-[12px] tablet:grid-cols-2 phone:grid-cols-2">
              <MetricTile
                icon="layers"
                label="Your shares"
                value={
                  positionQuery.isLoading && !position ? (
                    <Skeleton className="h-[24px] w-[80px]" />
                  ) : (
                    formatGroupedTusdt(userShares, 4)
                  )
                }
              />
              <MetricTile
                icon="coins"
                label="Your value"
                tone="accent"
                value={
                  positionQuery.isLoading && !position ? (
                    <Skeleton className="h-[24px] w-[80px]" />
                  ) : (
                    formatGroupedTusdt(userValue, 4)
                  )
                }
                unit="tUSDT"
              />
              <MetricTile
                icon="activity"
                label="Your part of the pool"
                value={
                  positionQuery.isLoading && !position ? (
                    <Skeleton className="h-[24px] w-[60px]" />
                  ) : (
                    `${userPoolSharePct.toFixed(2)}%`
                  )
                }
                barPct={userPoolSharePct}
              />
              <MetricTile
                icon="wallet"
                label="In your wallet"
                value={
                  balanceQuery.isLoading && balanceQuery.data === undefined ? (
                    <Skeleton className="h-[24px] w-[80px]" />
                  ) : (
                    formatGroupedTusdt(walletBalance, 2)
                  )
                }
                unit="tUSDT"
              />
            </div>

            {faucetStep.status !== "idle" && (
              <div className="flex flex-wrap items-center gap-[10px] border-t border-dashed border-arche-line pt-[10px]">
                <Glyph name="coins" size={13} className="text-arche-accent" />
                {faucetStep.status === "signing" && <Badge tone="live">Confirm in Keplr</Badge>}
                {faucetStep.status === "done" && (
                  <>
                    <Badge tone="accent">+1,000 tUSDT</Badge>
                    {faucetStep.hash && <TxLink hash={faucetStep.hash} />}
                  </>
                )}
                {faucetStep.status === "failed" && (
                  <span className="arche-mono text-[11px] text-app-alert">
                    {faucetStep.message}
                  </span>
                )}
              </div>
            )}
          </div>
        )}
      </Panel>

      <Panel
        eyebrow="WALLET TO POOL"
        title="Deposit"
        aside={
          <span className="inline-flex h-[32px] w-[32px] items-center justify-center border border-dashed border-arche-line bg-white text-arche-accent">
            <Glyph name="arrowDown" size={15} />
          </span>
        }
        className="col-span-6 tablet:col-span-12 phone:col-span-12"
      >
        <div className="flex flex-1 flex-col gap-[16px]">
          <PoolAmountField
            label={`Amount · ${formatGroupedTusdt(walletBalance, 2)} in wallet`}
            unit="tUSDT"
            value={depositInput}
            onChange={(val) => {
              setDepositInput(val);
              if (depositStep.status === "done" || depositStep.status === "failed") {
                setDepositStep({ status: "idle" });
              }
            }}
            maxBaseUnits={meAddress ? walletBalance : undefined}
            disabled={!meAddress || depositMutation.isPending}
            hint={depositProblem ?? undefined}
            hintTone={depositProblem ? "alert" : "faint"}
          />

          <div className="flex flex-wrap items-center justify-between gap-[8px] border border-dashed border-arche-line bg-white px-[14px] py-[10px]">
            <span className="arche-mono app-num inline-flex items-center gap-[6px] text-[12px] font-semibold text-arche-accent">
              <Glyph name="layers" size={13} />
              {estMintedShares !== null
                ? `≈ ${formatGroupedTusdt(estMintedShares, 4)} shares`
                : `1 share = ${formatShareValue(pool?.share_value, 4)} tUSDT`}
            </span>
            <Badge tone={estMintedShares !== null ? "accent" : "neutral"}>
              {postDepositSharePct.toFixed(2)}% of pool
            </Badge>
          </div>

          <div className="mt-auto flex flex-col gap-[16px]">
            <TxStatus state={depositStep} />
            <ActionButton
              size="large"
              tone="primary"
              label={depositMutation.isPending ? "Working…" : "Deposit tUSDT"}
              hoverLabel={depositMutation.isPending ? "Check Keplr…" : undefined}
              disabled={!canDeposit}
              onClick={() => void handleDeposit()}
              className="self-start"
            />
          </div>
        </div>
      </Panel>

      <Panel
        eyebrow="POOL TO WALLET"
        title="Withdraw"
        aside={
          <span className="inline-flex h-[32px] w-[32px] items-center justify-center border border-dashed border-arche-line bg-white text-black">
            <Glyph name="upload" size={15} />
          </span>
        }
        className="col-span-6 tablet:col-span-12 phone:col-span-12"
      >
        <div className="flex flex-1 flex-col gap-[16px]">
          <PoolAmountField
            label={`Shares · ${formatGroupedTusdt(userShares, 4)} yours`}
            unit="SHARES"
            value={withdrawInput}
            onChange={(val) => {
              setWithdrawInput(val);
              if (withdrawStep.status === "done" || withdrawStep.status === "failed") {
                setWithdrawStep({ status: "idle" });
              }
            }}
            maxBaseUnits={meAddress ? userShares : undefined}
            disabled={!meAddress || withdrawMutation.isPending || userShares === 0n}
            hint={withdrawProblem && !exceedsLiquidCash ? withdrawProblem : undefined}
            hintTone="alert"
          />

          <div className="flex flex-wrap items-center justify-between gap-[8px] border border-dashed border-arche-line bg-white px-[14px] py-[10px]">
            <span className="arche-mono app-num inline-flex items-center gap-[6px] text-[12px] font-semibold text-arche-accent">
              <Glyph name="coins" size={13} />
              {estWithdrawPayout !== null
                ? `≈ ${formatGroupedTusdt(estWithdrawPayout, 4)} tUSDT`
                : "≈ 0.0000 tUSDT"}
            </span>
            <Badge tone="neutral">
              Free cash {formatGroupedTusdt(poolCash, 0)}
            </Badge>
          </div>

          {exceedsLiquidCash && estWithdrawPayout !== null && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-[8px] border border-app-expired bg-app-expired/10 px-[12px] py-[9px]"
            >
              <span className="arche-mono app-num inline-flex items-center gap-[6px] text-[11px] font-medium uppercase tracking-[0.04em] text-app-expired-ink">
                <Glyph name="alert" size={13} />
                More than free cash ({formatGroupedTusdt(poolCash, 2)})
              </span>
              {maxLiquidUserShares > 0n && (
                <button
                  type="button"
                  onClick={() => setWithdrawInput(formatExactBaseUnits(maxLiquidUserShares))}
                  className="wl-btn app-focus arche-mono cursor-pointer border border-app-expired bg-white px-[10px] py-[4px] text-[10px] font-semibold uppercase tracking-[0.05em] text-app-expired-ink transition-colors hover:bg-app-expired hover:text-white"
                >
                  Use max
                </button>
              )}
            </div>
          )}

          <div className="mt-auto flex flex-col gap-[16px]">
            <TxStatus state={withdrawStep} />
            <ActionButton
              size="large"
              tone="secondary"
              label={withdrawMutation.isPending ? "Working…" : "Withdraw"}
              hoverLabel={withdrawMutation.isPending ? "Check Keplr…" : undefined}
              disabled={!canWithdraw}
              onClick={() => void handleWithdraw()}
              className="self-start"
            />
          </div>
        </div>
      </Panel>
    </div>
  );
}
