import assert from "node:assert/strict";
import { test } from "node:test";
import { ALREADY_DONE, RelayerError, parseContractError, unlessAlreadyDone } from "./errors.ts";

const simulateFailure = (contractError: string) =>
  new Error(
    "Query failed with (6): rpc error: code = Unknown desc = failed to execute message; message index: 0: " +
      `${contractError}: execute wasm contract failed [CosmWasm/wasmd@v0.43.0/x/wasm/keeper/keeper.go:395] With gas wanted: '0'`,
  );

test("contract errors from a failed simulate map to plain text", () => {
  const cases: Array<[string, string]> = [
    ["NotAFieldElement", "The proof holds a value that is too large. Generate the proof again."],
    ["WrongToken", "The contract accepts only tUSDT."],
    ["TreeFull", "The tree is full. It cannot take more members or notes."],
    [
      "AnonymitySetTooSmall: root covers 1 leaves, minimum is 2",
      "The anonymity set is too small: the tree has 1, the minimum is 2. Wait for more deposits, then try again.",
    ],
    ["AmountTooSmall: minimum is 3000000", "Amount is too small. Minimum principal for this tenor is 3.00 tUSDT."],
    ["TooManyPlans", "Maximum of 10 active unpaid plans reached. Pay off a plan first."],
  ];
  for (const [raw, plain] of cases) {
    assert.equal(parseContractError(simulateFailure(raw)), plain, raw);
  }
});

test("a relayer rejection carries the bare contract error and maps the same way", () => {
  const err = new RelayerError("CHAIN_REJECTED", "TreeFull", 422);
  assert.equal(parseContractError(err), "The tree is full. It cannot take more members or notes.");
});

test("a retry that hits NullifierUsed is already done when the chain shows the nullifier used", async () => {
  const result = await unlessAlreadyDone(
    async () => {
      throw simulateFailure("NullifierUsed");
    },
    async () => true,
  );
  assert.deepEqual(result, ALREADY_DONE);
});

test("a retry that hits AccountExists through the relayer is already done when the chain shows the account", async () => {
  const result = await unlessAlreadyDone(
    async () => {
      throw new RelayerError("CHAIN_REJECTED", "AccountExists", 422);
    },
    async () => true,
  );
  assert.deepEqual(result, ALREADY_DONE);
});

test("NullifierUsed stays an error when the chain does not confirm the earlier tx", async () => {
  const original = simulateFailure("NullifierUsed");
  const failing = async () => {
    throw original;
  };
  await assert.rejects(unlessAlreadyDone(failing, async () => false), (err) => err === original);
  await assert.rejects(
    unlessAlreadyDone(failing, async () => {
      throw new Error("fetch failed");
    }),
    (err) => err === original,
  );
});

test("other errors and successes never read the chain", async () => {
  let reads = 0;
  const confirm = async () => {
    reads++;
    return true;
  };
  await assert.rejects(
    unlessAlreadyDone(async () => {
      throw simulateFailure("BalanceTooLow: need 5, have 1");
    }, confirm),
    /BalanceTooLow/,
  );
  assert.deepEqual(await unlessAlreadyDone(async () => ({ txHash: "EF56" }), confirm), { txHash: "EF56" });
  assert.equal(reads, 0);
});
