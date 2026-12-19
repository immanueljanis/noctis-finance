import assert from "node:assert/strict";
import { test } from "node:test";
import { snapshotTree } from "./tree.ts";

function fakeChain(leaves: string[]) {
  const chain = { leaves: [...leaves], pageCalls: 0 };
  return {
    chain,
    readTree: async () => ({ root: `root-${chain.leaves.length}`, size: chain.leaves.length, depth: 20 }),
    readPage: async (startAfter: number | undefined, limit: number) => {
      chain.pageCalls++;
      const from = startAfter === undefined ? 0 : startAfter + 1;
      return chain.leaves.slice(from, from + limit);
    },
  };
}

test("a leaf added between the tree read and the leaves read does not change the snapshot", async () => {
  const { chain, readTree, readPage } = fakeChain(["11", "12", "13"]);
  const racingPage = async (startAfter: number | undefined, limit: number) => {
    chain.leaves.push("14");
    return readPage(startAfter, limit);
  };

  const snapshot = await snapshotTree(readTree, racingPage);

  assert.deepEqual(snapshot, { root: "root-3", leaves: ["11", "12", "13"] });
});

test("leaves are read page by page up to the tree size", async () => {
  const { chain, readTree, readPage } = fakeChain(["1", "2", "3", "4", "5"]);

  const snapshot = await snapshotTree(readTree, readPage, 2);

  assert.deepEqual(snapshot, { root: "root-5", leaves: ["1", "2", "3", "4", "5"] });
  assert.equal(chain.pageCalls, 3);
});

test("an empty tree needs no leaves read", async () => {
  const { chain, readTree, readPage } = fakeChain([]);

  assert.deepEqual(await snapshotTree(readTree, readPage), { root: "root-0", leaves: [] });
  assert.equal(chain.pageCalls, 0);
});
