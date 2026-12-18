import { toHex } from "@cosmjs/encoding";
import { Group } from "@semaphore-protocol/group";
import { Identity } from "@semaphore-protocol/identity";
import { generateProof } from "@semaphore-protocol/proof";
import { textToUint256, type ContractProof } from "./noctis.ts";

/** The tree depth the contract's verifying key was made for. */
export const PROOF_DEPTH = 20;

/** Paths or URLs of the Semaphore depth-20 circuit files. */
export interface Artifacts {
  wasm: string;
  zkey: string;
}

/** The Semaphore identity for a derived key. A hex string gives the same identity in Node and the browser. */
export const identityFromKey = (key: Uint8Array): Identity => new Identity(toHex(key));

/** A fresh random identity for one shielded note. Keep `export()` to spend it later. */
export const newNoteIdentity = (): Identity => new Identity();

/**
 * Proves that `identity` is a leaf of the tree with `leaves`, bound to `messageText` and `scopeText`.
 * Fails before proving when the local tree root differs from `expectedRoot`, because the contract would reject it.
 */
export async function prove(
  identity: Identity,
  leaves: readonly (string | bigint)[],
  expectedRoot: string,
  messageText: string,
  scopeText: string,
  artifacts: Artifacts,
): Promise<ContractProof> {
  const group = new Group(leaves.map((l) => BigInt(l)));
  if (group.root.toString() !== expectedRoot) throw new Error("The local tree does not match the chain. Reload and try again.");
  if (group.indexOf(identity.commitment) < 0) throw new Error("This identity is not in the tree.");
  const p = await generateProof(identity, group, textToUint256(messageText), textToUint256(scopeText), PROOF_DEPTH, artifacts);
  return {
    merkle_tree_depth: p.merkleTreeDepth,
    merkle_tree_root: p.merkleTreeRoot.toString(),
    nullifier: p.nullifier.toString(),
    message: p.message.toString(),
    scope: p.scope.toString(),
    points: p.points.map((x) => x.toString()),
  };
}
