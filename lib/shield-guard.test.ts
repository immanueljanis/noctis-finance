import assert from "node:assert/strict";
import { test } from "node:test";
import { SPEND_DELAY_MS, spendBlockText, spendBlocks } from "./shield-guard.ts";

const base = {
  commitment: "11",
  createdAt: 1_000_000,
  now: 1_000_000 + SPEND_DELAY_MS,
  leaves: ["11", "99"],
  ownCommitments: new Set(["11"]),
  minNoteSet: 2,
};

test("an aged note in a tree with a foreign leaf and enough leaves can be spent", () => {
  assert.deepEqual(spendBlocks(base), []);
});

test("the delay is 60 seconds, and a younger note is blocked with the time left", () => {
  assert.equal(SPEND_DELAY_MS, 60_000);
  assert.deepEqual(spendBlocks({ ...base, now: base.createdAt + 59_000 }), [{ reason: "delay", waitMs: 1_000 }]);
});

test("a tree that holds only the user's own notes is blocked even when it meets min_note_set", () => {
  const blocks = spendBlocks({ ...base, leaves: ["11", "12", "13"], ownCommitments: new Set(["11", "12", "13"]) });
  assert.deepEqual(blocks, [{ reason: "own-notes-only", size: 3 }]);
});

test("a tree below min_note_set is blocked even with a foreign leaf", () => {
  const blocks = spendBlocks({ ...base, leaves: ["11", "99"], minNoteSet: 3 });
  assert.deepEqual(blocks, [{ reason: "small-set", size: 2, min: 3 }]);
});

test("a note whose commitment is not in the tree yet is blocked", () => {
  const blocks = spendBlocks({ ...base, leaves: ["98", "99"] });
  assert.deepEqual(blocks, [{ reason: "not-in-tree" }]);
});

test("every reason is reported together", () => {
  const blocks = spendBlocks({ ...base, now: base.createdAt, leaves: ["11"], ownCommitments: new Set(["11"]) });
  assert.deepEqual(
    blocks.map((b) => b.reason),
    ["delay", "small-set", "own-notes-only"],
  );
});

test("the text of a block names the reason and the time left", () => {
  assert.equal(spendBlockText({ reason: "delay", waitMs: 42_300 }), "Privacy delay: wait 0:43 before you spend this note.");
  assert.match(spendBlockText({ reason: "small-set", size: 1, min: 2 }), /1 of 2/);
  assert.match(spendBlockText({ reason: "own-notes-only", size: 2 }), /only your own notes/);
  assert.match(spendBlockText({ reason: "not-in-tree" }), /not in the note tree/);
});
