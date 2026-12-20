"use client";

import { useId, useMemo, useState, type FormEvent } from "react";
import {
  ActionButton,
  Badge,
  EmptyState,
  Glyph,
  Loading,
  Panel,
  TxStep,
  useNow,
  type TxStepState,
} from "@/components/app/ui";
import { Square } from "@/components/arche/primitives/Square";
import { DEPLOYMENT } from "@/lib/deployment";
import type { AccountStatusView } from "@/lib/hooks/useAccountStatus";
import {
  confirmPendingNotes,
  useBalanceToShield,
  useMecBalance,
  useProtocolConfig,
  useShieldDeposit,
  useShieldToBalance,
  useShieldWithdraw,
  useStoredNotes,
  useTusdtBalance,
  type ShieldSpendStep,
  type ShieldWithdrawStep,
} from "@/lib/hooks/useNoctis";
import { TUSDT, formatTusdt, parseTusdt, type AccountResponse } from "@/lib/noctis";
import { loadNotes, type StoredNote } from "@/lib/notes-store";
import {
  MAX_NOTES_PER_TRANSFER,
  MAX_NOTES_PER_TX,
  TO_PRIVATE_LABEL,
  TO_WALLET_LABEL,
  batchLeftovers,
  hasRecentPending,
  inBatches,
  noteCount,
  noteWaitText,
  splitIntoNotes,
  summarizeNotes,
} from "@/lib/private-transfer";
import { spendBlocks, type SpendBlock } from "@/lib/shield-guard";
import { useNoteLeaves, type DenomKey } from "./useNoteLeaves";

type Direction = "to-private" | "to-wallet";

const DIRECTIONS: readonly { id: Direction; from: string; to: string; action: string }[] = [
  { id: "to-private", from: "ME ID wallet", to: "private account", action: "Send to private account" },
  { id: "to-wallet", from: "Private account", to: "ME ID wallet", action: "Send to ME ID wallet" },
];

/** One send: the amount cut into transactions, each with its state and the time it last went out. */
interface TransferRun {
  direction: Direction;
  amount: bigint;
  batches: bigint[][];
  states: TxStepState[];
  startedAt: (number | null)[];
}

const IDLE: TxStepState = { status: "idle" };
const STILL_OPEN = "Your last transfer in this direction has not settled yet. Wait a minute, then try again.";

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

/** Moves tUSDT between the ME ID wallet and the private account. Needs an open, unlocked private account. */
export function PrivateTransfer({ view }: { view: AccountStatusView }) {
  if (view.status === "checking") {
    return (
      <Panel eyebrow="Private transfer" title="Move tUSDT privately">
        <Loading label="Checking your account…" />
      </Panel>
    );
  }
  if (view.status !== "ready" || !view.meAddress || !view.noctisAddress || !view.account) {
    return (
      <Panel eyebrow="Private transfer" title="Move tUSDT privately">
        <EmptyState title={view.status === "locked" ? "Unlock your account first" : "Set up your private account first"}>
          A private transfer moves tUSDT between your ME ID wallet and your private account. Finish the step at the top
          of this page to use it.
        </EmptyState>
      </Panel>
    );
  }
  return <TransferPanel meAddress={view.meAddress} account={view.account} />;
}

function TransferPanel({ meAddress, account }: { meAddress: string; account: AccountResponse }) {
  return (
    <Panel
      eyebrow="Private transfer"
      title="Move tUSDT privately"
      description="Moves tUSDT between your ME ID wallet and your private account in fixed amounts of 1, 10 and 100 tUSDT, so no single transaction links the two."
    >
      <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-2">
        <TransferForm meAddress={meAddress} account={account} />
        <Arriving meAddress={meAddress} />
      </div>
      <p className="arche-mono mt-[16px] inline-flex items-start gap-[8px] border-t border-dashed border-arche-line pt-[12px] text-[12px] leading-[18px] text-app-expired-ink">
        <Glyph name="alert" size={14} className="mt-[2px]" />
        <span>
          Transfers on the way are saved only in this browser. Export a backup under Advanced before you clear this
          browser or change devices.
        </span>
      </p>
    </Panel>
  );
}

