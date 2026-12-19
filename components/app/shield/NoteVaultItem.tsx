"use client";

import { useEffect, useId, useState } from "react";
import {
  ActionButton,
  AddressName,
  Badge,
  Glyph,
  TxLink,
  TxStep,
  shortAddress,
  useNow,
  type TxStepState,
} from "@/components/app/ui";
import { Square } from "@/components/arche/primitives/Square";
import {
  useShieldToBalance,
  useShieldWithdraw,
  type ShieldSpendStep,
  type ShieldWithdrawStep,
} from "@/lib/hooks/useNoctis";
import { TUSDT } from "@/lib/noctis";
import type { StoredNote } from "@/lib/notes-store";
import { spendBlockText, spendBlocks } from "@/lib/shield-guard";

export type SpendReceipt = {
  kind: "balance" | "withdraw";
  denomLabel: string;
  target: string;
  txHash: string;
};

export type NoteVaultItemProps = {
  note: StoredNote;
  /** Every leaf of this note's denomination tree; undefined while loading. */
  leaves: readonly string[] | undefined;
  ownCommitments: ReadonlySet<string>;
  minNoteSet: number;
  meAddress: string | null;
  noctisAddress: string | null;
  hasNoctisAccount: boolean;
  deriving: boolean;
  onDeriveIdentity: () => Promise<unknown>;
  onSpent: (receipt: SpendReceipt) => void;
};

function formatNoteAmount(denom: string): string {
  const whole = BigInt(denom) / TUSDT;
  return `$${whole.toString()}`;
}

function formatNoteDenom(denom: string): string {
  const whole = BigInt(denom) / TUSDT;
  return `${whole.toString()} tUSDT`;
}

function formatCreatedAt(ts: number): string {
  try {
    const d = new Date(ts);
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    const hh = String(d.getHours()).padStart(2, "0");
    const mi = String(d.getMinutes()).padStart(2, "0");
    return `${mm}-${dd} ${hh}:${mi}`;
  } catch {
    return "";
  }
}

