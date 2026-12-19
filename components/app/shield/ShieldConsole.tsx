"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  ActionButton,
  AddressName,
  Badge,
  DenomChip,
  EmptyState,
  FlowRail,
  Glyph,
  Panel,
  Skeleton,
  TxLink,
  TxStep,
  shortAddress,
  type TxStepState,
} from "@/components/app/ui";
import { Square } from "@/components/arche/primitives/Square";
import { queryAllNotes } from "@/lib/chain";
import { DEPLOYMENT } from "@/lib/deployment";
import {
  useAccount,
  useBalanceToShield,
  useNoteTrees,
  useProtocolConfig,
  useShieldDeposit,
  useStoredNotes,
  useTusdtBalance,
  type NoteTreesMap,
} from "@/lib/hooks/useNoctis";
import { NOTE_DENOMS, TUSDT } from "@/lib/noctis";
import { exportNotesJson, importNotesJson } from "@/lib/notes-store";
import { useNoctisWallet } from "@/lib/wallet";
import { NoteVaultItem, type SpendReceipt } from "./NoteVaultItem";

type DenomKey = keyof NoteTreesMap;
type VaultFilter = "unspent" | "all" | "spent";
type MintSource = "wallet" | "balance";

const DENOM_OPTIONS: readonly { key: DenomKey; base: bigint; label: string; stamp: string }[] = [
  { key: "1000000", base: NOTE_DENOMS[0], label: "tUSDT Note", stamp: "$1" },
  { key: "10000000", base: NOTE_DENOMS[1], label: "tUSDT Note", stamp: "$10" },
  { key: "100000000", base: NOTE_DENOMS[2], label: "tUSDT Note", stamp: "$100" },
];

function formatGroupedTusdt(amount: string | bigint, digits = 2): string {
  const v = BigInt(amount);
  const whole = v / TUSDT;
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = (v % TUSDT).toString().padStart(6, "0").slice(0, digits);
  return digits > 0 ? `${wholeStr}.${frac}` : wholeStr;
}

