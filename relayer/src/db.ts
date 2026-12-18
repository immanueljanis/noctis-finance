import pg from "pg";

/** The one query call the stores need. A `pg.Pool`, a `pg.PoolClient` and a PGlite transaction all have it. */
export type Sql = { query(text: string, params?: unknown[]): Promise<{ rows: unknown[] }> };

/** Plain queries plus `transaction`, which commits when `run` resolves and rolls back and rethrows when it rejects. */
export type Db = Sql & { transaction<T>(run: (tx: Sql) => Promise<T>): Promise<T> };

/**
 * Pool options. Statement and query timeouts stop a stalled database from holding a client, and a session idle inside a
 * transaction for 5 s ends, so a stuck client cannot hold a row lock. 5 clients cover one relayer replica: the indexer
 * pass, the rate-limit upserts and the event reads each hold a client for about a millisecond.
 */
export const POOL_OPTIONS = {
  max: 5,
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  statement_timeout: 5000,
  query_timeout: 5000,
  idle_in_transaction_session_timeout: 5000,
  keepAlive: true,
} satisfies pg.PoolConfig;

/** The SQLSTATE or Node code of a database error for a log line, never its message, which can hold the host. */
export function failureCode(err: unknown): string {
  if (!(err instanceof Error)) return typeof err;
  const code = (err as { code?: unknown }).code;
  return code === undefined ? err.name : String(code);
}

/**
 * Wraps a `pg.Pool` as a `Db`. A transaction takes one client: BEGIN, `run`, COMMIT; on any error ROLLBACK and rethrow.
 * A client whose ROLLBACK fails is destroyed, not put back in the pool.
 */
export function poolDb(pool: pg.Pool): Db {
  return {
    query: (text, params) => pool.query(text, params),
    async transaction(run) {
      const client = await pool.connect();
      let broken: Error | undefined;
      try {
        await client.query("BEGIN");
        const result = await run(client);
        await client.query("COMMIT");
        return result;
      } catch (err) {
        await client.query("ROLLBACK").catch((rollbackErr: Error) => {
          broken = rollbackErr;
        });
        throw err;
      } finally {
        client.release(broken);
      }
    },
  };
}

/**
 * The schema as forward-only steps. Step n is element n - 1. Only append: never change, remove or reorder a step,
 * because a database records the steps it applied by number. Each step is one idempotent statement that runs inside a
 * transaction. Postgres is a read model and a rate-limit store only: the chain stays the source of truth, so dropping
 * every table and indexing again from height 0 loses nothing.
 * Steps 1 to 4: `chain_events` holds the wasm events of the Noctis contract, keyed by contract, tx and event index, with
 * every me1 address of the event in `addresses` for the address filter; `indexer_state` holds the last indexed height per
 * contract, so a redeploy to a new address starts its own index. Steps 5 and 6: `rate_windows` holds the per-IP relay
 * windows. It is UNLOGGED: a database crash only resets open windows.
 */
export const SCHEMA_STEPS: readonly string[] = [
  "CREATE TABLE IF NOT EXISTS chain_events (" +
    "id bigserial PRIMARY KEY, contract text NOT NULL, tx_hash text NOT NULL, event_index integer NOT NULL, " +
    "height bigint NOT NULL, block_time timestamptz NOT NULL, action text NOT NULL, attrs jsonb NOT NULL, " +
    "addresses text[] NOT NULL, UNIQUE (contract, tx_hash, event_index))",
  "CREATE INDEX IF NOT EXISTS chain_events_addresses ON chain_events USING gin (addresses)",
  "CREATE INDEX IF NOT EXISTS chain_events_action ON chain_events (contract, action, id)",
  "CREATE TABLE IF NOT EXISTS indexer_state (contract text PRIMARY KEY, height bigint NOT NULL)",
  "CREATE UNLOGGED TABLE IF NOT EXISTS rate_windows (key text PRIMARY KEY, ends_at bigint NOT NULL, count integer NOT NULL)",
  "CREATE INDEX IF NOT EXISTS rate_windows_ends ON rate_windows (ends_at)",
];

/** The key of the transaction-scoped advisory lock that only the step runner takes. */
const STEP_LOCK = 4_116_209_337;

/**
 * Applies every step the database has not applied yet, in order, in one transaction, and records each one in
 * `schema_steps`. The advisory lock makes two replicas that start together run it one after the other. A failed step
 * rolls back the whole run, so the next run starts again from the last recorded step.
 */
export async function applySchemaSteps(db: Db, steps: readonly string[] = SCHEMA_STEPS): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.query("SET LOCAL statement_timeout = 0");
    await tx.query("SET LOCAL lock_timeout = 10000");
    await tx.query("SELECT pg_advisory_xact_lock($1)", [STEP_LOCK]);
    await tx.query("CREATE TABLE IF NOT EXISTS schema_steps (id integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
    const [last] = (await tx.query("SELECT coalesce(max(id), 0)::int AS id FROM schema_steps")).rows as { id: number }[];
    for (let id = last.id + 1; id <= steps.length; id++) {
      await tx.query(steps[id - 1]);
      await tx.query("INSERT INTO schema_steps (id) VALUES ($1)", [id]);
    }
  });
}

/**
 * Applies the schema steps at start on a one-off connection without the pool's 5 s query timeout, which would cut a
 * replica that waits for the step lock, or a long step. Does nothing without `DATABASE_URL`.
 */
export async function prepareDatabase(): Promise<void> {
  const url = process.env.DATABASE_URL;
  if (!url) return;
  const pool = new pg.Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await applySchemaSteps(poolDb(pool));
  } finally {
    await pool.end();
  }
}

let shared: { db: Db; pool: pg.Pool } | undefined;

/**
 * The database of this process. With `DATABASE_URL`: one pool, made at the first call. Without it in production
 * (`NODE_ENV=production`): an error, so the service never runs without its index and rate limits. Without it elsewhere:
 * undefined, so local runs and the tests need no database.
 */
export function database(): Db | undefined {
  const url = process.env.DATABASE_URL;
  if (!url) {
    if (process.env.NODE_ENV === "production") throw new Error("DATABASE_URL is required in production");
    return undefined;
  }
  if (shared) return shared.db;
  const pool = new pg.Pool({ connectionString: url, ...POOL_OPTIONS });
  pool.on("error", (err) => console.error(`db: idle connection failed (${failureCode(err)})`));
  shared = { db: poolDb(pool), pool };
  return shared.db;
}

/** Ends the pool at shutdown, after the server stopped taking requests. A second call does nothing. */
export async function closeDb(): Promise<void> {
  const ending = shared;
  shared = undefined;
  await ending?.pool.end();
}