export function NoteVaultItem({
  note,
  leaves,
  ownCommitments,
  minNoteSet,
  meAddress,
  noctisAddress,
  hasNoctisAccount,
  deriving,
  onDeriveIdentity,
  onSpent,
}: NoteVaultItemProps) {
  const recipientInputId = useId();
  const [drawer, setDrawer] = useState<"none" | "balance" | "withdraw">("none");
  const [recipient, setRecipient] = useState("");
  const [copiedCommitment, setCopiedCommitment] = useState(false);
  const now = useNow();

  const [claimStep, setClaimStep] = useState<TxStepState>({ status: "idle" });
  const [claimStageDetail, setClaimStageDetail] = useState<string | undefined>(undefined);

  const [withdrawStep, setWithdrawStep] = useState<TxStepState>({ status: "idle" });
  const [withdrawStageDetail, setWithdrawStageDetail] = useState<string | undefined>(undefined);

  const shieldToBalance = useShieldToBalance();
  const shieldWithdraw = useShieldWithdraw();

  useEffect(() => {
    if (!copiedCommitment) return;
    const timer = window.setTimeout(() => setCopiedCommitment(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copiedCommitment]);

  const denomStamp = formatNoteAmount(note.denom);
  const denomLabel = formatNoteDenom(note.denom);
  const blocks =
    leaves && now !== null
      ? spendBlocks({ commitment: note.commitment, createdAt: note.createdAt, now, leaves, ownCommitments, minNoteSet })
      : null;
  const treeReady = blocks !== null && blocks.length === 0;
  const blockNotice = blocks === null ? (
    <span className="arche-mono text-[11px] text-app-muted">Checking the anonymity set…</span>
  ) : blocks.length > 0 ? (
    <ul className="arche-mono flex flex-col gap-[4px] border border-app-expired bg-app-expired/10 px-[10px] py-[8px] text-[11px] text-app-expired-ink">
      {blocks.map((b) => (
        <li key={b.reason} className="flex items-start gap-[6px]">
          <Glyph name={b.reason === "delay" ? "clock" : "lock"} size={12} className="mt-[2px] shrink-0" />
          {spendBlockText(b)}
        </li>
      ))}
    </ul>
  ) : null;
  const trimmedRecipient = recipient.trim();
  const recipientValid = /^me1[a-z0-9]{20,}$/.test(trimmedRecipient);

  const isBusy = shieldToBalance.isPending || shieldWithdraw.isPending;

  const canClaim =
    !note.spent &&
    treeReady &&
    Boolean(noctisAddress) &&
    hasNoctisAccount &&
    !isBusy;

  const canWithdraw =
    !note.spent &&
    treeReady &&
    recipientValid &&
    !isBusy;

  function copyCommitment() {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(note.commitment).then(() => setCopiedCommitment(true));
  }

  async function handleClaimToBalance() {
    if (!canClaim || !noctisAddress) return;
    setClaimStep({ status: "proving" });
    setClaimStageDetail("Loading tree…");
    try {
      const tx = await shieldToBalance.mutateAsync({
        note,
        onStep: (step: ShieldSpendStep) => {
          if (step === "tree") {
            setClaimStep({ status: "proving" });
            setClaimStageDetail("Loading Merkle tree…");
          } else if (step === "prove") {
            setClaimStep({ status: "proving" });
            setClaimStageDetail("Proving Groth16…");
          } else if (step === "submit") {
            setClaimStep({ status: "signing" });
            setClaimStageDetail("Submitting shield_to_balance…");
          } else if (step === "done") {
            setClaimStageDetail("Credited to balance.");
          }
        },
      });
      setClaimStep({ status: "done", hash: tx.txHash });
      if (tx.alreadyDone) {
        setClaimStageDetail("This note was already spent earlier. Nothing new was credited.");
        return;
      }
      onSpent({
        kind: "balance",
        denomLabel,
        target: noctisAddress,
        txHash: tx.txHash,
      });
    } catch (err) {
      setClaimStep({
        status: "failed",
        message: err instanceof Error ? err.message : "Claim failed.",
      });
    }
  }

  async function handleGaslessWithdraw() {
    if (!canWithdraw) return;
    setWithdrawStep({ status: "proving" });
    setWithdrawStageDetail("Loading tree…");
    try {
      const tx = await shieldWithdraw.mutateAsync({
        note,
        recipient: trimmedRecipient,
        onStep: (step: ShieldWithdrawStep) => {
          if (step === "tree") {
            setWithdrawStep({ status: "proving" });
            setWithdrawStageDetail("Loading Merkle tree…");
          } else if (step === "prove") {
            setWithdrawStep({ status: "proving" });
            setWithdrawStageDetail("Proving Groth16…");
          } else if (step === "relay") {
            setWithdrawStep({ status: "relaying" });
            setWithdrawStageDetail("Relaying /shield-withdraw…");
          } else if (step === "done") {
            setWithdrawStageDetail("Payout confirmed.");
          }
        },
      });
      setWithdrawStep({ status: "done", hash: tx.txHash });
      if (tx.alreadyDone) {
        setWithdrawStageDetail("This note was already spent earlier. Nothing new was paid out.");
        return;
      }
      onSpent({
        kind: "withdraw",
        denomLabel,
        target: trimmedRecipient,
        txHash: tx.txHash,
      });
    } catch (err) {
      setWithdrawStep({
        status: "failed",
        message: err instanceof Error ? err.message : "Withdraw failed.",
      });
    }
  }

  return (
    <article className="relative bg-white p-[16px] phone:p-[14px]">
      <Square className="pointer-events-none" />
      <div className="relative flex flex-col gap-[12px]">
        {/* Crisp Bearer-Note Row */}
        <div className="flex flex-wrap items-center justify-between gap-[14px]">
          <div className="flex min-w-0 flex-1 items-center gap-[14px] phone:w-full">
            {/* Visual Denomination Stamp */}
            <div
              className={`relative flex h-[54px] w-[66px] shrink-0 flex-col items-center justify-center border border-dashed ${
                note.spent
                  ? "border-black/20 bg-app-wash text-app-faint"
                  : "border-arche-accent bg-arche-accent text-white"
              }`}
            >
              <span className="arche-mono app-num text-[20px] leading-none font-semibold tracking-[-0.03em]">
                {denomStamp}
              </span>
              <span
                className={`arche-mono mt-[3px] text-[9px] uppercase tracking-[0.06em] ${
                  note.spent ? "text-app-faint" : "text-white/75"
                }`}
              >
                tUSDT
              </span>
            </div>

            {/* Metadata Stack */}
            <div className="flex min-w-0 flex-1 flex-col gap-[6px]">
              <div className="flex flex-wrap items-center gap-[8px]">
                {/* Status dot + label */}
                <span className="arche-mono inline-flex items-center gap-[5px] text-[11px] font-semibold uppercase tracking-[0.05em] text-black">
                  <span
                    className={`inline-block size-[6px] rounded-full ${
                      note.spent ? "bg-black/25" : "bg-arche-accent"
                    }`}
                  />
                  {note.spent ? "Spent" : note.status === "pending" ? "Pending" : "Unspent"}
                </span>

                {/* Tree readiness chip */}
                {!note.spent && (
                  <span
                    className={`arche-mono inline-flex h-[18px] items-center gap-[4px] border px-[6px] text-[10px] font-medium uppercase tracking-[0.05em] ${
                      treeReady
                        ? "border-arche-accent bg-arche-accent/8 text-arche-accent"
                        : "border-app-expired bg-app-expired/10 text-app-expired-ink"
                    }`}
                  >
                    {treeReady
                      ? "LIVE"
                      : blocks?.[0]?.reason === "delay"
                        ? `WAIT ${Math.ceil(blocks[0].waitMs / 1000)}s`
                        : blocks === null
                          ? "…"
                          : "LOCKED"}
                  </span>
                )}

                {note.label && (
                  <span className="truncate font-serif text-[19px] leading-[20px] text-black">
                    {note.label}
                  </span>
                )}

                <span className="arche-mono text-[10px] text-app-faint">
                  {formatCreatedAt(note.createdAt)}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-[14px] gap-y-[4px]">
                <button
                  type="button"
                  onClick={copyCommitment}
                  title={note.commitment}
                  aria-label={copiedCommitment ? "Commitment copied" : "Copy commitment"}
                  className="app-focus arche-mono inline-flex cursor-pointer items-center gap-[5px] text-[11px] text-app-muted transition-colors hover:text-arche-accent"
                >
                  <span>{shortAddress(note.commitment, 8, 5)}</span>
                  <span className="border border-dashed border-arche-line px-[4px] py-[1px] text-[9px] uppercase tracking-[0.05em]">
                    {copiedCommitment ? "ok" : "copy"}
                  </span>
                </button>

                {note.depositTx && (
                  <span className="inline-flex items-center gap-[4px]">
                    <span className="arche-mono text-[10px] uppercase text-app-faint">in</span>
                    <TxLink hash={note.depositTx} />
                  </span>
                )}
                {note.spentTx && (
                  <span className="inline-flex items-center gap-[4px]">
                    <span className="arche-mono text-[10px] uppercase text-app-faint">out</span>
                    <TxLink hash={note.spentTx} />
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* 2 Clean Icon-Led Action Buttons */}
          {!note.spent && (
            <div className="flex shrink-0 items-center gap-[8px] phone:w-full">
              <button
                type="button"
                disabled={isBusy}
                aria-expanded={drawer === "balance"}
                onClick={() => setDrawer((prev) => (prev === "balance" ? "none" : "balance"))}
                className={`wl-btn app-focus arche-mono inline-flex h-[34px] flex-1 cursor-pointer items-center justify-center gap-[6px] border px-[12px] text-[11px] font-semibold uppercase tracking-[0.04em] transition-colors ${
                  drawer === "balance"
                    ? "border-arche-accent bg-arche-accent text-white"
                    : "border-dashed border-arche-line bg-arche-bg text-black hover:border-arche-accent hover:text-arche-accent"
                }`}
              >
                <Glyph name="key" size={13} />
                → Balance
              </button>

              <button
                type="button"
                disabled={isBusy}
                aria-expanded={drawer === "withdraw"}
                onClick={() => setDrawer((prev) => (prev === "withdraw" ? "none" : "withdraw"))}
                className={`wl-btn app-focus arche-mono inline-flex h-[34px] flex-1 cursor-pointer items-center justify-center gap-[6px] border px-[12px] text-[11px] font-semibold uppercase tracking-[0.04em] transition-colors ${
                  drawer === "withdraw"
                    ? "border-black bg-black text-white"
                    : "border-dashed border-arche-line bg-arche-bg text-black hover:border-arche-accent hover:text-arche-accent"
                }`}
              >
                <Glyph name="send" size={13} />
                → Wallet
              </button>
            </div>
          )}
        </div>

        {/* Inline Drawer 1: Claim → Noctis Balance */}
        {!note.spent && drawer === "balance" && (
          <div className="flex flex-col gap-[12px] border border-dashed border-arche-accent/60 bg-app-wash p-[14px]">
            <div className="flex flex-wrap items-center justify-between gap-[8px]">
              <span className="arche-mono inline-flex items-center gap-[6px] text-[11px] font-semibold uppercase tracking-[0.05em] text-arche-accent">
                <Glyph name="key" size={13} />
                Claim {denomLabel} → Balance
              </span>
              <Badge tone="neutral">ZK · Gasless</Badge>
            </div>

            {!noctisAddress ? (
              <div className="flex flex-wrap items-center justify-between gap-[10px] border border-dashed border-arche-line bg-white px-[12px] py-[10px]">
                <span className="arche-mono text-[11px] text-app-muted">
                  Derive Noctis identity first
                </span>
                <ActionButton
                  tone="accent"
                  size="small"
                  label={deriving ? "Deriving…" : "Derive ID"}
                  hoverLabel="Keplr sign"
                  disabled={deriving}
                  onClick={() => void onDeriveIdentity()}
                />
              </div>
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-[8px] border border-dashed border-arche-line bg-white px-[12px] py-[8px]">
                <AddressName address={noctisAddress} head={10} tail={6} />
                {hasNoctisAccount ? (
                  <Badge tone="accent">Active</Badge>
                ) : (
                  <Badge tone="expired">Open on /account</Badge>
                )}
              </div>
            )}

            {blockNotice}

            <ol>
              <TxStep
                index={1}
                label="shield_to_balance"
                state={claimStep}
                detail={claimStageDetail}
              />
            </ol>

            <ActionButton
              tone="accent"
              size="small"
              label={
                shieldToBalance.isPending
                  ? claimStep.status === "proving"
                    ? "Proving…"
                    : "Submitting…"
                  : `Claim ${denomStamp}`
              }
              hoverLabel={shieldToBalance.isPending ? "Working…" : "Gasless ZK"}
              disabled={!canClaim}
              onClick={() => void handleClaimToBalance()}
              className="self-start"
            />
          </div>
        )}

        {/* Inline Drawer 2: Gasless Withdraw → ME ID Wallet */}
        {!note.spent && drawer === "withdraw" && (
          <div className="flex flex-col gap-[12px] border border-dashed border-arche-line bg-arche-bg p-[14px]">
            <div className="flex flex-wrap items-center justify-between gap-[8px]">
              <span className="arche-mono inline-flex items-center gap-[6px] text-[11px] font-semibold uppercase tracking-[0.05em] text-black">
                <Glyph name="send" size={13} />
                Withdraw {denomLabel} → ME ID
              </span>
              <Badge tone="live">Relayer Paid</Badge>
            </div>

            <div className="flex flex-col gap-[6px]">
              <div className="flex flex-wrap items-center justify-between gap-[8px]">
                <label
                  htmlFor={recipientInputId}
                  className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-muted"
                >
                  Active ME ID recipient
                </label>
                {meAddress && trimmedRecipient !== meAddress && (
                  <button
                    type="button"
                    onClick={() => setRecipient(meAddress)}
                    className="arche-mono app-link cursor-pointer text-[11px] text-arche-accent"
                  >
                    Use my ME ID wallet
                  </button>
                )}
              </div>
              <input
                id={recipientInputId}
                type="text"
                autoComplete="off"
                placeholder="me1..."
                value={recipient}
                disabled={shieldWithdraw.isPending}
                onChange={(e) => setRecipient(e.target.value)}
                className="wl-field bg-white px-[12px] py-[9px] text-[13px] leading-[20px]"
              />
              {trimmedRecipient.length > 0 && !recipientValid && (
                <span className="arche-mono text-[11px] text-app-alert">
                  Valid me1… address required
                </span>
              )}
              <span
                className={`arche-mono text-[11px] ${
                  meAddress && trimmedRecipient === meAddress ? "text-app-expired-ink" : "text-app-muted"
                }`}
              >
                A withdraw to the wallet that made the deposit links the two on chain.
              </span>
            </div>

            {blockNotice}

            <ol>
              <TxStep
                index={1}
                label="POST /shield-withdraw"
                state={withdrawStep}
                detail={withdrawStageDetail}
              />
            </ol>

            <ActionButton
              tone="primary"
              size="small"
              label={
                shieldWithdraw.isPending
                  ? withdrawStep.status === "proving"
                    ? "Proving…"
                    : "Relaying…"
                  : `Withdraw ${denomStamp}`
              }
              hoverLabel={shieldWithdraw.isPending ? "Working…" : "Gasless ZK"}
              disabled={!canWithdraw}
              onClick={() => void handleGaslessWithdraw()}
              className="self-start"
            />
          </div>
        )}
      </div>
    </article>
  );
}
