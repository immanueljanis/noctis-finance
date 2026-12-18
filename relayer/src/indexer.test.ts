import assert from "node:assert/strict";
import { test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import { applySchemaSteps } from "./db.ts";
import { MAX_HEIGHTS_PER_PASS, eventsFromTxs, indexOnce, indexerHeight, listEvents, storeEvents, type ChainTx } from "./indexer.ts";

const NOCTIS = "me18lv6rzq34dq068cwvdxhpv5j86w5zqdlpz75wsje3dsf8hajlfss3tcfkc";
const OTHER = "me1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqhuu0w2";
const TUSDT = "me1zefcwhf3sn283sds90djmnu9vtx6qld4cc9gjdncycemjgmfnsaq957eu5";
const LENDER = "me1gp4cmfzpz0muukacuul96fypeam9fam7awyzj9";
const ACCOUNT = "me1q9lsa3nkdt0y79zdr370t8zp3sm4zc357z9fwk";
const MERCHANT = "me1c364m0wvj48j7aggts4nx80sg9043x258j68y6";

const ev = (type: string, attrs: Record<string, string>) => ({
  type,
  attributes: Object.entries(attrs).map(([key, value]) => ({ key, value })),
});

const TXS: ChainTx[] = [
  {
    height: 10,
    hash: "AA",
    code: 0,
    events: [
      ev("message", { sender: LENDER }),
      ev("wasm", { _contract_address: TUSDT, action: "send", from: LENDER, to: NOCTIS, amount: "1000" }),
      ev("wasm", { _contract_address: NOCTIS, action: "pool_deposit", amount: "1000", lender: LENDER, shares: "1000" }),
    ],
  },
  { height: 11, hash: "BB", code: 5, events: [ev("wasm", { _contract_address: NOCTIS, action: "checkout" })] },
  {
    height: 12,
    hash: "CC",
    code: 0,
    events: [
      ev("wasm", { _contract_address: NOCTIS, action: "checkout", account: ACCOUNT, merchant: MERCHANT, plan_id: "1", price: "15000000" }),
      ev("wasm", { _contract_address: NOCTIS, action: "pay_installment", account: ACCOUNT, plan_id: "1" }),
    ],
  },
];
const TIMES = new Map([
  [10, "2026-12-19T00:00:10.000Z"],
  [12, "2026-12-19T00:00:22.000Z"],
]);

async function freshDb(): Promise<PGlite> {
  const db = new PGlite();
  await applySchemaSteps(db);
  return db;
}

test("eventsFromTxs keeps only the wasm events of the contract in successful txs", () => {
  const events = eventsFromTxs(TXS, NOCTIS, TIMES);
  assert.deepEqual(
    events.map((e) => [e.tx, e.eventIndex, e.action]),
    [
      ["AA", 2, "pool_deposit"],
      ["CC", 0, "checkout"],
      ["CC", 1, "pay_installment"],
    ],
  );
  assert.deepEqual(events[0].attrs, { action: "pool_deposit", amount: "1000", lender: LENDER, shares: "1000" });
  assert.deepEqual(events[1].addresses, [ACCOUNT, MERCHANT]);
  assert.equal(events[1].time, "2026-12-19T00:00:22.000Z");
});

test("storeEvents is idempotent and the cursor never moves back", async () => {
  const db = await freshDb();
  const events = eventsFromTxs(TXS, NOCTIS, TIMES);
  await storeEvents(db, NOCTIS, events, 12);
  await storeEvents(db, NOCTIS, events, 12);
  await storeEvents(db, NOCTIS, [], 5);
  assert.equal((await db.query<{ n: number }>("SELECT count(*)::int AS n FROM chain_events")).rows[0].n, 3);
  assert.equal(await indexerHeight(db, NOCTIS), 12);
  assert.equal(await indexerHeight(db, OTHER), 0);
  await db.close();
});

test("listEvents filters by address and action, newest first, with a cursor", async () => {
  const db = await freshDb();
  await storeEvents(db, NOCTIS, eventsFromTxs(TXS, NOCTIS, TIMES), 12);
  await storeEvents(db, OTHER, eventsFromTxs([{ ...TXS[2], hash: "DD" }], NOCTIS, TIMES), 12);

  const byAccount = await listEvents(db, NOCTIS, { address: ACCOUNT, limit: 50 });
  assert.deepEqual(byAccount.events.map((e) => e.action), ["pay_installment", "checkout"]);
  assert.equal(byAccount.events[0].time, "2026-12-19T00:00:22.000Z");
  assert.equal(byAccount.events[0].height, 12);
  assert.equal(byAccount.next, null);

  const deposits = await listEvents(db, NOCTIS, { action: "pool_deposit", limit: 50 });
  assert.deepEqual(deposits.events.map((e) => e.tx), ["AA"]);

  const first = await listEvents(db, NOCTIS, { limit: 2 });
  assert.deepEqual(first.events.map((e) => e.action), ["pay_installment", "checkout"]);
  assert.equal(typeof first.next, "number");
  const second = await listEvents(db, NOCTIS, { limit: 2, before: first.next ?? undefined });
  assert.deepEqual(second.events.map((e) => e.action), ["pool_deposit"]);
  assert.equal(second.next, null);
  await db.close();
});

test("indexOnce reads from the stored height, fetches each block time once, and stores the events", async () => {
  const db = await freshDb();
  const queries: string[] = [];
  const blocks: number[] = [];
  let batch: readonly ChainTx[] = TXS;
  const reader = {
    searchTx: async (query: string) => {
      queries.push(query);
      return batch;
    },
    getBlock: async (height: number) => {
      blocks.push(height);
      return { header: { time: TIMES.get(height) ?? "" } };
    },
  };
  assert.deepEqual(await indexOnce(db, reader, NOCTIS), { height: 12, added: 3 });
  batch = [];
  assert.deepEqual(await indexOnce(db, reader, NOCTIS), { height: 12, added: 0 });
  assert.deepEqual(queries, [
    `wasm._contract_address='${NOCTIS}' AND tx.height>0`,
    `wasm._contract_address='${NOCTIS}' AND tx.height>12`,
  ]);
  assert.deepEqual(blocks, [10, 12]);
  await db.close();
});

test("indexOnce stores an attribute with a NUL character, so one odd order id cannot stop the index", async () => {
  const db = await freshDb();
  const reader = {
    searchTx: async () => [{ height: 20, hash: "NN", code: 0, events: [ev("wasm", { _contract_address: NOCTIS, action: "checkout", order_id: "a\u0000b" })] }],
    getBlock: async () => ({ header: { time: "2026-12-19T00:01:00.000Z" } }),
  };
  assert.deepEqual(await indexOnce(db, reader, NOCTIS), { height: 20, added: 1 });
  assert.equal((await listEvents(db, NOCTIS, { limit: 1 })).events[0].attrs.order_id, "ab");
  await db.close();
});

test("indexOnce takes at most MAX_HEIGHTS_PER_PASS heights per pass and goes on from there in the next pass", async () => {
  const db = await freshDb();
  const all: ChainTx[] = Array.from({ length: MAX_HEIGHTS_PER_PASS + 5 }, (_, i) => ({
    height: i + 1,
    hash: `H${i + 1}`,
    code: 0,
    events: [ev("wasm", { _contract_address: NOCTIS, action: "top_up" })],
  }));
  let blocks = 0;
  const reader = {
    searchTx: async (query: string) => all.filter((t) => t.height > Number(/tx\.height>(\d+)/.exec(query)?.[1])),
    getBlock: async () => {
      blocks++;
      return { header: { time: "2026-12-19T00:00:00.000Z" } };
    },
  };
  assert.deepEqual(await indexOnce(db, reader, NOCTIS), { height: MAX_HEIGHTS_PER_PASS, added: MAX_HEIGHTS_PER_PASS });
  assert.equal(blocks, MAX_HEIGHTS_PER_PASS);
  assert.deepEqual(await indexOnce(db, reader, NOCTIS), { height: MAX_HEIGHTS_PER_PASS + 5, added: 5 });
  await db.close();
});
