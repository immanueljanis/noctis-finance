import assert from "node:assert/strict";
import { after, test } from "node:test";
import { PGlite } from "@electric-sql/pglite";
import type { ContractProof } from "../../lib/types.ts";
import { TimeoutError } from "@cosmjs/stargate";
import { MAX_EVENT_READS, RELAY_LIMIT, createApp, type AppDeps } from "./app.ts";
import { applySchemaSteps, type Db } from "./db.ts";
import { eventsFromTxs, storeEvents } from "./indexer.ts";

const NOCTIS = "me18lv6rzq34dq068cwvdxhpv5j86w5zqdlpz75wsje3dsf8hajlfss3tcfkc";
const ACCOUNT = "me1q9lsa3nkdt0y79zdr370t8zp3sm4zc357z9fwk";
const WEB = "http://localhost:3000";
const PROOF: ContractProof = {
  merkle_tree_depth: 20,
  merkle_tree_root: "1",
  nullifier: "2",
  message: "3",
  scope: "4",
  points: ["1", "2", "3", "4", "5", "6", "7", "8"],
};
const CHAIN_REJECTION =
  "Query failed with (6): rpc error: code = Unknown desc = failed to execute message; message index: 0: NullifierUsed: nullifier already used: execute wasm contract failed [CosmWasm/wasmd@v0.43.0/x/wasm/keeper/keeper.go:394] With gas wanted: '0'";

const db = new PGlite();
await applySchemaSteps(db);
after(() => db.close());

let ipSeq = 0;
function setup(over: Partial<AppDeps> = {}) {
  const calls: unknown[][] = [];
  const deps: AppDeps = {
    origins: [WEB],
    contract: NOCTIS,
    db,
    now: () => 1_000_000,
    health: async () => ({ relayer: "me1relayer" }),
    openAccount: async (account, proof) => {
      calls.push(["open", account, proof.nullifier]);
      return { transactionHash: "TX1", height: 5, gasUsed: 123n };
    },
    grantFees: async (account) => {
      calls.push(["grant", account]);
      return { transactionHash: "TX3", height: 7, gasUsed: 789n };
    },
    shieldWithdraw: async (denom, proof, recipient) => {
      calls.push(["withdraw", denom, proof.nullifier, recipient]);
      return { transactionHash: "TX2", height: 6, gasUsed: 456n };
    },
    ...over,
  };
  const ip = `10.0.0.${++ipSeq}`;
  const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
    createApp(deps).request(path, {
      method: "POST",
      body: typeof body === "string" ? body : JSON.stringify(body),
      headers: { "content-type": "application/json", "x-forwarded-for": ip, ...headers },
    });
  return { app: createApp(deps), calls, post };
}

async function errorOf(res: Response): Promise<{ status: number; code: string; message: string }> {
  const body = (await res.json()) as { error: { code: string; message: string } };
  return { status: res.status, ...body.error };
}

test("GET /health answers ok with the relayer details", async () => {
  const res = await setup().app.request("/health");
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true, relayer: "me1relayer" });
});

test("an unknown path answers 404 NOT_FOUND in the error body", async () => {
  assert.deepEqual(await errorOf(await setup().app.request("/nope")), { status: 404, code: "NOT_FOUND", message: "No such route" });
});

test("POST /open-account checks the body at the boundary", async () => {
  const { post, calls } = setup();
  assert.equal((await errorOf(await post("/open-account", "not json"))).code, "INVALID_INPUT");
  assert.equal((await errorOf(await post("/open-account", { account: "cosmos1x", proof: PROOF }))).code, "INVALID_INPUT");
  assert.equal((await errorOf(await post("/open-account", { account: ACCOUNT, proof: { ...PROOF, points: [] } }))).code, "INVALID_INPUT");
  const big = await errorOf(await post("/open-account", { account: ACCOUNT, proof: PROOF, pad: "x".repeat(20_000) }));
  assert.deepEqual(big, { status: 400, code: "INVALID_INPUT", message: "Body is too large" });
  assert.equal(calls.length, 0);
});

test("POST /open-account relays a valid request and answers the tx", async () => {
  const { post, calls } = setup();
  const res = await post("/open-account", { account: ACCOUNT, proof: { ...PROOF, extra: "dropped" } });
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { tx: "TX1", height: 5, gasUsed: 123 });
  assert.deepEqual(calls, [["open", ACCOUNT, "2"]]);
});

test("a chain rejection answers 422 CHAIN_REJECTED with the contract error only", async () => {
  const { post } = setup({
    openAccount: async () => {
      throw new Error(CHAIN_REJECTION);
    },
  });
  assert.deepEqual(await errorOf(await post("/open-account", { account: ACCOUNT, proof: PROOF })), {
    status: 422,
    code: "CHAIN_REJECTED",
    message: "NullifierUsed: nullifier already used",
  });
});

test("a node failure answers 502 UPSTREAM_ERROR without the raw error text", async () => {
  const { post } = setup({
    openAccount: async () => {
      throw new Error("fetch failed: connect ECONNREFUSED 10.1.2.3:26657");
    },
  });
  const err = await errorOf(await post("/open-account", { account: ACCOUNT, proof: PROOF }));
  assert.equal(err.status, 502);
  assert.equal(err.code, "UPSTREAM_ERROR");
  assert.doesNotMatch(err.message, /10\.1\.2\.3/);
});

