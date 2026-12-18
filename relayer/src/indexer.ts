import type { Db } from "./db.ts";

/** The fields of a cosmjs `IndexedTx` that the indexer reads. */
export interface ChainTx {
  height: number;
  hash: string;
  code: number;
  events: readonly { type: string; attributes: readonly { key: string; value: string }[] }[];
}

/** The chain reads the indexer needs. A cosmjs `CosmWasmClient` has both. */
export interface ChainReader {
  searchTx(query: string): Promise<readonly ChainTx[]>;
  getBlock(height: number): Promise<{ header: { time: string } }>;
}

export interface ChainEvent {
  tx: string;
  eventIndex: number;
  height: number;
  time: string;
  action: string;
  attrs: Record<string, string>;
  addresses: string[];
}

export interface EventView {
  id: number;
  tx: string;
  height: number;
  time: string;
  action: string;
  attrs: Record<string, string>;
}

const ADDRESS = /^me1[02-9ac-hj-np-z]{38,}$/;

/** Block heights one pass reads, so a long backlog takes several bounded passes instead of one unbounded one. */
export const MAX_HEIGHTS_PER_PASS = 50;

/** Postgres jsonb cannot hold a NUL character, and a user picks some attribute values (an order id), so NUL goes. */
const noNul = (text: string) => text.replaceAll("\u0000", "");

/**
 * The `wasm` events that `contract` emitted in successful txs, in chain order. Each keeps its attributes without
 * `_contract_address`, and every me1 address among the values, for the address filter. `times` maps each height to its
 * block time; a missing height is a caller bug and throws. NUL characters are dropped from keys and values.
 */
export function eventsFromTxs(txs: readonly ChainTx[], contract: string, times: ReadonlyMap<number, string>): ChainEvent[] {
  return txs.flatMap((tx) => {
    if (tx.code !== 0) return [];
    return tx.events.flatMap((event, eventIndex) => {
      const attrs = Object.fromEntries(event.attributes.map((a) => [noNul(a.key), noNul(a.value)]));
      if (event.type !== "wasm" || attrs._contract_address !== contract) return [];
      delete attrs._contract_address;
      const time = times.get(tx.height);
      if (time === undefined) throw new Error(`no block time for height ${tx.height}`);
      const addresses = [...new Set(Object.values(attrs).filter((v) => ADDRESS.test(v)))];
      return [{ tx: tx.hash, eventIndex, height: tx.height, time: new Date(time).toISOString(), action: attrs.action ?? "", attrs, addresses }];
    });
  });
}

/** The last indexed height of `contract`, 0 before its first pass. */
export async function indexerHeight(db: Db, contract: string): Promise<number> {
  const [row] = (await db.query("SELECT height FROM indexer_state WHERE contract = $1", [contract])).rows as { height: unknown }[];
  return row ? Number(row.height) : 0;
}

/**
 * Stores `events` and moves the cursor of `contract` to `height`, in one transaction. A rerun after a crash stores
 * nothing twice (the unique key is contract, tx, event index), and the cursor never moves back. Returns the number of
 * new rows.
 */
export async function storeEvents(db: Db, contract: string, events: readonly ChainEvent[], height: number): Promise<number> {
  return db.transaction(async (tx) => {
    let added = 0;
    for (const e of events) {
      const { rows } = await tx.query(
        "INSERT INTO chain_events (contract, tx_hash, event_index, height, block_time, action, attrs, addresses) " +
          "VALUES ($1, $2, $3, $4, $5::timestamptz, $6, $7::jsonb, ARRAY(SELECT jsonb_array_elements_text($8::jsonb))) " +
          "ON CONFLICT (contract, tx_hash, event_index) DO NOTHING RETURNING id",
        [contract, e.tx, e.eventIndex, e.height, e.time, e.action, JSON.stringify(e.attrs), JSON.stringify(e.addresses)],
      );
      added += rows.length;
    }
    await tx.query(
      "INSERT INTO indexer_state (contract, height) VALUES ($1, $2) " +
        "ON CONFLICT (contract) DO UPDATE SET height = GREATEST(indexer_state.height, EXCLUDED.height)",
      [contract, height],
    );
    return added;
  });
}

export interface EventFilter {
  address?: string;
  action?: string;
  before?: number;
  limit: number;
}

/** Events of `contract`, newest first. `next` is the `before` value of the next page, or null on the last page. */
export async function listEvents(db: Db, contract: string, f: EventFilter): Promise<{ events: EventView[]; next: number | null }> {
  const { rows } = await db.query(
    "SELECT id, tx_hash, height, block_time, action, attrs FROM chain_events WHERE contract = $1 " +
      "AND ($2::text IS NULL OR addresses @> ARRAY[$2::text]) AND ($3::text IS NULL OR action = $3::text) " +
      "AND ($4::bigint IS NULL OR id < $4::bigint) ORDER BY id DESC LIMIT $5",
    [contract, f.address ?? null, f.action ?? null, f.before ?? null, f.limit + 1],
  );
  const page = (rows as { id: unknown; tx_hash: string; height: unknown; block_time: unknown; action: string; attrs: Record<string, string> }[])
    .slice(0, f.limit)
    .map((r) => ({
      id: Number(r.id),
      tx: r.tx_hash,
      height: Number(r.height),
      time: new Date(r.block_time as string).toISOString(),
      action: r.action,
      attrs: r.attrs,
    }));
  return { events: page, next: rows.length > f.limit ? page[page.length - 1].id : null };
}

/**
 * One indexer pass: reads the txs of `contract` above the stored height, keeps the lowest MAX_HEIGHTS_PER_PASS heights,
 * fetches each block time once, and stores the events with the highest kept height as the new cursor. Failed txs emit
 * no contract events and are skipped.
 */
export async function indexOnce(db: Db, reader: ChainReader, contract: string): Promise<{ height: number; added: number }> {
  const from = await indexerHeight(db, contract);
  const txs = (await reader.searchTx(`wasm._contract_address='${contract}' AND tx.height>${from}`)).filter((t) => t.code === 0);
  if (txs.length === 0) return { height: from, added: 0 };
  const heights = [...new Set(txs.map((t) => t.height))].sort((a, b) => a - b).slice(0, MAX_HEIGHTS_PER_PASS);
  const height = heights[heights.length - 1];
  const times = new Map<number, string>();
  for (const h of heights) times.set(h, (await reader.getBlock(h)).header.time);
  const kept = txs.filter((t) => t.height <= height);
  return { height, added: await storeEvents(db, contract, eventsFromTxs(kept, contract, times), height) };
}
