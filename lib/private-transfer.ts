import { NOTE_DENOMS, TUSDT } from "./noctis.ts";
import type { StoredNote } from "./notes-store.ts";
import type { SpendBlock } from "./shield-guard.ts";

/** The most notes one private transfer transaction carries, the same cap the note form always used. */
export const MAX_NOTES_PER_TX = 5;

/** Vault label of notes on their way from the ME ID wallet to the private account balance. */
export const TO_PRIVATE_LABEL = "To private account";

/** Vault label of notes on their way from the private account balance to the ME ID wallet. */
export const TO_WALLET_LABEL = "To ME ID wallet";

const LARGEST_FIRST = [...NOTE_DENOMS].sort((a, b) => (a > b ? -1 : 1));

/** The most notes one transfer may split into: 10 transactions of 5 notes. */
export const MAX_NOTES_PER_TRANSFER = 50n;

/** How long a pending note of a direction blocks a new send of that direction, since its tx may still land. */
export const PENDING_BLOCK_MS = 10 * 60_000;

/** The number of notes `splitIntoNotes` would make, by division, so a huge typed amount never builds a huge array. */
export function noteCount(amount: bigint): bigint {
  let left = amount;
  let count = 0n;
  for (const denom of LARGEST_FIRST) {
    count += left / denom;
    left %= denom;
  }
  return count;
}

/**
 * True when a note of this direction was saved for a tx that has not settled yet and is younger than
 * `PENDING_BLOCK_MS`: sending again now could move the same amount twice.
 */
export function hasRecentPending(
  notes: readonly Pick<StoredNote, "label" | "status" | "createdAt">[],
  label: string,
  now: number,
): boolean {
  return notes.some((n) => n.label === label && n.status === "pending" && now - n.createdAt <= PENDING_BLOCK_MS);
}

/** Splits a whole tUSDT amount into the fewest 100, 10 and 1 tUSDT notes, largest first; null for zero or a fraction. */
export function splitIntoNotes(amount: bigint): bigint[] | null {
  if (amount <= 0n || amount % TUSDT !== 0n) return null;
  const notes: bigint[] = [];
  let left = amount;
  for (const denom of LARGEST_FIRST) {
    while (left >= denom) {
      notes.push(denom);
      left -= denom;
    }
  }
  return notes;
}

/** Cuts `items` into runs of at most `size`, in order. */
export function inBatches<T>(items: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/** "1 × 100 + 2 × 10 tUSDT": the count of each note size, largest first. */
export function summarizeNotes(notes: readonly bigint[]): string {
  const parts = LARGEST_FIRST.map((denom) => [notes.filter((n) => n === denom).length, denom] as const)
    .filter(([count]) => count > 0)
    .map(([count, denom]) => `${count} × ${denom / TUSDT}`);
  return parts.length === 0 ? "" : `${parts.join(" + ")} tUSDT`;
}

/**
 * One plain sentence on why a note cannot be used yet. The chain confirmation comes first, then the pool size,
 * because that wait can be long, then the short privacy delay.
 */
export function noteWaitText(blocks: readonly SpendBlock[], denom: bigint | string): string {
  const size = `${BigInt(denom) / TUSDT} tUSDT`;
  const find = <R extends SpendBlock["reason"]>(reason: R) =>
    blocks.find((b): b is Extract<SpendBlock, { reason: R }> => b.reason === reason);
  if (find("not-in-tree")) return "Waiting for the transaction to confirm.";
  if (find("own-notes-only")) {
    return `Waiting for another person to move ${size} privately, so this transfer is harder to trace to you.`;
  }
  const small = find("small-set");
  if (small) {
    return `Waiting until the privacy pool holds ${small.min} transfers of ${size} (${small.size} now), so this transfer is harder to trace to you.`;
  }
  const delay = find("delay");
  if (delay) {
    const s = Math.ceil(delay.waitMs / 1000);
    return `Privacy delay: ready in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}.`;
  }
  return "Ready.";
}

export type BatchLeftovers = { state: "none" } | { state: "pending" } | { state: "landed"; txHash: string };

/**
 * What a failed transfer transaction left in the vault. Its notes are saved before broadcast, so notes with `label`
 * made at or after `since` belong to it: none means the chain took nothing and a resend is safe; pending means the
 * outcome is still open and a resend could pay twice; landed means the chain took it.
 */
export function batchLeftovers(
  notes: readonly Pick<StoredNote, "label" | "createdAt" | "status" | "depositTx">[],
  label: string,
  since: number,
): BatchLeftovers {
  const mine = notes.filter((n) => n.label === label && n.createdAt >= since);
  if (mine.length === 0) return { state: "none" };
  if (mine.some((n) => n.status === "pending")) return { state: "pending" };
  return { state: "landed", txHash: mine[0].depositTx ?? "" };
}
