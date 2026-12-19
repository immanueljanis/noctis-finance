import { RELAYER_URL } from "./deployment";
import type { ContractProof } from "./types";

export type RelayerErrorCode =
  | "INVALID_INPUT"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "CHAIN_REJECTED"
  | "UPSTREAM_ERROR"
  | "BUSY"
  | "CONFIG_MISSING"
  | "INTERNAL"
  | "NETWORK_ERROR";

export class RelayerError extends Error {
  readonly code: RelayerErrorCode;
  readonly status: number;

  constructor(code: RelayerErrorCode, message: string, status = 0) {
    super(message);
    this.name = "RelayerError";
    this.code = code;
    this.status = status;
  }
}

export interface RelayerKeeperState {
  at?: string;
  results?: Array<{
    action: "autodebit" | "mark_default";
    account: string;
    plan?: number;
    tx?: string;
    error?: string;
  }>;
  error?: string;
}

export interface RelayerIndexerState {
  at?: string;
  height?: number;
  added?: number;
  error?: string;
}

export interface RelayerHealth {
  ok: boolean;
  relayer: string;
  keeper: string;
  chainId: string;
  noctis: string;
  balances?: {
    relayer: string | null;
    keeper: string | null;
  };
  database?: "on" | "off";
  loops?: {
    keeper?: RelayerKeeperState | "off";
    indexer?: RelayerIndexerState | "off";
  };
  /** Normalized convenience mirror of `loops.indexer` for UI status indicators. */
  indexer?: {
    lastHeight?: number;
    at?: string;
    added?: number;
    error?: string;
  };
}

export interface RelayerEvent {
  id: number;
  tx: string;
  height: number;
  time: string;
  action: string;
  attrs: Record<string, string>;
}

export interface RelayerEventsFilter {
  address?: string;
  action?: string;
  before?: number;
  limit?: number;
}

export interface RelayerEventsResponse {
  events: RelayerEvent[];
  next?: number | null;
  offline?: boolean;
}

export interface RelayedTxResponse {
  tx: string;
  height: number;
  gasUsed: number;
}

interface RelayerErrorPayload {
  error?: {
    code?: string;
    message?: string;
  };
}

function baseUrl(): string {
  return RELAYER_URL.replace(/\/+$/, "");
}

async function fetchWithTimeout(
  url: string,
  init: RequestInit = {},
  timeoutMs = 30_000,
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      cache: "no-store",
      signal: controller.signal,
    });
  } catch (err) {
    const isAbort = err instanceof Error && err.name === "AbortError";
    throw new RelayerError(
      "NETWORK_ERROR",
      isAbort
        ? "Relayer request timed out. Check if the relayer service is running."
        : "Cannot reach Noctis relayer service. Make sure it is running and reachable.",
    );
  } finally {
    clearTimeout(timer);
  }
}

async function parseError(res: Response): Promise<RelayerError> {
  let payload: RelayerErrorPayload | null = null;
  try {
    payload = (await res.json()) as RelayerErrorPayload;
  } catch {
    payload = null;
  }
  const code = (payload?.error?.code as RelayerErrorCode | undefined) ?? "INTERNAL";
  const message =
    payload?.error?.message ||
    `Relayer request failed with status ${res.status}`;
  return new RelayerError(code, message, res.status);
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const res = await fetchWithTimeout(
    `${baseUrl()}${path}`,
    {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    60_000,
  );
  if (!res.ok) {
    throw await parseError(res);
  }
  return (await res.json()) as T;
}

/**
 * Fetches `GET /health` from the relayer.
 * Returns `null` gracefully if the relayer is offline or unreachable.
 */
export async function getRelayerHealth(): Promise<RelayerHealth | null> {
  try {
    const res = await fetchWithTimeout(`${baseUrl()}/health`, { method: "GET" }, 5_000);
    if (!res.ok) return null;
    const data = (await res.json()) as RelayerHealth;
    if (!data || typeof data.relayer !== "string") return null;
    const loopIndexer =
      data.loops?.indexer && typeof data.loops.indexer === "object"
        ? data.loops.indexer
        : undefined;
    if (loopIndexer && !data.indexer) {
      return {
        ...data,
        indexer: {
          lastHeight: loopIndexer.height,
          at: loopIndexer.at,
          added: loopIndexer.added,
          error: loopIndexer.error,
        },
      };
    }
    return data;
  } catch {
    return null;
  }
}

/**
 * Fetches indexed contract events from `GET /events`.
 * Returns `{ events: [], next: null, offline: true }` gracefully if the relayer or event DB is unavailable.
 */
export async function getRelayerEvents(
  params?: RelayerEventsFilter,
): Promise<RelayerEventsResponse> {
  const qs = new URLSearchParams();
  if (params?.address) qs.set("address", params.address);
  if (params?.action) qs.set("action", params.action);
  if (params?.before !== undefined) qs.set("before", String(params.before));
  if (params?.limit !== undefined) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";

  try {
    const res = await fetchWithTimeout(`${baseUrl()}/events${suffix}`, { method: "GET" }, 8_000);
    if (!res.ok) {
      return { events: [], next: null, offline: true };
    }
    const data = (await res.json()) as { events?: RelayerEvent[]; next?: number | null };
    return {
      events: Array.isArray(data.events) ? data.events : [],
      next: data.next ?? null,
      offline: false,
    };
  } catch {
    return { events: [], next: null, offline: true };
  }
}

/** Relays `OpenAccount` + `MsgGrantAllowance` in a single atomic tx. */
export function relayOpenAccount(
  account: string,
  proof: ContractProof,
): Promise<RelayedTxResponse> {
  return postJson<RelayedTxResponse>("/open-account", { account, proof });
}

/** Requests a one-time fee grant repair for an already-opened Noctis account without one. */
export function relayGrantFees(account: string): Promise<RelayedTxResponse> {
  return postJson<RelayedTxResponse>("/grant", { account });
}

/** Relays a private `ShieldWithdraw` payout to an active ME ID wallet without revealing the sender. */
export function relayShieldWithdraw(
  denom: string,
  proof: ContractProof,
  recipient: string,
): Promise<RelayedTxResponse> {
  return postJson<RelayedTxResponse>("/shield-withdraw", { denom, proof, recipient });
}