export function ShieldConsole() {
  const {
    meAddress,
    connectKeplr,
    connecting,
    noctisAddress,
    deriveIdentity,
    deriving,
  } = useNoctisWallet();

  const noteTreesQuery = useNoteTrees();
  const configQuery = useProtocolConfig();
  const meBalanceQuery = useTusdtBalance(meAddress);
  const noctisAccountQuery = useAccount(noctisAddress);
  const storedNotes = useStoredNotes();

  const shieldDepositMutation = useShieldDeposit();
  const balanceToShieldMutation = useBalanceToShield();

  // Unified Mint Studio State
  const labelInputId = useId();
  const [source, setSource] = useState<MintSource>("wallet");
  const [selectedDenom, setSelectedDenom] = useState<DenomKey>("10000000");
  const [qty, setQty] = useState<number>(1);
  const [label, setLabel] = useState("");
  const [depositStep, setDepositStep] = useState<TxStepState>({ status: "idle" });
  const [balanceStep, setBalanceStep] = useState<TxStepState>({ status: "idle" });

  // Vault Controls
  const importTextareaId = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<VaultFilter>("unspent");
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importFeedback, setImportFeedback] = useState<{
    tone: "accent" | "alert";
    message: string;
  } | null>(null);
  const [exportStatus, setExportStatus] = useState<"idle" | "downloaded" | "copied">("idle");
  const [lastReceipt, setLastReceipt] = useState<SpendReceipt | null>(null);

  useEffect(() => {
    if (exportStatus === "idle") return;
    const timer = window.setTimeout(() => setExportStatus("idle"), 1800);
    return () => window.clearTimeout(timer);
  }, [exportStatus]);

  const noteTrees = noteTreesQuery.data;
  const minNoteSet = configQuery.data?.min_note_set ?? DEPLOYMENT.params.minNoteSet;
  const treeSizes = noteTrees ? DENOM_OPTIONS.map((o) => noteTrees[o.key].size).join(",") : null;
  const leavesQuery = useQuery({
    queryKey: ["noctis", "noteLeaves", treeSizes],
    queryFn: async () =>
      Object.fromEntries(
        await Promise.all(DENOM_OPTIONS.map(async (o) => [o.key, await queryAllNotes(o.base)] as const)),
      ) as Record<DenomKey, string[]>,
    enabled: treeSizes !== null,
    staleTime: 15_000,
  });
  const ownCommitments = useMemo(() => new Set(storedNotes.map((n) => n.commitment)), [storedNotes]);

  const meTusdtBalance = meBalanceQuery.data ? BigInt(meBalanceQuery.data) : 0n;
  const noctisAccount = noctisAccountQuery.data;
  const noctisBalance = noctisAccount ? BigInt(noctisAccount.account.balance) : 0n;

  const activeOpt = DENOM_OPTIONS.find((o) => o.key === selectedDenom) ?? DENOM_OPTIONS[1];
  const activeTree = noteTrees?.[selectedDenom];
  const effectiveQty = source === "wallet" ? qty : 1;
  const totalBase = activeOpt.base * BigInt(effectiveQty);

  const insufficientMeBalance =
    source === "wallet" && Boolean(meAddress) && totalBase > meTusdtBalance;
  const insufficientNoctisBalance =
    source === "balance" && Boolean(noctisAccount) && activeOpt.base > noctisBalance;

  const isMinting =
    source === "wallet" ? shieldDepositMutation.isPending : balanceToShieldMutation.isPending;
  const activeStep = source === "wallet" ? depositStep : balanceStep;

  // Local vault counts
  const { unspentCount, spentCount, unspentValueBase, unspentByDenom } = useMemo(() => {
    let unspent = 0;
    let spent = 0;
    let value = 0n;
    const byDenom: Record<DenomKey, number> = {
      "1000000": 0,
      "10000000": 0,
      "100000000": 0,
    };
    for (const note of storedNotes) {
      if (note.spent) {
        spent += 1;
      } else if (note.status !== "pending") {
        unspent += 1;
        value += BigInt(note.denom);
        if (note.denom in byDenom) {
          byDenom[note.denom as DenomKey] += 1;
        }
      }
    }
    return {
      unspentCount: unspent,
      spentCount: spent,
      unspentValueBase: value,
      unspentByDenom: byDenom,
    };
  }, [storedNotes]);

  const filteredNotes = useMemo(() => {
    if (filter === "unspent") return storedNotes.filter((n) => !n.spent && n.status !== "pending");
    if (filter === "spent") return storedNotes.filter((n) => n.spent);
    return storedNotes;
  }, [storedNotes, filter]);

  function resetActiveStep() {
    if (source === "wallet") {
      if (depositStep.status === "done" || depositStep.status === "failed") {
        setDepositStep({ status: "idle" });
      }
    } else if (balanceStep.status === "done" || balanceStep.status === "failed") {
      setBalanceStep({ status: "idle" });
    }
  }

  async function handleMint() {
    if (source === "wallet") {
      if (!meAddress || insufficientMeBalance || shieldDepositMutation.isPending) return;
      setDepositStep({ status: "signing" });
      try {
        const res = await shieldDepositMutation.mutateAsync({
          denom: activeOpt.base,
          count: qty,
          label: label.trim() || undefined,
        });
        setDepositStep({ status: "done", hash: res.txHash });
        setLabel("");
      } catch (err) {
        setDepositStep({
          status: "failed",
          message: err instanceof Error ? err.message : "Shield deposit failed.",
        });
      }
      return;
    }

    if (
      !noctisAddress ||
      !noctisAccount ||
      insufficientNoctisBalance ||
      balanceToShieldMutation.isPending
    ) {
      return;
    }
    setBalanceStep({ status: "signing" });
    try {
      const res = await balanceToShieldMutation.mutateAsync({
        denom: activeOpt.base,
        count: 1,
        label: label.trim() || undefined,
      });
      setBalanceStep({ status: "done", hash: res.txHash });
      setLabel("");
    } catch (err) {
      setBalanceStep({
        status: "failed",
        message: err instanceof Error ? err.message : "Balance shield failed.",
      });
    }
  }

  function handleExportDownload() {
    const json = exportNotesJson();
    const blob = new Blob([json], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "noctis-notes-backup.json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportStatus("downloaded");
  }

  function handleExportCopy() {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    const json = exportNotesJson();
    void navigator.clipboard.writeText(json).then(() => setExportStatus("copied"));
  }

  function handleImportSubmit(rawOverride?: string) {
    const payload = (rawOverride ?? importText).trim();
    if (!payload) {
      setImportFeedback({ tone: "alert", message: "Paste JSON or choose a file" });
      return;
    }
    try {
      const result = importNotesJson(payload);
      setImportFeedback({
        tone: "accent",
        message: `+${result.added} added · ${result.updated} updated (${result.total} total)`,
      });
      setImportText("");
    } catch (err) {
      setImportFeedback({
        tone: "alert",
        message: err instanceof Error ? err.message : "Invalid backup JSON",
      });
    }
  }

  function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      setImportText(text);
      handleImportSubmit(text);
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  return (
    <div className="grid grid-cols-12 gap-[20px]">
      {/* 1. Privacy FlowRail */}
      <section className="col-span-12" aria-label="Shielded note privacy flow">
        <FlowRail
          unlinkAfterIndex={1}
          nodes={[
            { label: "ME ID", sub: "Public", icon: "user" },
            { label: "Note Tree", sub: "ZK", icon: "shield", tone: "accent" },
            { label: "Noctis", sub: "Private", icon: "key", tone: "ink" },
          ]}
        />
      </section>

      {/* 2. Interactive DenomChip Selector Cards ($1 / $10 / $100) */}
      <section className="col-span-12 flex flex-col gap-[10px]" aria-label="Note pool denominations">
        <div className="flex flex-wrap items-center justify-between gap-[8px]">
          <span className="arche-mono inline-flex items-center gap-[6px] text-[11px] uppercase tracking-[0.06em] text-arche-accent">
            <Glyph name="layers" size={13} />
            Select denomination · min set {minNoteSet}
          </span>
          <span className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-faint">
            Click card to mint
          </span>
        </div>

        {noteTreesQuery.error && !noteTrees ? (
          <EmptyState tone="alert" title="Tree query failed">
            {noteTreesQuery.error.message}
          </EmptyState>
        ) : (
          <div className="grid grid-cols-3 gap-[14px] phone:grid-cols-1">
            {DENOM_OPTIONS.map((opt) => {
              const tree = noteTrees?.[opt.key];
              return (
                <DenomChip
                  key={opt.key}
                  amount={opt.stamp}
                  denomLabel={opt.label}
                  count={tree?.size ?? 0}
                  minSet={minNoteSet}
                  localCount={unspentByDenom[opt.key]}
                  selected={selectedDenom === opt.key}
                  onClick={() => {
                    setSelectedDenom(opt.key);
                    resetActiveStep();
                  }}
                />
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Unified Mint Studio Panel */}
      <Panel
        eyebrow="MINT NOTE"
        title="Bearer-Note Studio"
        aside={
          <div className="flex flex-wrap items-center gap-[6px]" role="tablist" aria-label="Mint source">
            <button
              type="button"
              role="tab"
              aria-selected={source === "wallet"}
              onClick={() => setSource("wallet")}
              className={`wl-btn app-focus arche-mono inline-flex h-[32px] cursor-pointer items-center gap-[6px] border px-[12px] text-[11px] font-semibold uppercase tracking-[0.04em] transition-colors ${
                source === "wallet"
                  ? "border-black bg-black text-white"
                  : "border-dashed border-arche-line bg-white text-black hover:border-arche-accent hover:text-arche-accent"
              }`}
            >
              <Glyph name="wallet" size={13} />
              ME ID Wallet
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={source === "balance"}
              onClick={() => setSource("balance")}
              className={`wl-btn app-focus arche-mono inline-flex h-[32px] cursor-pointer items-center gap-[6px] border px-[12px] text-[11px] font-semibold uppercase tracking-[0.04em] transition-colors ${
                source === "balance"
                  ? "border-arche-accent bg-arche-accent text-white"
                  : "border-dashed border-arche-line bg-white text-black hover:border-arche-accent hover:text-arche-accent"
              }`}
            >
              <Glyph name="key" size={13} />
              Noctis Balance
            </button>
          </div>
        }
        className="col-span-12"
      >
        <div className="grid grid-cols-12 gap-[20px]">
          {/* Left: Clean Visual Controls */}
          <div className="col-span-7 flex flex-col gap-[16px] tablet:col-span-12 phone:col-span-12">
            {/* Big Denom Chip Selector */}
            <div className="flex flex-col gap-[6px]">
              <span className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-muted">
                Denomination
              </span>
              <div className="grid grid-cols-3 gap-[8px]">
                {DENOM_OPTIONS.map((opt) => {
                  const active = selectedDenom === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      disabled={isMinting}
                      onClick={() => {
                        setSelectedDenom(opt.key);
                        resetActiveStep();
                      }}
                      className={`wl-btn app-focus arche-mono app-num flex cursor-pointer items-center justify-center gap-[6px] border py-[12px] text-[18px] font-semibold transition-colors ${
                        active
                          ? "border-arche-accent bg-arche-accent text-white"
                          : "border-dashed border-arche-line bg-white text-black hover:border-arche-accent hover:text-arche-accent"
                      }`}
                    >
                      <Glyph name="note" size={15} />
                      {opt.stamp}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity Stepper (- / 1..5 / +) + Optional Short Label */}
            <div className="grid grid-cols-12 gap-[12px]">
              <div className="col-span-5 flex flex-col gap-[6px] phone:col-span-12">
                <span className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-muted">
                  Quantity
                </span>
                {source === "wallet" ? (
                  <div className="flex items-stretch">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={isMinting || qty <= 1}
                      onClick={() => {
                        setQty((n) => Math.max(1, n - 1));
                        resetActiveStep();
                      }}
                      className="wl-btn app-focus arche-mono flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center border border-dashed border-arche-line bg-white text-[18px] font-semibold text-black hover:border-arche-accent hover:text-arche-accent"
                    >
                      −
                    </button>
                    <div className="arche-mono app-num flex flex-1 items-center justify-center border-y border-dashed border-arche-line bg-white text-[18px] font-semibold text-black">
                      {qty}
                      <span className="ml-[4px] text-[11px] font-normal text-app-faint">/ 5</span>
                    </div>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={isMinting || qty >= 5}
                      onClick={() => {
                        setQty((n) => Math.min(5, n + 1));
                        resetActiveStep();
                      }}
                      className="wl-btn app-focus arche-mono flex h-[44px] w-[44px] shrink-0 cursor-pointer items-center justify-center border border-dashed border-arche-line bg-white text-[18px] font-semibold text-black hover:border-arche-accent hover:text-arche-accent"
                    >
                      <Glyph name="plus" size={16} />
                    </button>
                  </div>
                ) : (
                  <div className="arche-mono flex h-[44px] items-center justify-center gap-[6px] border border-dashed border-arche-line bg-white text-[12px] font-medium uppercase tracking-[0.05em] text-arche-accent">
                    <Glyph name="bolt" size={13} />
                    1 Note · Gasless
                  </div>
                )}
              </div>

              <div className="col-span-7 flex flex-col gap-[6px] phone:col-span-12">
                <label
                  htmlFor={labelInputId}
                  className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-muted"
                >
                  Label (local)
                </label>
                <input
                  id={labelInputId}
                  type="text"
                  maxLength={64}
                  placeholder="Optional tag…"
                  value={label}
                  disabled={isMinting}
                  onChange={(e) => setLabel(e.target.value)}
                  className="wl-field h-[44px] bg-white px-[12px] text-[13px] leading-[20px]"
                />
              </div>
            </div>

            {/* Inline status chips for missing balance / account */}
            {source === "wallet" && insufficientMeBalance && (
              <span className="arche-mono inline-flex items-center gap-[6px] self-start border border-app-alert/50 bg-app-alert/8 px-[10px] py-[6px] text-[11px] font-medium text-app-alert">
                <Glyph name="alert" size={13} />
                Insufficient ME balance ({formatGroupedTusdt(meTusdtBalance, 2)})
              </span>
            )}
            {source === "balance" &&
              noctisAddress &&
              !noctisAccountQuery.isLoading &&
              !noctisAccount && (
                <span className="arche-mono inline-flex items-center gap-[6px] self-start border border-app-expired bg-app-expired/10 px-[10px] py-[6px] text-[11px] font-medium text-app-expired-ink">
                  <Glyph name="alert" size={13} />
                  Open account on /account first
                </span>
              )}
            {source === "balance" && insufficientNoctisBalance && (
              <span className="arche-mono inline-flex items-center gap-[6px] self-start border border-app-alert/50 bg-app-alert/8 px-[10px] py-[6px] text-[11px] font-medium text-app-alert">
                <Glyph name="alert" size={13} />
                Insufficient Noctis balance ({formatGroupedTusdt(noctisBalance, 2)})
              </span>
            )}

            <ol className="mt-auto">
              <TxStep
                index={1}
                label={source === "wallet" ? "shield_deposit" : "balance_to_shield"}
                state={activeStep}
                detail={
                  source === "wallet"
                    ? `${effectiveQty} × ${activeOpt.stamp} → local vault`
                    : `1 × ${activeOpt.stamp} · gasless`
                }
              />
            </ol>

            {/* Primary CTA */}
            {source === "wallet" ? (
              meAddress ? (
                <ActionButton
                  size="large"
                  tone="primary"
                  label={
                    shieldDepositMutation.isPending
                      ? "Minting…"
                      : `Mint ${effectiveQty} × ${activeOpt.stamp}`
                  }
                  hoverLabel={shieldDepositMutation.isPending ? "Check Keplr…" : "1 transaction"}
                  disabled={shieldDepositMutation.isPending || insufficientMeBalance}
                  onClick={() => void handleMint()}
                  className="self-start"
                />
              ) : (
                <ActionButton
                  size="large"
                  tone="primary"
                  label={connecting ? "Connecting…" : "Connect Keplr"}
                  hoverLabel="ME Testnet"
                  disabled={connecting}
                  onClick={() => void connectKeplr()}
                  className="self-start"
                />
              )
            ) : !noctisAddress ? (
              <ActionButton
                size="large"
                tone="accent"
                label={deriving ? "Deriving…" : "Derive Noctis ID"}
                hoverLabel="Sign in Keplr"
                disabled={deriving}
                onClick={() => void deriveIdentity()}
                className="self-start"
              />
            ) : (
              <ActionButton
                size="large"
                tone="accent"
                label={
                  balanceToShieldMutation.isPending
                    ? "Shielding…"
                    : `Shield ${activeOpt.stamp} Gaslessly`
                }
                hoverLabel={balanceToShieldMutation.isPending ? "Submitting…" : "Gasless tx"}
                disabled={
                  balanceToShieldMutation.isPending ||
                  !noctisAccount ||
                  insufficientNoctisBalance
                }
                onClick={() => void handleMint()}
                className="self-start"
              />
            )}
          </div>

          {/* Right: Live Bearer-Note Ticket Preview */}
          <div className="col-span-5 flex flex-col tablet:col-span-12 phone:col-span-12">
            <div className="relative flex h-full flex-col justify-between gap-[18px] bg-white p-[20px]">
              <Square />
              <div className="relative flex items-center justify-between gap-[8px]">
                <Badge tone={source === "balance" ? "live" : "accent"}>
                  {source === "balance" ? "Gasless" : "CW20 Send"}
                </Badge>
                <span className="arche-mono text-[10px] uppercase tracking-[0.06em] text-app-faint">
                  Depth {activeTree?.depth ?? 20}
                </span>
              </div>

              <div className="relative flex items-baseline justify-between gap-[12px] border-y border-dashed border-arche-line py-[18px]">
                <div className="flex flex-col">
                  <span className="arche-mono text-[10px] uppercase tracking-[0.06em] text-app-faint">
                    Total mint
                  </span>
                  <span className="arche-mono app-num mt-[4px] text-[44px] leading-none font-semibold tracking-[-0.04em] text-arche-accent phone:text-[36px]">
                    ${formatGroupedTusdt(totalBase, 0)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="arche-mono text-[11px] font-semibold uppercase text-black">
                    {effectiveQty} × {activeOpt.stamp}
                  </span>
                  {label.trim() && (
                    <div className="mt-[2px] max-w-[140px] truncate font-serif text-[18px] leading-[20px] text-black">
                      {label.trim()}
                    </div>
                  )}
                </div>
              </div>

              <dl className="arche-mono relative flex flex-col gap-[8px] text-[12px]">
                <div className="flex items-center justify-between gap-[8px]">
                  <dt className="text-app-faint">
                    {source === "wallet" ? "ME Wallet" : "Noctis Bal"}
                  </dt>
                  <dd className="app-num font-medium text-black">
                    {source === "wallet" ? (
                      meAddress ? (
                        meBalanceQuery.isLoading && meBalanceQuery.data === undefined ? (
                          <Skeleton className="h-[14px] w-[72px]" />
                        ) : (
                          `${formatGroupedTusdt(meTusdtBalance, 2)} tUSDT`
                        )
                      ) : (
                        "—"
                      )
                    ) : noctisAddress ? (
                      noctisAccountQuery.isLoading && noctisAccount === undefined ? (
                        <Skeleton className="h-[14px] w-[72px]" />
                      ) : noctisAccount ? (
                        `${formatGroupedTusdt(noctisBalance, 2)} tUSDT`
                      ) : (
                        "Unopened"
                      )
                    ) : (
                      "—"
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-[8px]">
                  <dt className="text-app-faint">Signer</dt>
                  <dd className="text-black">
                    {source === "wallet" && meAddress ? (
                      <AddressName address={meAddress} head={7} tail={4} />
                    ) : source === "balance" && noctisAddress ? (
                      <AddressName address={noctisAddress} head={7} tail={4} />
                    ) : (
                      <span className="text-app-faint">—</span>
                    )}
                  </dd>
                </div>

                <div className="flex items-center justify-between gap-[8px]">
                  <dt className="text-app-faint">Tree Root</dt>
                  <dd className="text-black" title={activeTree?.root ?? ""}>
                    {activeTree ? shortAddress(activeTree.root, 8, 5) : "—"}
                  </dd>
                </div>
              </dl>
            </div>
          </div>
        </div>
      </Panel>

      {/* 4. Visual Note Vault */}
      <Panel
        eyebrow="NOTE VAULT · noctis_notes_v1"
        title="Bearer Notes"
        aside={
          <div className="flex flex-wrap items-center gap-[6px]">
            <button
              type="button"
              onClick={handleExportDownload}
              className="wl-btn app-focus arche-mono inline-flex h-[34px] cursor-pointer items-center gap-[6px] border border-dashed border-arche-line bg-white px-[12px] text-[11px] font-semibold uppercase tracking-[0.04em] text-black transition-colors hover:border-arche-accent hover:text-arche-accent"
            >
              <Glyph name={exportStatus === "downloaded" ? "check" : "download"} size={13} />
              {exportStatus === "downloaded" ? "Saved" : "Export"}
            </button>
            <button
              type="button"
              onClick={handleExportCopy}
              title="Copy vault JSON"
              aria-label="Copy vault JSON"
              className="wl-btn app-focus arche-mono inline-flex h-[34px] cursor-pointer items-center gap-[4px] border border-dashed border-arche-line bg-white px-[10px] text-[11px] uppercase text-app-muted transition-colors hover:border-arche-accent hover:text-arche-accent"
            >
              <Glyph name={exportStatus === "copied" ? "check" : "note"} size={13} />
              {exportStatus === "copied" ? "Copied" : "JSON"}
            </button>
            <button
              type="button"
              aria-expanded={importOpen}
              onClick={() => {
                setImportOpen((v) => !v);
                setImportFeedback(null);
              }}
              className={`wl-btn app-focus arche-mono inline-flex h-[34px] cursor-pointer items-center gap-[6px] border px-[12px] text-[11px] font-semibold uppercase tracking-[0.04em] transition-colors ${
                importOpen
                  ? "border-arche-accent bg-arche-accent text-white"
                  : "border-dashed border-arche-line bg-white text-arche-accent hover:border-arche-accent"
              }`}
            >
              <Glyph name="upload" size={13} />
              {importOpen ? "Close" : "Import"}
            </button>
          </div>
        }
        className="col-span-12"
      >
        <div className="flex flex-col gap-[16px]">
          {/* Compact Inline Import Drawer */}
          {importOpen && (
            <div className="flex flex-col gap-[10px] border border-dashed border-arche-accent bg-white p-[14px]">
              <div className="flex flex-wrap items-center justify-between gap-[8px]">
                <label
                  htmlFor={importTextareaId}
                  className="arche-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-arche-accent"
                >
                  Paste or load backup JSON
                </label>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    onChange={handleFileChange}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="wl-btn app-focus arche-mono inline-flex cursor-pointer items-center gap-[5px] border border-dashed border-arche-line bg-arche-bg px-[10px] py-[4px] text-[10px] font-semibold uppercase tracking-[0.05em] text-black hover:border-arche-accent hover:text-arche-accent"
                  >
                    <Glyph name="upload" size={12} />
                    .json file
                  </button>
                </div>
              </div>

              <textarea
                id={importTextareaId}
                rows={3}
                placeholder='{"version": 1, "notes": [...]}'
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                className="wl-field min-h-[78px] w-full bg-app-wash p-[10px] text-[12px] leading-[18px]"
              />

              <div className="flex flex-wrap items-center justify-between gap-[10px]">
                <ActionButton
                  tone="primary"
                  size="small"
                  label="Verify & Import"
                  hoverLabel="Merge vault"
                  onClick={() => handleImportSubmit()}
                />
                {importFeedback && (
                  <span
                    role={importFeedback.tone === "alert" ? "alert" : "status"}
                    className={`arche-mono text-[11px] font-medium ${
                      importFeedback.tone === "alert" ? "text-app-alert" : "text-arche-accent"
                    }`}
                  >
                    {importFeedback.message}
                  </span>
                )}
              </div>
            </div>
          )}

          {/* Last Spend Receipt Chip */}
          {lastReceipt && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-[10px] border border-arche-accent bg-arche-accent/6 px-[12px] py-[9px]"
            >
              <div className="flex flex-wrap items-center gap-[8px]">
                <Badge tone="accent">Spent</Badge>
                <span className="arche-mono text-[12px] text-black">
                  {lastReceipt.denomLabel} →{" "}
                  <span title={lastReceipt.target}>{shortAddress(lastReceipt.target, 8, 5)}</span>
                </span>
                <TxLink hash={lastReceipt.txHash} />
              </div>
              <button
                type="button"
                onClick={() => setLastReceipt(null)}
                className="arche-mono cursor-pointer text-[10px] uppercase tracking-[0.05em] text-app-muted hover:text-black"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Filter Pills + Total Value Chip */}
          <div className="flex flex-wrap items-center justify-between gap-[10px] border-b border-dashed border-arche-line pb-[12px]">
            <div className="flex flex-wrap items-center gap-[6px]" role="tablist" aria-label="Filter notes">
              {(
                [
                  { id: "unspent", label: "Unspent", count: unspentCount },
                  { id: "all", label: "All", count: storedNotes.length },
                  { id: "spent", label: "Spent", count: spentCount },
                ] as const
              ).map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setFilter(tab.id)}
                    className={`wl-btn app-focus arche-mono cursor-pointer border px-[12px] py-[6px] text-[11px] font-semibold uppercase tracking-[0.04em] transition-colors ${
                      active
                        ? "border-arche-accent bg-arche-accent text-white"
                        : "border-dashed border-arche-line bg-white text-black hover:border-arche-accent hover:text-arche-accent"
                    }`}
                  >
                    {tab.label}{" "}
                    <span className={`app-num ${active ? "text-white/80" : "text-app-faint"}`}>
                      ({tab.count})
                    </span>
                  </button>
                );
              })}
            </div>

            <Badge tone="accent">
              Unspent ${formatGroupedTusdt(unspentValueBase, 0)}
            </Badge>
          </div>

          {/* Note Cards List */}
          {filteredNotes.length === 0 ? (
            <EmptyState
              className="min-h-[120px]"
              title={
                storedNotes.length === 0
                  ? "Vault empty"
                  : filter === "unspent"
                    ? "No unspent notes"
                    : "No spent notes"
              }
            />
          ) : (
            <div className="flex flex-col gap-[12px]">
              {filteredNotes.map((note) => (
                <NoteVaultItem
                  key={note.id}
                  note={note}
                  leaves={leavesQuery.data?.[note.denom as DenomKey]}
                  ownCommitments={ownCommitments}
                  minNoteSet={minNoteSet}
                  meAddress={meAddress}
                  noctisAddress={noctisAddress}
                  hasNoctisAccount={Boolean(noctisAccount)}
                  deriving={deriving}
                  onDeriveIdentity={deriveIdentity}
                  onSpent={setLastReceipt}
                />
              ))}
            </div>
          )}
        </div>
      </Panel>
    </div>
  );
}
