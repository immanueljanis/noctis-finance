import assert from "node:assert/strict";
import { test } from "node:test";
import { TUSDT } from "./noctis.ts";
import {
  MAX_NOTES_PER_TX,
  PENDING_BLOCK_MS,
  TO_PRIVATE_LABEL,
  TO_WALLET_LABEL,
  batchLeftovers,
  hasRecentPending,
  inBatches,
  noteCount,
  noteWaitText,
  splitIntoNotes,
  summarizeNotes,
} from "./private-transfer.ts";

const T = 1_000_000n;

test("an amount splits into the fewest notes, largest first", () => {
  assert.deepEqual(splitIntoNotes(137n * T), [100n * T, 10n * T, 10n * T, 10n * T, T, T, T, T, T, T, T]);
  assert.deepEqual(splitIntoNotes(100n * T), [100n * T]);
  assert.deepEqual(splitIntoNotes(T), [T]);
  assert.deepEqual(splitIntoNotes(210n * T), [100n * T, 100n * T, 10n * T]);
});

test("zero, a negative amount and a fraction of a tUSDT cannot be split", () => {
  assert.equal(splitIntoNotes(0n), null);
  assert.equal(splitIntoNotes(-10n * T), null);
  assert.equal(splitIntoNotes(T + 500_000n), null);
});

test("notes go out in transactions of at most the per-transaction limit", () => {
  assert.equal(MAX_NOTES_PER_TX, 5);
  assert.deepEqual(inBatches([1, 2, 3, 4, 5, 6, 7], 5), [[1, 2, 3, 4, 5], [6, 7]]);
  assert.deepEqual(inBatches([1, 2], 5), [[1, 2]]);
  assert.deepEqual(inBatches([], 5), []);
});

test("a note list reads as counts per size", () => {
  assert.equal(summarizeNotes([100n * T, 10n * T, 10n * T, T]), "1 × 100 + 2 × 10 + 1 × 1 tUSDT");
  assert.equal(summarizeNotes([]), "");
});

test("a note with nothing to wait for is ready", () => {
  assert.equal(noteWaitText([], 10n * T), "Ready.");
});

test("a deposit the chain has not confirmed waits for it first", () => {
  assert.equal(
    noteWaitText([{ reason: "not-in-tree" }, { reason: "delay", waitMs: 30_000 }], 10n * T),
    "Waiting for the transaction to confirm.",
  );
});

test("a pool with only the person's own notes waits for another person, before the delay", () => {
  assert.equal(
    noteWaitText(
      [
        { reason: "delay", waitMs: 30_000 },
        { reason: "small-set", size: 1, min: 2 },
        { reason: "own-notes-only", size: 1 },
      ],
      10n * T,
    ),
    "Waiting for another person to move 10 tUSDT privately, so this transfer is harder to trace to you.",
  );
});

test("a small pool names how many transfers of that size it still needs", () => {
  assert.equal(
    noteWaitText([{ reason: "small-set", size: 2, min: 3 }], 100n * T),
    "Waiting until the privacy pool holds 3 transfers of 100 tUSDT (2 now), so this transfer is harder to trace to you.",
  );
});

test("no wait sentence uses the words the main page keeps out", () => {
  const all = [
    noteWaitText([{ reason: "not-in-tree" }], T),
    noteWaitText([{ reason: "own-notes-only", size: 1 }], T),
    noteWaitText([{ reason: "small-set", size: 1, min: 2 }], T),
    noteWaitText([{ reason: "delay", waitMs: 1_000 }], T),
  ].join(" ");
  assert.doesNotMatch(all, /note|tree|commitment|nullifier|root|leaves/i);
});

test("the privacy delay shows the time left", () => {
  assert.equal(noteWaitText([{ reason: "delay", waitMs: 42_300 }], T), "Privacy delay: ready in 0:43.");
});

test("a failed transaction left nothing in the vault, so it is safe to send again", () => {
  const notes = [{ label: TO_PRIVATE_LABEL, createdAt: 900, status: "confirmed" as const, depositTx: "OLD" }];
  assert.deepEqual(batchLeftovers(notes, TO_PRIVATE_LABEL, 1_000), { state: "none" });
});

test("a failed transaction whose notes still wait for the chain must not be sent again", () => {
  const notes = [{ label: TO_PRIVATE_LABEL, createdAt: 1_200, status: "pending" as const, depositTx: "NEW" }];
  assert.deepEqual(batchLeftovers(notes, TO_PRIVATE_LABEL, 1_000), { state: "pending" });
});

test("a failed transaction whose notes landed counts as done", () => {
  const notes = [
    { label: TO_PRIVATE_LABEL, createdAt: 1_200, status: "confirmed" as const, depositTx: "NEW" },
    { label: "other", createdAt: 1_300, status: "pending" as const, depositTx: "X" },
  ];
  assert.deepEqual(batchLeftovers(notes, TO_PRIVATE_LABEL, 1_000), { state: "landed", txHash: "NEW" });
});

test("noteCount counts notes without building them, so a huge amount stays cheap", () => {
  assert.equal(noteCount(137n * TUSDT), 11n);
  assert.equal(noteCount(5_000n * TUSDT), 50n);
  assert.equal(noteCount(99_999_999_999n * TUSDT), 1_000_000_017n);
});

test("a recent pending note of the same direction blocks a new send; an old or other one does not", () => {
  const now = 1_000_000_000;
  const note = (label: string, status: "pending" | "confirmed", age: number) => ({ label, status, createdAt: now - age });
  assert.equal(hasRecentPending([note(TO_PRIVATE_LABEL, "pending", 60_000)], TO_PRIVATE_LABEL, now), true);
  assert.equal(hasRecentPending([note(TO_PRIVATE_LABEL, "confirmed", 60_000)], TO_PRIVATE_LABEL, now), false);
  assert.equal(hasRecentPending([note(TO_WALLET_LABEL, "pending", 60_000)], TO_PRIVATE_LABEL, now), false);
  assert.equal(hasRecentPending([note(TO_PRIVATE_LABEL, "pending", PENDING_BLOCK_MS + 1)], TO_PRIVATE_LABEL, now), false);
});
