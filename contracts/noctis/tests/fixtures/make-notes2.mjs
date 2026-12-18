import { Identity } from "@semaphore-protocol/identity";
import { Group } from "@semaphore-protocol/group";
import { generateProof, verifyProof } from "@semaphore-protocol/proof";
import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Writes notes2.json: two notes in the 10 tUSDT tree and proofs against that 2-leaf root.
 * Run from anywhere: node contracts/noctis/tests/fixtures/make-notes2.mjs.
 * Note A is the note of semaphore.json, so its nullifier matches spend_note_to_anon1.
 */
const here = dirname(fileURLToPath(import.meta.url));
const zk = join(here, "../../../../public/zk");
const artifacts = { wasm: join(zk, "semaphore-20.wasm"), zkey: join(zk, "semaphore-20.zkey") };

/** uint256 of sha256(utf8(text)), the contract's `text_to_uint256`. */
const textToUint = (text) => BigInt("0x" + createHash("sha256").update(text, "utf8").digest("hex"));

const scope = textToUint("noctis-note-10");
const a = new Identity("noctis-test-note-1");
const b = new Identity("noctis-test-note-2");
const group = new Group([a.commitment, b.commitment]);

/** One proof in the contract's snake_case shape. */
async function proofFor(identity, messageText) {
  const message = textToUint(messageText);
  const p = await generateProof(identity, group, message, scope, 20, artifacts);
  if (!(await verifyProof(p))) throw new Error(`JS verify failed for ${messageText}`);
  return {
    merkle_tree_depth: p.merkleTreeDepth,
    merkle_tree_root: p.merkleTreeRoot,
    nullifier: p.nullifier,
    message: p.message,
    scope: p.scope,
    points: p.points,
  };
}

const out = join(here, "notes2.json");
writeFileSync(
  out,
  JSON.stringify(
    {
      note_commitments_10: [a.commitment.toString(), b.commitment.toString()],
      note_root_10: group.root.toString(),
      spend_a_to_anon1: await proofFor(a, "anon1"),
      spend_b_to_melder: await proofFor(b, "melder"),
    },
    null,
    2,
  ),
);
console.log(`wrote ${out}`);
process.exit(0);
