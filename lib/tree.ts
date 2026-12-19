import type { TreeResponse } from "./types.ts";

/** A tree root with exactly the leaves it covers, in insertion order. */
export interface TreeSnapshot {
  root: string;
  leaves: string[];
}

/**
 * Reads the tree (root, size) first, then its leaves up to that size. A leaf that lands between the two reads
 * is left out, so the leaves always rebuild the root that was read, and the proof uses a root the contract knows.
 */
export async function snapshotTree(
  readTree: () => Promise<TreeResponse>,
  readPage: (startAfter: number | undefined, limit: number) => Promise<string[]>,
  pageLimit = 500,
): Promise<TreeSnapshot> {
  const { root, size } = await readTree();
  const leaves: string[] = [];
  while (leaves.length < size) {
    const page = await readPage(leaves.length === 0 ? undefined : leaves.length - 1, pageLimit);
    if (page.length === 0) throw new Error(`The chain gave ${leaves.length} of ${size} tree leaves. Try again.`);
    leaves.push(...page);
  }
  return { root, leaves: leaves.slice(0, size) };
}
