import assert from "node:assert/strict";
import { test } from "node:test";
import { TxNotApplied } from "./errors.ts";
import {
  broadcastWithPendingNotes,
  confirmNotes,
  createNoteSecret,
  dropNotesOfTx,
  loadNotes,
  type NotesStorage,
  type StoredNote,
} from "./notes-store.ts";

function memoryStorage(): NotesStorage {
  const items = new Map<string, string>();
  return {
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => {
      items.set(key, value);
    },
  };
}

test("a new note is pending before the broadcast and survives a failed broadcast", async () => {
  const storage = memoryStorage();
  const { note } = createNoteSecret(1_000_000n);
  let duringBroadcast: StoredNote[] = [];

  await assert.rejects(
    broadcastWithPendingNotes(
      [note],
      async (beforeBroadcast) => {
        beforeBroadcast("AB12");
        duringBroadcast = loadNotes(storage);
        throw new Error("timeout waiting for the tx");
      },
      storage,
    ),
    /timeout waiting for the tx/,
  );

  assert.equal(duringBroadcast.length, 1);
  assert.equal(duringBroadcast[0].status, "pending");
  const kept = loadNotes(storage);
  assert.equal(kept.length, 1);
  assert.equal(kept[0].status, "pending");
  assert.equal(kept[0].secret, note.secret);
  assert.equal(kept[0].commitment, note.commitment);
});

test("a signature refused before the broadcast saves no note", async () => {
  const storage = memoryStorage();
  const { note } = createNoteSecret(1_000_000n);

  await assert.rejects(
    broadcastWithPendingNotes(
      [note],
      async () => {
        throw new Error("Request rejected");
      },
      storage,
    ),
    /Request rejected/,
  );

  assert.deepEqual(loadNotes(storage), []);
});

test("a note stays pending after its broadcast until the chain leaves hold its commitment", async () => {
  const storage = memoryStorage();
  const { note } = createNoteSecret(10_000_000n);

  const result = await broadcastWithPendingNotes(
    [note],
    async (beforeBroadcast) => {
      beforeBroadcast("AB12");
      return { txHash: "AB12" };
    },
    storage,
  );

  assert.equal(result.txHash, "AB12");
  assert.equal(result.notes[0].depositTx, "AB12");
  assert.equal(loadNotes(storage)[0].status, "pending");

  confirmNotes(note.denom, ["7", "8"], storage);
  assert.equal(loadNotes(storage)[0].status, "pending");

  confirmNotes(note.denom, ["7", note.commitment], storage);
  const [confirmed] = loadNotes(storage);
  assert.equal(confirmed.status, "confirmed");
  assert.equal(confirmed.depositTx, "AB12");
});

test("confirming one denomination leaves the pending notes of another denomination alone", async () => {
  const storage = memoryStorage();
  const one = createNoteSecret(1_000_000n).note;
  const ten = createNoteSecret(10_000_000n).note;
  await broadcastWithPendingNotes([one, ten], async () => ({ txHash: "CD34" }), storage);

  confirmNotes(one.denom, [one.commitment, ten.commitment], storage);

  const byDenom = new Map(loadNotes(storage).map((n) => [n.denom, n.status]));
  assert.equal(byDenom.get(one.denom), "confirmed");
  assert.equal(byDenom.get(ten.denom), "pending");
});

test("pending notes carry the tx hash and the broadcast time before the tx leaves the browser", async () => {
  const storage = memoryStorage();
  const { note } = createNoteSecret(1_000_000n);
  const signedLater = { ...note, createdAt: 1 };
  let duringBroadcast: StoredNote[] = [];

  await broadcastWithPendingNotes(
    [signedLater],
    async (beforeBroadcast) => {
      beforeBroadcast("9F2C");
      duringBroadcast = loadNotes(storage);
      return { txHash: "9F2C" };
    },
    storage,
  );

  assert.equal(duringBroadcast[0].depositTx, "9F2C");
  assert.ok(duringBroadcast[0].createdAt > 1_000_000_000_000, "createdAt is the broadcast time, not the time the secret was made");
});

test("a tx that changed nothing on chain drops its pending notes", async () => {
  const storage = memoryStorage();
  const { note } = createNoteSecret(1_000_000n);

  await assert.rejects(
    broadcastWithPendingNotes(
      [note],
      async (beforeBroadcast) => {
        beforeBroadcast("DEAD");
        throw new TxNotApplied("account sequence mismatch");
      },
      storage,
    ),
    /account sequence mismatch/,
  );

  assert.deepEqual(loadNotes(storage), []);
});

test("dropping the notes of a failed tx keeps confirmed notes and the notes of other txs", async () => {
  const storage = memoryStorage();
  const failed = createNoteSecret(1_000_000n).note;
  const other = createNoteSecret(1_000_000n).note;
  await broadcastWithPendingNotes([failed], async (b) => (b("F1"), { txHash: "F1" }), storage);
  await broadcastWithPendingNotes([other], async (b) => (b("OK"), { txHash: "OK" }), storage);
  confirmNotes(other.denom, [other.commitment], storage);
  const sameTxConfirmed = createNoteSecret(1_000_000n).note;
  await broadcastWithPendingNotes([sameTxConfirmed], async (b) => (b("F1"), { txHash: "F1" }), storage);
  confirmNotes(sameTxConfirmed.denom, [other.commitment, sameTxConfirmed.commitment], storage);

  dropNotesOfTx("F1", storage);

  assert.deepEqual(
    loadNotes(storage).map((n) => n.commitment).sort(),
    [other.commitment, sameTxConfirmed.commitment].sort(),
  );
});
