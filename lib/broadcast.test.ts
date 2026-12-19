import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { test } from "node:test";
import { BroadcastTxError, type StdFee } from "@cosmjs/stargate";
import { TxRaw } from "cosmjs-types/cosmos/tx/v1beta1/tx.js";
import { signAndBroadcast, type BroadcastClient } from "./broadcast.ts";
import { TxNotApplied } from "./errors.ts";

const signedTx = TxRaw.fromPartial({
  bodyBytes: new Uint8Array([1, 2, 3]),
  authInfoBytes: new Uint8Array([4, 5]),
  signatures: [new Uint8Array([6])],
});
const expectedHash = createHash("sha256").update(TxRaw.encode(signedTx).finish()).digest("hex").toUpperCase();

function fakeClient(broadcast: () => Promise<unknown>) {
  const calls: string[] = [];
  const fees: StdFee[] = [];
  const client = {
    simulate: async () => {
      calls.push("simulate");
      return 100_000;
    },
    sign: async (_signer: string, _msgs: unknown, fee: StdFee) => {
      calls.push("sign");
      fees.push(fee);
      return signedTx;
    },
    broadcastTx: async () => {
      calls.push("broadcast");
      return broadcast();
    },
  } as unknown as BroadcastClient;
  return { client, calls, fees };
}

const feeFor = (gas: number): StdFee => ({ amount: [], gas: String(Math.ceil(gas)) });
const landed = { code: 0, transactionHash: expectedHash, height: 7, gasUsed: 90_000n };

test("the tx hash reaches beforeBroadcast after the signature and before the broadcast", async () => {
  const { client, calls, fees } = fakeClient(async () => landed);
  let seenHash = "";

  const result = await signAndBroadcast(client, "me1sender", "me1contract", { ping: {} }, feeFor, {
    beforeBroadcast: (hash) => {
      calls.push("beforeBroadcast");
      seenHash = hash;
    },
  });

  assert.deepEqual(calls, ["simulate", "sign", "beforeBroadcast", "broadcast"]);
  assert.equal(seenHash, expectedHash);
  assert.equal(fees[0].gas, "130000");
  assert.deepEqual(result, { txHash: expectedHash, height: 7, gasUsed: 90_000 });
});

test("a refusal at CheckTx and a failure in the block throw TxNotApplied", async () => {
  const refused = fakeClient(async () => {
    throw new BroadcastTxError(32, "sdk", "account sequence mismatch");
  });
  await assert.rejects(signAndBroadcast(refused.client, "s", "c", {}, feeFor, {}), (err) => {
    return err instanceof TxNotApplied && /account sequence mismatch/.test(err.message);
  });

  const failed = fakeClient(async () => ({ ...landed, code: 5, rawLog: "out of gas" }));
  await assert.rejects(signAndBroadcast(failed.client, "s", "c", {}, feeFor, {}), (err) => {
    return err instanceof TxNotApplied && err.message === "out of gas";
  });
});

test("a timeout keeps its own error, because the tx may still land", async () => {
  const timeout = new Error("Transaction with ID AB was submitted but was not yet found on the chain.");
  const { client } = fakeClient(async () => {
    throw timeout;
  });
  await assert.rejects(signAndBroadcast(client, "s", "c", {}, feeFor, {}), (err) => err === timeout);
});
