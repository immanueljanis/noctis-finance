import { Identity } from "@semaphore-protocol/identity";
import { Group } from "@semaphore-protocol/group";
import { generateProof, verifyProof } from "@semaphore-protocol/proof";
import { keccak256 } from "ethers/crypto";
import { toBeHex } from "ethers/utils";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/**
 * Writes the Semaphore fixtures for the noctis contract tests.
 * Usage: node make-zk-fixtures.mjs <output.json> <artifacts dir with semaphore-20.wasm and .zkey>.
 * Message and scope use the same encoding as the contract: uint256(sha256(utf8(text))).
 */
const [out, artifacts] = process.argv.slice(2);
if (!out || !artifacts) throw new Error("usage: node make-zk-fixtures.mjs <output.json> <artifacts dir>");
const wasm = join(artifacts, "semaphore-20.wasm");
const zkey = join(artifacts, "semaphore-20.zkey");
if (!existsSync(wasm) || !existsSync(zkey)) throw new Error("missing semaphore-20 artifacts");

/** uint256 of sha256(utf8(text)), the contract's `text_to_uint256`. */
const textToUint = (text) => BigInt("0x" + createHash("sha256").update(text, "utf8").digest("hex"));
/** Semaphore hash of a message or scope: keccak256 of the 32-byte value, shifted right by 8 bits. */
const semaphoreHash = (v) => BigInt(keccak256(toBeHex(v, 32))) >> 8n;

const accountScope = textToUint("noctis-account-v1");
const noteScope10 = textToUint("noctis-note-10");
const members = ["noctis-test-1", "noctis-test-2", "noctis-test-3"].map((k) => new Identity(k));
const group = new Group(members.map((m) => m.commitment));

/** One proof plus the values the contract recomputes, as decimal strings. */
async function proofFor(identity, grp, messageText, scope) {
  const message = textToUint(messageText);
  const p = await generateProof(identity, grp, message, scope, 20, { wasm, zkey });
  if (!(await verifyProof(p))) throw new Error(`JS verify failed for ${messageText}`);
  if (p.message !== message.toString() || p.scope !== scope.toString()) throw new Error("message or scope encoding differs");
  return {
    merkle_tree_depth: p.merkleTreeDepth,
    merkle_tree_root: p.merkleTreeRoot,
    nullifier: p.nullifier,
    message: p.message,
    scope: p.scope,
    points: p.points,
    message_hash: semaphoreHash(message).toString(),
    scope_hash: semaphoreHash(scope).toString(),
  };
}

const note = new Identity("noctis-test-note-1");
const notes10 = new Group([note.commitment]);

const fixtures = {
  account_scope: accountScope.toString(),
  note_scope_10: noteScope10.toString(),
  member_commitments: members.map((m) => m.commitment.toString()),
  member_root: group.root.toString(),
  open_anon1_by_member0: await proofFor(members[0], group, "anon1", accountScope),
  open_anon2_by_member1: await proofFor(members[1], group, "anon2", accountScope),
  open_anon3_by_member0: await proofFor(members[0], group, "anon3", accountScope),
  note_commitment_10: note.commitment.toString(),
  note_root_10: notes10.root.toString(),
  spend_note_to_anon1: await proofFor(note, notes10, "anon1", noteScope10),
  spend_note_to_withdraw: await proofFor(note, notes10, "melder", noteScope10),
};

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(fixtures, null, 2));
console.log(`wrote ${out}`);
process.exit(0);