test("POST /shield-withdraw accepts only the three note sizes", async () => {
  const { post, calls } = setup();
  assert.equal((await errorOf(await post("/shield-withdraw", { denom: "5", proof: PROOF, recipient: ACCOUNT }))).code, "INVALID_INPUT");
  const res = await post("/shield-withdraw", { denom: "10000000", proof: PROOF, recipient: ACCOUNT });
  assert.deepEqual(await res.json(), { tx: "TX2", height: 6, gasUsed: 456 });
  assert.deepEqual(calls, [["withdraw", "10000000", "2", ACCOUNT]]);
});

test("each client IP gets RELAY_LIMIT relay requests per window, then 429 RATE_LIMITED", async () => {
  const { post } = setup();
  for (let i = 0; i < RELAY_LIMIT; i++) assert.equal((await post("/open-account", "x")).status, 400);
  assert.equal((await errorOf(await post("/open-account", { account: ACCOUNT, proof: PROOF }))).code, "RATE_LIMITED");
  assert.equal((await setup().post("/open-account", { account: ACCOUNT, proof: PROOF })).status, 200);
});

test("CORS headers go only to the web origin, on success and on errors", async () => {
  const { app, post } = setup();
  const ok = await app.request("/health", { headers: { origin: WEB } });
  assert.equal(ok.headers.get("access-control-allow-origin"), WEB);
  const err = await post("/open-account", "x", { origin: WEB });
  assert.equal(err.headers.get("access-control-allow-origin"), WEB);
  const foreign = await app.request("/health", { headers: { origin: "https://evil.example" } });
  assert.equal(foreign.headers.get("access-control-allow-origin"), null);
  const preflight = await app.request("/open-account", {
    method: "OPTIONS",
    headers: { origin: WEB, "access-control-request-method": "POST" },
  });
  assert.equal(preflight.status, 204);
  assert.match(preflight.headers.get("access-control-allow-methods") ?? "", /POST/);
});

test("GET /events lists indexed events and checks its query", async () => {
  await storeEvents(
    db,
    NOCTIS,
    eventsFromTxs(
      [
        {
          height: 7,
          hash: "EE",
          code: 0,
          events: [{ type: "wasm", attributes: [{ key: "_contract_address", value: NOCTIS }, { key: "action", value: "top_up" }, { key: "account", value: ACCOUNT }] }],
        },
      ],
      NOCTIS,
      new Map([[7, "2026-12-19T01:00:00.000Z"]]),
    ),
    7,
  );
  const { app } = setup();
  const res = await app.request(`/events?address=${ACCOUNT}&limit=10`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { events: { tx: string; action: string; attrs: Record<string, string> }[]; next: number | null };
  assert.deepEqual(body.events.map((e) => [e.tx, e.action]), [["EE", "top_up"]]);
  assert.equal(body.next, null);
  assert.equal((await errorOf(await app.request("/events?address=nope"))).code, "INVALID_INPUT");
  assert.equal((await errorOf(await app.request("/events?limit=500"))).code, "INVALID_INPUT");
  assert.equal((await errorOf(await app.request("/events?action=DROP%20TABLE"))).code, "INVALID_INPUT");
});

test("without a database, /events answers CONFIG_MISSING and relays skip the rate limit", async () => {
  const { app, post } = setup({ db: undefined });
  assert.equal((await errorOf(await app.request("/events"))).code, "CONFIG_MISSING");
  for (let i = 0; i <= RELAY_LIMIT; i++) assert.equal((await post("/open-account", "x")).status, 400);
});

test("POST /grant checks the address and relays the grant repair", async () => {
  const { post, calls } = setup();
  assert.equal((await errorOf(await post("/grant", { account: "nope" }))).code, "INVALID_INPUT");
  assert.deepEqual(await (await post("/grant", { account: ACCOUNT })).json(), { tx: "TX3", height: 7, gasUsed: 789 });
  assert.deepEqual(calls, [["grant", ACCOUNT]]);
});

test("GET /events serves MAX_EVENT_READS reads at once and answers 503 BUSY past that, so relays keep database clients", async () => {
  let release!: () => void;
  const hold = new Promise<void>((resolve) => (release = resolve));
  const slow = {
    query: async () => {
      await hold;
      return { rows: [] };
    },
    transaction: async () => Promise.reject(new Error("not used")),
  } as unknown as Db;
  const { app } = setup({ db: slow });
  const reads = Array.from({ length: MAX_EVENT_READS }, () => app.request("/events"));
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal((await errorOf(await app.request("/events"))).code, "BUSY");
  release();
  for (const res of await Promise.all(reads)) assert.equal(res.status, 200);
  assert.equal((await app.request("/events")).status, 200);
});

test("a tx sent but not seen in a block answers 502 with its hash, so the client checks it before a retry", async () => {
  const { post } = setup({
    shieldWithdraw: async () => {
      throw new TimeoutError("Transaction with ID ABC123 was submitted but was not yet found on the chain", "ABC123");
    },
  });
  const err = await errorOf(await post("/shield-withdraw", { denom: "10000000", proof: PROOF, recipient: ACCOUNT }));
  assert.equal(err.code, "UPSTREAM_ERROR");
  assert.match(err.message, /ABC123/);
});
