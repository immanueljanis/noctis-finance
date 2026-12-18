import { TimeoutError } from "@cosmjs/stargate";
import { Hono, type MiddlewareHandler } from "hono";
import { cors } from "hono/cors";
import type { ContractProof } from "../../lib/types.ts";
import { parseAddress, parseDenom, parseProof } from "./actions.ts";
import { contractError, type DeliverTxResponse } from "./chain.ts";
import { failureCode, type Db } from "./db.ts";
import { AppError, readJsonObject, toResponse } from "./http.ts";
import { listEvents } from "./indexer.ts";
import { clientIp, hitRateWindow, ipKey } from "./rate-limit.ts";

/** Relay requests one client IP may send per window, over the three relay routes together. */
export const RELAY_LIMIT = 10;
export const RELAY_WINDOW_MS = 10 * 60_000;
const MAX_BODY_BYTES = 16 * 1024;
const ACTION = /^[a-z_]{1,40}$/;

/** Event reads that may wait for the database at once. The pool has 5 clients, so 2 always stay for the rate limit. */
export const MAX_EVENT_READS = 3;

export type Relayed = Pick<DeliverTxResponse, "transactionHash" | "height" | "gasUsed">;

/** What the routes need. `index.ts` wires the chain and the database; the tests pass fakes and PGlite. */
export interface AppDeps {
  origins: readonly string[];
  contract: string;
  db?: Db;
  now?: () => number;
  health(): Promise<Record<string, unknown>>;
  openAccount(account: string, proof: ContractProof): Promise<Relayed>;
  grantFees(account: string): Promise<Relayed>;
  shieldWithdraw(denom: string, proof: ContractProof, recipient: string): Promise<Relayed>;
}

/**
 * A relay failure as an AppError: the contract's own rejection is 422 CHAIN_REJECTED with the contract message only;
 * a tx that was sent but not seen in a block is 502 UPSTREAM_ERROR with its hash, because it can still land and a blind
 * retry would then fail with NullifierUsed or AccountExists; any other failure is 502 UPSTREAM_ERROR with a fixed
 * message, and the detail goes to the log.
 */
export function relayError(err: unknown): AppError {
  if (err instanceof AppError) return err;
  if (err instanceof TimeoutError) return new AppError("UPSTREAM_ERROR", `Tx ${err.txId} was sent but is not in a block yet. Check it before you try again`);
  const text = err instanceof Error ? err.message : String(err);
  if (/execute wasm contract failed|failed to execute message/.test(text)) return new AppError("CHAIN_REJECTED", contractError(err));
  console.error("relay failed:", text.slice(0, 300));
  return new AppError("UPSTREAM_ERROR", "The chain node did not answer, try again");
}

const relayed = (r: Relayed) => ({ tx: r.transactionHash, height: r.height, gasUsed: Number(r.gasUsed) });

function intParam(value: string | undefined, fallback: number, max: number, name: string): number {
  if (value === undefined) return fallback;
  const n = Number(value);
  if (!/^\d+$/.test(value) || n < 1 || n > max) throw new AppError("INVALID_INPUT", `${name} must be a whole number from 1 to ${max}`);
  return n;
}

/**
 * The relayer HTTP API. Routes:
 * - `GET /health`: liveness plus the relayer, keeper and indexer state.
 * - `POST /open-account { account, proof }` and `POST /shield-withdraw { denom, proof, recipient }`: relay one tx each,
 *   after a per-IP limit of RELAY_LIMIT per RELAY_WINDOW_MS (only with a database) and a 16 KB body check.
 * - `POST /grant { account }`: the fee grant for a Noctis account that exists without one (same per-IP limit).
 * - `GET /events?address&action&before&limit`: the indexed contract events, newest first (needs the database). At
 *   most MAX_EVENT_READS reads run at once; more answer 503 BUSY.
 * Every error answers `{ error: { code, message } }` with the status of `STATUS`. CORS allows only `origins`.
 */
export function createApp(deps: AppDeps): Hono {
  const now = deps.now ?? Date.now;
  const app = new Hono({ strict: false });
  let eventReads = 0;

  const rateLimit: MiddlewareHandler = async (c, next) => {
    if (deps.db) {
      const key = `relay:${ipKey(clientIp(c.req.raw))}`;
      const allowed = await hitRateWindow(deps.db, key, RELAY_LIMIT, RELAY_WINDOW_MS, now()).catch((err: unknown) => {
        console.error(`rate limit check failed (${failureCode(err)}), allowing the request`);
        return true;
      });
      if (!allowed) throw new AppError("RATE_LIMITED", "Too many requests from this address, try again in a few minutes");
    }
    await next();
  };

  app.use(cors({ origin: [...deps.origins], allowMethods: ["GET", "POST", "OPTIONS"], allowHeaders: ["content-type"], maxAge: 600 }));
  app.use(async (c, next) => {
    await next();
    c.header("cache-control", "no-store");
  });

  app.get("/health", async (c) => c.json({ ok: true, ...(await deps.health()) }));

  app.post("/open-account", rateLimit, async (c) => {
    const body = await readJsonObject(c.req.raw, MAX_BODY_BYTES);
    const account = parseAddress(body.account);
    const proof = parseProof(body.proof);
    return c.json(relayed(await deps.openAccount(account, proof).catch((e: unknown) => Promise.reject(relayError(e)))));
  });

  app.post("/grant", rateLimit, async (c) => {
    const account = parseAddress((await readJsonObject(c.req.raw, MAX_BODY_BYTES)).account);
    return c.json(relayed(await deps.grantFees(account).catch((e: unknown) => Promise.reject(relayError(e)))));
  });

  app.post("/shield-withdraw", rateLimit, async (c) => {
    const body = await readJsonObject(c.req.raw, MAX_BODY_BYTES);
    const denom = parseDenom(body.denom);
    const proof = parseProof(body.proof);
    const recipient = parseAddress(body.recipient);
    return c.json(relayed(await deps.shieldWithdraw(denom, proof, recipient).catch((e: unknown) => Promise.reject(relayError(e)))));
  });

  app.get("/events", async (c) => {
    if (!deps.db) throw new AppError("CONFIG_MISSING", "The event index needs DATABASE_URL");
    const q = c.req.query();
    if (q.action !== undefined && !ACTION.test(q.action)) throw new AppError("INVALID_INPUT", "action must be a contract action name");
    const filter = {
      address: q.address === undefined ? undefined : parseAddress(q.address),
      action: q.action,
      before: q.before === undefined ? undefined : intParam(q.before, 0, Number.MAX_SAFE_INTEGER, "before"),
      limit: intParam(q.limit, 50, 200, "limit"),
    };
    if (eventReads >= MAX_EVENT_READS) throw new AppError("BUSY", "The event index is busy, try again");
    eventReads++;
    const page = await listEvents(deps.db, deps.contract, filter)
      .catch((err: unknown) => {
        console.error(`event read failed (${failureCode(err)})`);
        throw new AppError("BUSY", "The event index is not available, try again");
      })
      .finally(() => eventReads--);
    return c.json(page);
  });

  app.notFound(() => toResponse(new AppError("NOT_FOUND", "No such route")));
  app.onError((err) => toResponse(err));
  return app;
}
