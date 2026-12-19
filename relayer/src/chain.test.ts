import assert from "node:assert/strict";
import { test } from "node:test";
import { GasPrice } from "@cosmjs/stargate";
import type { SigningCosmWasmClient } from "@cosmjs/cosmwasm-stargate";
import { checkSigners, executeMsg, makeSender, serialQueue } from "./chain.ts";

const gate = () => {
  let open!: () => void;
  const opened = new Promise<void>((resolve) => (open = resolve));
  return { open, opened };
};

test("serialQueue runs one job at a time, in order, and a failure does not stop the next job", async () => {
  const run = serialQueue(5);
  const log: string[] = [];
  let active = 0;
  const job = (name: string, fail = false) => async () => {
    active++;
    assert.equal(active, 1);
    await new Promise((r) => setTimeout(r, 5));
    log.push(name);
    active--;
    if (fail) throw new Error(name);
    return name;
  };
  const results = await Promise.allSettled([run(job("a")), run(job("b", true)), run(job("c"))]);
  assert.deepEqual(log, ["a", "b", "c"]);
  assert.deepEqual(results.map((r) => r.status), ["fulfilled", "rejected", "fulfilled"]);
});

test("serialQueue rejects with BUSY past maxPending, and frees a slot when a job ends", async () => {
  const run = serialQueue(2);
  const g = gate();
  const first = run(() => g.opened);
  const second = run(async () => "second");
  await assert.rejects(run(async () => "third"), { code: "BUSY" });
  g.open();
  await first;
  assert.equal(await second, "second");
  assert.equal(await run(async () => "after"), "after");
});

test("send simulates inside the queue, so no request simulates while an earlier tx waits for its block", async () => {
  let inFlight = false;
  const client = {
    simulate: async () => {
      if (inFlight) throw new Error("account sequence mismatch, expected 6, got 5: incorrect account sequence");
      return 100_000;
    },
    signAndBroadcast: async () => {
      inFlight = true;
      await new Promise((r) => setTimeout(r, 30));
      inFlight = false;
      return { code: 0, transactionHash: "T", height: 1, gasUsed: 1n };
    },
  } as unknown as SigningCosmWasmClient;
  const sender = makeSender("me1relayer", client, GasPrice.fromString("0.05umec"));
  const msg = executeMsg("me1relayer", "me1contract", { ping: {} });
  const first = sender.send([msg]);
  while (!inFlight) await new Promise((r) => setTimeout(r, 1));
  const second = sender.send([msg]);
  assert.equal((await first).transactionHash, "T");
  assert.equal((await second).transactionHash, "T");
});

test("checkSigners passes when the mnemonic gives the deployment's relayer and keeper, and names the one that differs", () => {
  const deployment = { relayer: "me1relayer", keeper: "me1keeper" };
  assert.doesNotThrow(() => checkSigners(deployment, "me1relayer", "me1keeper"));
  assert.throws(() => checkSigners(deployment, "me1other", "me1keeper"), /relayer me1other.*me1relayer/);
  assert.throws(() => checkSigners(deployment, "me1relayer", "me1other"), /keeper me1other.*me1keeper/);
});
