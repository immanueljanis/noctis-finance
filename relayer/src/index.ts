import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { getRequestListener } from "@hono/node-server";
import type { Deployment } from "../../lib/types.ts";
import { keeperTick, openAccount, repairGrant, shieldWithdraw, type KeeperResult } from "./actions.ts";
import { createApp } from "./app.ts";
import { checkSigners, serviceSenders, type Sender } from "./chain.ts";
import { closeDb, database, failureCode, prepareDatabase } from "./db.ts";
import { indexOnce } from "./indexer.ts";
import { sweepRateWindows } from "./rate-limit.ts";

/**
 * Noctis backend service: the relayer (open account with a fee grant, grant repair, shielded withdraw), the keeper
 * (defaults and autodebit) and the event indexer into PostgreSQL, behind one Hono API. The relayer signs with HD index 0
 * of RELAYER_MNEMONIC and the keeper with HD index 1; fund both.
 * Env: RELAYER_MNEMONIC (required), DATABASE_URL (required in production), PORT (8790), ALLOWED_ORIGINS (comma list),
 * GRANT_CAP_UMEC (5000000 = 0.05 MEC), KEEPER_INTERVAL_MS (30000), INDEXER_INTERVAL_MS (10000), DEPLOYMENT_FILE.
 * An interval of 0 turns that loop off. A bad number stops the start, so a typo never turns a loop off silently.
 */
function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw === "") return fallback;
  if (!/^\d+$/.test(raw)) throw new Error(`${name} must be a whole number, got "${raw}"`);
  return Number(raw);
}

const mnemonic = process.env.RELAYER_MNEMONIC;
if (!mnemonic) throw new Error("RELAYER_MNEMONIC is required");
const deployment: Deployment = JSON.parse(
  readFileSync(process.env.DEPLOYMENT_FILE ?? new URL("../../deployments/testnet.json", import.meta.url), "utf8"),
);
const port = intEnv("PORT", 8790);
const origins = (process.env.ALLOWED_ORIGINS ?? "http://localhost:3000").split(",").map((o) => o.trim()).filter(Boolean);
const grantCap = String(intEnv("GRANT_CAP_UMEC", 5_000_000));
const keeperMs = intEnv("KEEPER_INTERVAL_MS", 30_000);
const indexerMs = intEnv("INDEXER_INTERVAL_MS", 10_000);
const contracts = deployment.contracts;

const db = database();
await prepareDatabase().catch((err: unknown) => {
  console.error(`Schema steps failed (${failureCode(err)})`);
  process.exit(1);
});

const { relayer, keeper } = await serviceSenders(mnemonic, deployment.rpc, deployment.gasPrice);
checkSigners(deployment, relayer.address, keeper.address);
console.log(`relayer ${relayer.address}, keeper ${keeper.address} on ${deployment.chainId}, noctis ${contracts.noctis}, database ${db ? "on" : "off"}`);

/** The umec balance of each signer for /health, read at most every 10 s, so a flood of /health calls cannot load the RPC node. */
const balances = (() => {
  let cached: { at: number; value: Promise<Record<string, string | null>> } | undefined;
  const read = (s: Sender) => s.client.getBalance(s.address, "umec").then((c) => c.amount, () => null);
  return () => {
    if (!cached || Date.now() - cached.at > 10_000) {
      cached = { at: Date.now(), value: Promise.all([read(relayer), read(keeper)]).then(([r, k]) => ({ relayer: r, keeper: k })) };
    }
    return cached.value;
  };
})();

/** The text /health may show for a loop failure: the error code when there is one (a database or socket error, whose message can hold a host), else the message. */
function publicError(err: unknown): string {
  const code = err instanceof Error ? (err as { code?: unknown }).code : undefined;
  if (code !== undefined) return String(code);
  return err instanceof Error ? err.message.slice(0, 200) : String(err);
}

const state: {
  keeper: { at?: string; results?: KeeperResult[]; error?: string };
  indexer: { at?: string; height?: number; added?: number; error?: string };
} = { keeper: {}, indexer: {} };
let stopping = false;

const app = createApp({
  origins,
  contract: contracts.noctis,
  db,
  health: async () => ({
    relayer: relayer.address,
    keeper: keeper.address,
    chainId: deployment.chainId,
    noctis: contracts.noctis,
    balances: await balances(),
    database: db ? "on" : "off",
    loops: { keeper: keeperMs > 0 ? state.keeper : "off", indexer: db && indexerMs > 0 ? state.indexer : "off" },
  }),
  openAccount: (account, proof) => openAccount(relayer, contracts, account, proof, grantCap),
  grantFees: (account) => repairGrant(relayer, contracts, account, grantCap),
  shieldWithdraw: (denom, proof, recipient) => shieldWithdraw(relayer, contracts, denom, proof, recipient),
});

const server = createServer({ requestTimeout: 30_000 }, getRequestListener(app.fetch, { overrideGlobalObjects: false }));
server.listen(port, () => console.log(`listening on :${port}`));

/**
 * Runs `pass` 5 s after start and then `ms` after each finish, so two passes never overlap. A failure is logged and
 * kept for /health in its public form.
 */
function every(name: string, ms: number, pass: () => Promise<void>, onError: (message: string) => void): void {
  const tick = async () => {
    if (stopping) return;
    await pass().catch((err: unknown) => {
      const message = publicError(err);
      onError(message);
      console.error(name, message);
    });
    if (!stopping) setTimeout(tick, ms).unref();
  };
  setTimeout(tick, 5_000).unref();
}

if (keeperMs > 0) {
  every(
    "keeper",
    keeperMs,
    async () => {
      const results = await keeperTick(keeper, contracts);
      state.keeper = { at: new Date().toISOString(), results };
      for (const r of results) console.log("keeper", JSON.stringify(r));
    },
    (error) => (state.keeper = { at: new Date().toISOString(), error }),
  );
}

if (db && indexerMs > 0) {
  every(
    "indexer",
    indexerMs,
    async () => {
      const pass = await indexOnce(db, relayer.client, contracts.noctis);
      await sweepRateWindows(db, Date.now());
      state.indexer = { at: new Date().toISOString(), ...pass };
      if (pass.added > 0) console.log(`indexer: ${pass.added} events up to height ${pass.height}`);
    },
    (error) => (state.indexer = { ...state.indexer, at: new Date().toISOString(), error }),
  );
}

/**
 * Stops on SIGTERM or SIGINT: the loops stop, the server stops taking connections and lets running requests finish,
 * then the database pool ends. After 9 s the process exits anyway, before Docker's 10 s kill. A second signal exits at once.
 */
function shutdown(signal: NodeJS.Signals): void {
  if (stopping) process.exit(1);
  stopping = true;
  console.log(`${signal}: stopping`);
  server.close(() => void closeDb().finally(() => process.exit(0)));
  server.closeIdleConnections();
  setTimeout(() => process.exit(1), 9_000).unref();
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
