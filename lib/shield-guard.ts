/** Spec §1 P1: a note waits this long after its deposit before it can be spent. */
export const SPEND_DELAY_MS = 60_000;

export type SpendBlock =
  | { reason: "delay"; waitMs: number }
  | { reason: "not-in-tree" }
  | { reason: "small-set"; size: number; min: number }
  | { reason: "own-notes-only"; size: number };

export interface SpendInput {
  commitment: string;
  /** When the note was made, in ms. */
  createdAt: number;
  now: number;
  /** Every leaf of the note's denomination tree. */
  leaves: readonly string[];
  /** Commitments of every note in the user's vault, spent or not. */
  ownCommitments: ReadonlySet<string>;
  minNoteSet: number;
}

/**
 * Why a note cannot be spent yet; empty when it can. The tree must reach the contract
 * `min_note_set` and hold at least one leaf that is not the user's own, so the user's
 * own notes alone never form the anonymity set.
 */
export function spendBlocks({ commitment, createdAt, now, leaves, ownCommitments, minNoteSet }: SpendInput): SpendBlock[] {
  const blocks: SpendBlock[] = [];
  const waitMs = createdAt + SPEND_DELAY_MS - now;
  if (waitMs > 0) blocks.push({ reason: "delay", waitMs });
  if (!leaves.includes(commitment)) blocks.push({ reason: "not-in-tree" });
  if (leaves.length < minNoteSet) blocks.push({ reason: "small-set", size: leaves.length, min: minNoteSet });
  if (leaves.every((leaf) => ownCommitments.has(leaf))) blocks.push({ reason: "own-notes-only", size: leaves.length });
  return blocks;
}

/** One line for the user: the reason and, for the delay, the time left. */
export function spendBlockText(block: SpendBlock): string {
  switch (block.reason) {
    case "delay": {
      const s = Math.ceil(block.waitMs / 1000);
      return `Privacy delay: wait ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} before you spend this note.`;
    }
    case "not-in-tree":
      return "The deposit is not in the note tree yet. Wait for it to confirm.";
    case "small-set":
      return `The note tree holds ${block.size} of ${block.min} notes the contract needs.`;
    case "own-notes-only":
      return `The tree holds only your own notes (${block.size}). Wait for another deposit, so a spend cannot point to you.`;
  }
}