function TransferForm({ meAddress, account }: { meAddress: string; account: AccountResponse }) {
  const amountId = useId();
  const hintId = useId();
  const [direction, setDirection] = useState<Direction>("to-private");
  const [amountText, setAmountText] = useState("");
  const [run, setRun] = useState<TransferRun | null>(null);
  const [running, setRunning] = useState(false);

  const meTusdt = useTusdtBalance(meAddress);
  const meMec = useMecBalance(meAddress);
  const deposit = useShieldDeposit();
  const toNotes = useBalanceToShield();

  const toPrivate = direction === "to-private";
  const meBalance = BigInt(meTusdt.data ?? "0");
  const available = toPrivate ? meBalance : BigInt(account.account.balance);
  const availableLoading = toPrivate && meTusdt.isLoading;
  const noGas = toPrivate && meMec.data !== undefined && BigInt(meMec.data) === 0n;
  const blockedOut = !toPrivate && account.account.blocked;

  const parsed = parseTusdt(amountText);
  const count = parsed === null ? null : noteCount(parsed);
  const tooMany = count !== null && count > MAX_NOTES_PER_TRANSFER;
  const notes = parsed === null || tooMany ? null : splitIntoNotes(parsed);
  const batches = notes ? inBatches(notes, MAX_NOTES_PER_TX) : [];
  const resumable =
    run && run.direction === direction && run.amount === parsed && run.states.some((s) => s.status === "failed")
      ? run
      : null;
  const stillToSend = resumable
    ? resumable.batches.flatMap((b, i) => (resumable.states[i].status === "done" ? [] : b)).reduce((s, d) => s + d, 0n)
    : (parsed ?? 0n);
  const source = toPrivate ? "ME ID wallet" : "private account";
  const problem =
    amountText.trim() === ""
      ? null
      : tooMany
        ? `That amount needs ${count} notes. Send at most ${MAX_NOTES_PER_TRANSFER} notes at a time.`
        : notes === null
        ? "Enter a whole number of tUSDT, like 25."
        : stillToSend > available && !availableLoading
          ? `That is more than your ${source} holds (${formatTusdt(available)} tUSDT).`
          : null;
  const gate = blockedOut
    ? "Your account is blocked. Pay the overdue plan before you move tUSDT out of it."
    : noGas
      ? "Your ME ID wallet has no MEC, so it cannot pay the gas. Get MEC on ME testnet first."
      : null;
  const shownRun = run && run.direction === direction ? run : null;
  const canSend = Boolean(notes) && !problem && !gate && !running && !availableLoading;
  const choice = DIRECTIONS.find((d) => d.id === direction) ?? DIRECTIONS[0];

  async function send(event: FormEvent) {
    event.preventDefault();
    if (!canSend || !notes || parsed === null) return;
    const current: TransferRun = resumable ?? {
      direction,
      amount: parsed,
      batches,
      states: batches.map(() => IDLE),
      startedAt: batches.map(() => null),
    };
    const label = toPrivate ? TO_PRIVATE_LABEL : TO_WALLET_LABEL;
    const states = [...current.states];
    const startedAt = [...current.startedAt];
    const publish = () => setRun({ ...current, states: [...states], startedAt: [...startedAt] });

    setRunning(true);
    try {
      await confirmPendingNotes().catch(() => undefined);
      if (hasRecentPending(loadNotes(), label, Date.now())) {
        const open = states.findIndex((s) => s.status !== "done");
        states[open === -1 ? 0 : open] = { status: "failed", message: STILL_OPEN };
        publish();
        return;
      }
      for (let i = 0; i < current.batches.length; i++) {
        if (states[i].status === "done") continue;
        const since = startedAt[i];
        if (since !== null) {
          const left = batchLeftovers(loadNotes(), label, since);
          if (left.state === "pending") {
            states[i] = { status: "failed", message: STILL_OPEN };
            publish();
            return;
          }
          if (left.state === "landed") {
            states[i] = { status: "done", hash: left.txHash };
            publish();
            continue;
          }
        }
        startedAt[i] = Date.now();
        states[i] = { status: toPrivate ? "signing" : "mining" };
        publish();
        try {
          const input = { denoms: current.batches[i], label };
          const res = toPrivate ? await deposit.mutateAsync(input) : await toNotes.mutateAsync(input);
          states[i] = { status: "done", hash: res.txHash };
          publish();
        } catch (err) {
          states[i] = { status: "failed", message: err instanceof Error ? err.message : "The transaction failed." };
          publish();
          return;
        }
      }
      setAmountText("");
    } finally {
      setRunning(false);
    }
  }

  return (
    <form onSubmit={(e) => void send(e)} className="flex flex-col gap-[14px]">
      <div className="grid grid-cols-2 gap-[8px]" role="radiogroup" aria-label="Direction">
        {DIRECTIONS.map((d) => {
          const active = d.id === direction;
          return (
            <button
              key={d.id}
              type="button"
              role="radio"
              aria-checked={active}
              disabled={running}
              onClick={() => setDirection(d.id)}
              className={`app-focus arche-mono relative flex cursor-pointer flex-col gap-[4px] p-[12px] text-left text-[12px] leading-[16px] transition-colors disabled:cursor-not-allowed ${
                active ? "bg-arche-accent text-white" : "bg-white text-black hover:bg-arche-accent/[0.04]"
              }`}
            >
              <Square tone={active ? "white" : "accent"} />
              <span className="relative font-semibold">{d.from}</span>
              <span className={`relative inline-flex items-center gap-[6px] ${active ? "text-white/85" : "text-app-muted"}`}>
                <Glyph name="arrow" size={12} />
                {d.to}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-[6px]">
        <div className="flex flex-wrap items-center justify-between gap-[8px]">
          <label htmlFor={amountId} className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-muted">
            Amount in tUSDT
          </label>
          <button
            type="button"
            disabled={running || available < TUSDT}
            onClick={() => setAmountText((available / TUSDT).toString())}
            className="app-focus arche-mono cursor-pointer text-[11px] text-arche-accent underline decoration-dashed underline-offset-4 disabled:cursor-not-allowed disabled:text-app-muted disabled:no-underline"
          >
            {availableLoading ? "Reading balance…" : `Use all ${(available / TUSDT).toString()} from your ${source}`}
          </button>
        </div>
        <input
          id={amountId}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          placeholder="25"
          value={amountText}
          disabled={running}
          aria-invalid={Boolean(problem)}
          aria-describedby={hintId}
          onChange={(e) => setAmountText(e.target.value)}
          className="wl-field h-[44px] bg-white px-[12px] text-[15px] leading-[20px]"
        />
        <p id={hintId} className={`arche-mono text-[12px] leading-[18px] ${problem ? "text-app-alert" : "text-app-muted"}`}>
          {problem ??
            (notes
              ? `Sent as ${summarizeNotes(notes)} in ${plural(batches.length, "transaction")}. ${
                  toPrivate
                    ? "Keplr asks you to approve each one, and your ME ID wallet pays a little MEC gas."
                    : "Noctis pays the gas, and Keplr does not ask."
                }`
              : "Whole tUSDT only. The amount moves in pieces of 100, 10 and 1 tUSDT.")}
        </p>
      </div>

      {gate && (
        <p role="alert" className="arche-mono inline-flex items-start gap-[8px] border border-app-alert/50 bg-app-alert/5 px-[12px] py-[8px] text-[12px] leading-[18px] text-app-alert">
          <Glyph name="alert" size={14} className="mt-[2px]" />
          {gate}
        </p>
      )}

      <ActionButton
        type="submit"
        size="large"
        tone="accent"
        label={running ? "Sending…" : resumable ? "Try again" : choice.action}
        hoverLabel={running ? (toPrivate ? "Check Keplr" : "Working") : toPrivate ? "Approve in Keplr" : "No Keplr prompt"}
        disabled={!canSend}
        className="self-start"
      />

      {shownRun && (
        <ol>
          {shownRun.batches.map((batch, i) => (
            <TxStep
              key={i}
              index={i + 1}
              label={`Transaction ${i + 1} of ${shownRun.batches.length}: ${summarizeNotes(batch)}`}
              state={shownRun.states[i]}
            />
          ))}
        </ol>
      )}
      {shownRun && shownRun.states.every((s) => s.status === "done") && (
        <p role="status" className="arche-mono inline-flex items-start gap-[8px] text-[12px] leading-[18px] text-black">
          <Glyph name="check" size={14} className="mt-[2px] text-arche-accent" />
          {toPrivate
            ? "Sent. The amount now waits in the list on the right, then you add it to your balance."
            : "Sent. The amount now waits in the list on the right, then you send it to your ME ID wallet."}
        </p>
      )}
    </form>
  );
}

interface ArrivingRow {
  note: StoredNote;
  blocks: SpendBlock[] | null;
}

interface SpendRun {
  label: string;
  done: number;
  total: number;
  state: TxStepState;
}

const GROUPS = [
  { label: TO_PRIVATE_LABEL, title: "Arriving in your private account", action: "Add to my balance" },
  { label: TO_WALLET_LABEL, title: "Arriving in your ME ID wallet", action: "Send to my ME ID wallet" },
] as const;

/** Amounts on their way, with the reason each one waits, and one button per direction that finishes the ready ones. */
function Arriving({ meAddress }: { meAddress: string }) {
  const notes = useStoredNotes();
  const config = useProtocolConfig();
  const minNoteSet = config.data?.min_note_set ?? DEPLOYMENT.params.minNoteSet;
  const now = useNow();
  const toBalance = useShieldToBalance();
  const withdraw = useShieldWithdraw();
  const [spend, setSpend] = useState<SpendRun | null>(null);

  const own = useMemo(() => new Set(notes.map((n) => n.commitment)), [notes]);
  const arriving = notes.filter((n) => !n.spent && (n.label === TO_PRIVATE_LABEL || n.label === TO_WALLET_LABEL));
  const { leaves } = useNoteLeaves(arriving.length > 0);
  const rows: ArrivingRow[] = arriving.map((note) => {
    const pool = leaves.data?.[note.denom as DenomKey];
    const blocks =
      pool && now !== null
        ? spendBlocks({ commitment: note.commitment, createdAt: note.createdAt, now, leaves: pool, ownCommitments: own, minNoteSet })
        : null;
    return { note, blocks };
  });
  const spending = spend !== null && spend.state.status !== "done" && spend.state.status !== "failed";
  const busy = spending || toBalance.isPending || withdraw.isPending;

  async function finish(label: string, ready: StoredNote[]) {
    const total = ready.length;
    const onStep = (step: ShieldSpendStep | ShieldWithdrawStep) => {
      if (step === "submit" || step === "relay") setSpend((s) => s && { ...s, state: { status: "mining" } });
    };
    for (const [i, note] of ready.entries()) {
      setSpend({ label, done: i, total, state: { status: "proving" } });
      try {
        if (label === TO_PRIVATE_LABEL) await toBalance.mutateAsync({ note, onStep });
        else await withdraw.mutateAsync({ note, recipient: meAddress, onStep });
      } catch (err) {
        setSpend({ label, done: i, total, state: { status: "failed", message: err instanceof Error ? err.message : "It failed." } });
        return;
      }
    }
    setSpend({ label, done: total, total, state: { status: "done" } });
  }

  if (rows.length === 0 && !spend) {
    return (
      <EmptyState title="Nothing on the way" className="min-h-[200px]">
        After you send, each amount waits here for a short privacy delay before it arrives.
      </EmptyState>
    );
  }

  return (
    <div className="flex flex-col gap-[16px]">
      <p className="arche-mono text-[12px] leading-[18px] text-app-muted">
        Each amount waits a short privacy delay, and until the privacy pool holds at least {minNoteSet} transfers of its
        size, one of them from another person. This makes your two accounts hard to link. Send round amounts and wait longer for more privacy.
      </p>
      {GROUPS.map((group) => {
        const groupRows = rows.filter((r) => r.note.label === group.label);
        const ready = groupRows.filter((r) => r.blocks !== null && r.blocks.length === 0).map((r) => r.note);
        const mine = spend?.label === group.label ? spend : null;
        if (groupRows.length === 0 && !mine) return null;
        const total = groupRows.reduce((sum, r) => sum + BigInt(r.note.denom), 0n);
        return (
          <div key={group.label} className="relative flex flex-col gap-[10px] bg-white p-[14px]">
            <Square className="pointer-events-none" />
            <div className="relative flex flex-wrap items-center justify-between gap-[8px]">
              <span className="arche-mono text-[12px] font-semibold uppercase tracking-[0.05em] text-black">{group.title}</span>
              <Badge tone="neutral">{formatTusdt(total, 0)} tUSDT</Badge>
            </div>
            {groupRows.length > 0 && (
              <ul className="relative flex flex-col">
                {groupRows.map(({ note, blocks }) => {
                  const isReady = blocks !== null && blocks.length === 0;
                  return (
                    <li
                      key={note.id}
                      className="flex flex-wrap items-baseline justify-between gap-x-[12px] gap-y-[4px] border-t border-dashed border-arche-line py-[8px]"
                    >
                      <span className="arche-mono app-num text-[14px] font-semibold text-black">
                        {formatTusdt(note.denom, 0)} tUSDT
                      </span>
                      <span
                        className={`arche-mono inline-flex min-w-0 flex-1 items-start justify-end gap-[6px] text-right text-[12px] leading-[18px] ${
                          isReady ? "text-arche-accent" : "text-app-muted"
                        }`}
                      >
                        <Glyph name={isReady ? "check" : "clock"} size={13} className="mt-[2px]" />
                        {blocks === null ? "Checking the privacy pool…" : noteWaitText(blocks, note.denom)}
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
            {groupRows.length > 0 && (
              <ActionButton
                tone="primary"
                size="small"
                label={busy && mine ? "Working…" : ready.length > 0 ? `${group.action} (${formatTusdt(ready.reduce((s, n) => s + BigInt(n.denom), 0n), 0)} tUSDT)` : group.action}
                hoverLabel={ready.length > 0 ? "Noctis pays the gas" : "Not ready yet"}
                disabled={busy || ready.length === 0}
                onClick={() => void finish(group.label, ready)}
                className="relative self-start"
              />
            )}
            {mine && (
              <ol className="relative">
                <TxStep
                  index={1}
                  label={`${group.action}: ${mine.done} of ${mine.total} done`}
                  state={mine.state}
                  detail="Your browser builds a privacy proof for each amount, about 10 to 20 seconds each."
                />
              </ol>
            )}
          </div>
        );
      })}
    </div>
  );
}
