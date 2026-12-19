import { CosmWasmClient, SigningCosmWasmClient } from "@cosmjs/cosmwasm-stargate";
import { toUtf8 } from "@cosmjs/encoding";
import { DirectSecp256k1Wallet, type EncodeObject } from "@cosmjs/proto-signing";
import { GasPrice, calculateFee, type StdFee } from "@cosmjs/stargate";
import { TxRaw } from "cosmjs-types/cosmos/tx/v1beta1/tx";
import { MsgExecuteContract } from "cosmjs-types/cosmwasm/wasm/v1/tx";
import { DEPLOYMENT } from "./deployment";
import { grantedFee } from "./fee";
import { snapshotTree, type TreeSnapshot } from "./tree";
import type {
  AccountResponse,
  Plan,
  PoolResponse,
  PositionResponse,
  StatsResponse,
  TreeResponse,
} from "./types";

export interface TenorFee {
  tenor: number;
  bps_per_month: number;
}

export interface NoteScope {
  denom: string;
  scope: string;
}

export interface ConfigResponse {
  admin: string;
  treasury: string;
  tusdt: string;
  min_kyc_level: number;
  month_seconds: number;
  grace_seconds: number;
  limits: string[];
  cash_limit_bps: number;
  paylater_fees: TenorFee[];
  cash_fee_bps_per_month: number;
  merchant_fee_bps: number;
  lender_share_bps: number;
  account_scope: string;
  note_scopes: NoteScope[];
  root_history: number;
  min_installment: string;
  min_member_set: number;
  min_note_set: number;
}

export interface MerchantResponse {
  address: string;
  name: string;
}

/** `alreadyDone` marks a retry whose earlier tx landed with a lost answer; then `txHash` is empty. */
export interface TxResult {
  txHash: string;
  height?: number;
  gasUsed?: number;
  alreadyDone?: boolean;
}

export interface NoctisSignerBundle {
  address: string;
  wallet: DirectSecp256k1Wallet;
  client: SigningCosmWasmClient;
}

const EXECUTE_TYPE_URL = "/cosmwasm.wasm.v1.MsgExecuteContract";
const GAS_MARGIN = 1.3;

let readClientPromise: Promise<CosmWasmClient> | null = null;

/** Returns the singleton read-only `CosmWasmClient`, reconnecting automatically if needed. */
export async function getReadClient(): Promise<CosmWasmClient> {
  if (!readClientPromise) {
    readClientPromise = CosmWasmClient.connect(DEPLOYMENT.rpc).catch((err) => {
      readClientPromise = null;
      throw err;
    });
  }
  return readClientPromise;
}

/** Resets the cached read-only client so the next query establishes a fresh RPC connection. */
export function resetReadClient(): void {
  if (readClientPromise) {
    readClientPromise.then((c) => c.disconnect()).catch(() => undefined);
    readClientPromise = null;
  }
}

function isTransportError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /fetch failed|network|ECONN|ETIMEDOUT|socket|timeout|Failed to fetch|Load failed/i.test(msg);
}

async function withReadClient<T>(fn: (client: CosmWasmClient) => Promise<T>): Promise<T> {
  try {
    const client = await getReadClient();
    return await fn(client);
  } catch (err) {
    if (!isTransportError(err)) throw err;
    resetReadClient();
    const client = await getReadClient();
    return await fn(client);
  }
}

function queryNoctis<T>(msg: Record<string, unknown>): Promise<T> {
  return withReadClient((client) =>
    client.queryContractSmart(DEPLOYMENT.contracts.noctis, msg) as Promise<T>,
  );
}

export function queryConfig(): Promise<ConfigResponse> {
  return queryNoctis<ConfigResponse>({ config: {} });
}

export function queryStats(): Promise<StatsResponse> {
  return queryNoctis<StatsResponse>({ stats: {} });
}

export function queryPool(): Promise<PoolResponse> {
  return queryNoctis<PoolResponse>({ pool: {} });
}

export function queryPosition(address: string): Promise<PositionResponse> {
  return queryNoctis<PositionResponse>({ position: { address } });
}

export function queryMerchants(): Promise<MerchantResponse[]> {
  return queryNoctis<MerchantResponse[]>({ merchants: {} });
}

export function queryAccount(address: string): Promise<AccountResponse | null> {
  return queryNoctis<AccountResponse | null>({ account: { address } });
}

export function queryPlans(
  account: string,
  startAfter?: number,
  limit?: number,
): Promise<Plan[]> {
  return queryNoctis<Plan[]>({
    plans: {
      account,
      ...(startAfter !== undefined ? { start_after: startAfter } : {}),
      ...(limit !== undefined ? { limit } : {}),
    },
  });
}

export function queryPlan(id: number): Promise<Plan> {
  return queryNoctis<Plan>({ plan: { id } });
}

export function queryOrder(merchant: string, orderId: string): Promise<Plan | null> {
  return queryNoctis<Plan | null>({ order: { merchant, order_id: orderId } });
}

export function queryOpenPlans(
  startAfter?: number,
  limit?: number,
): Promise<Plan[]> {
  return queryNoctis<Plan[]>({
    open_plans: {
      ...(startAfter !== undefined ? { start_after: startAfter } : {}),
      ...(limit !== undefined ? { limit } : {}),
    },
  });
}

export function queryMemberTree(): Promise<TreeResponse> {
  return queryNoctis<TreeResponse>({ member_tree: {} });
}

export function queryMembers(
  startAfter?: number,
  limit?: number,
): Promise<string[]> {
  return queryNoctis<string[]>({
    members: {
      ...(startAfter !== undefined ? { start_after: startAfter } : {}),
      ...(limit !== undefined ? { limit } : {}),
    },
  });
}

/** The member tree root with exactly the member commitments it covers, to rebuild the Semaphore group. */
export function readMemberTree(): Promise<TreeSnapshot> {
  return snapshotTree(queryMemberTree, queryMembers);
}

export function queryNoteTree(denom: string | bigint): Promise<TreeResponse> {
  return queryNoctis<TreeResponse>({ note_tree: { denom: denom.toString() } });
}

export function queryNotes(
  denom: string | bigint,
  startAfter?: number,
  limit?: number,
): Promise<string[]> {
  return queryNoctis<string[]>({
    notes: {
      denom: denom.toString(),
      ...(startAfter !== undefined ? { start_after: startAfter } : {}),
      ...(limit !== undefined ? { limit } : {}),
    },
  });
}

/** Every note commitment of `denom` in insertion order, read up to the tree size. */
export async function queryAllNotes(denom: string | bigint): Promise<string[]> {
  return (await readNoteTree(denom)).leaves;
}

/** The note tree root of `denom` with exactly the note commitments it covers, to rebuild the Semaphore group. */
export function readNoteTree(denom: string | bigint): Promise<TreeSnapshot> {
  return snapshotTree(
    () => queryNoteTree(denom),
    (startAfter, limit) => queryNotes(denom, startAfter, limit),
  );
}

export function queryIsRegistered(address: string): Promise<boolean> {
  return queryNoctis<boolean>({ is_registered: { address } });
}

export function queryNullifierUsed(nullifier: string | bigint): Promise<boolean> {
  return queryNoctis<boolean>({ nullifier_used: { nullifier: nullifier.toString() } });
}

export async function queryTusdtBalance(address: string): Promise<string> {
  const res = await withReadClient(
    (client) =>
      client.queryContractSmart(DEPLOYMENT.contracts.tusdt, {
        balance: { address },
      }) as Promise<{ balance: string }>,
  );
  return res.balance;
}

export async function queryMecBalance(address: string): Promise<string> {
  const coin = await withReadClient((client) => client.getBalance(address, "umec"));
  return coin.amount;
}

/** Creates a signing CosmWasm client for a derived anonymous Noctis account key. */
export async function createNoctisSigner(
  accountKey: Uint8Array,
): Promise<NoctisSignerBundle> {
  const wallet = await DirectSecp256k1Wallet.fromKey(accountKey, "me");
  const [{ address }] = await wallet.getAccounts();
  const client = await SigningCosmWasmClient.connectWithSigner(
    DEPLOYMENT.rpc,
    wallet,
    { gasPrice: GasPrice.fromString(DEPLOYMENT.gasPrice) },
  );
  return { address, wallet, client };
}

/** Builds a `MsgExecuteContract` `EncodeObject` with zero native funds. */
export function buildExecuteMsg(
  sender: string,
  contract: string,
  msg: Record<string, unknown>,
): EncodeObject {
  return {
    typeUrl: EXECUTE_TYPE_URL,
    value: MsgExecuteContract.fromPartial({
      sender,
      contract,
      msg: toUtf8(JSON.stringify(msg)),
      funds: [],
    }),
  };
}

/** `beforeBroadcast` runs after the signature and before the tx leaves the browser. */
export interface TxOptions {
  memo?: string;
  beforeBroadcast?: () => void;
}

async function signAndBroadcast(
  client: SigningCosmWasmClient,
  sender: string,
  contract: string,
  msg: Record<string, unknown>,
  feeFor: (gas: number) => StdFee,
  opts: TxOptions,
): Promise<TxResult> {
  const memo = opts.memo ?? "";
  const encodeMsg = buildExecuteMsg(sender, contract, msg);
  const simGas = await client.simulate(sender, [encodeMsg], memo);
  const signed = await client.sign(sender, [encodeMsg], feeFor(simGas * GAS_MARGIN), memo);
  opts.beforeBroadcast?.();
  const res = await client.broadcastTx(TxRaw.encode(signed).finish());
  if (res.code !== 0) {
    throw new Error(res.rawLog || `Transaction ${res.transactionHash} failed with code ${res.code}`);
  }
  return {
    txHash: res.transactionHash,
    height: res.height,
    gasUsed: Number(res.gasUsed),
  };
}

/** Executes a contract message from the ME ID wallet, which pays its own fee: simulate, sign, then broadcast. */
export function executeContract(
  client: SigningCosmWasmClient,
  sender: string,
  contract: string,
  msg: Record<string, unknown>,
  opts: TxOptions = {},
): Promise<TxResult> {
  const feeFor = (gas: number) => calculateFee(Math.ceil(gas), GasPrice.fromString(DEPLOYMENT.gasPrice));
  return signAndBroadcast(client, sender, contract, msg, feeFor, opts);
}

/**
 * Executes a contract message from the Noctis account. The fee always names this deployment's relayer
 * as granter, never the account itself, so a tx works while the backend is down.
 */
export function executeAsNoctis(
  client: SigningCosmWasmClient,
  sender: string,
  contract: string,
  msg: Record<string, unknown>,
  opts: TxOptions = {},
): Promise<TxResult> {
  const feeFor = (gas: number) => grantedFee(gas, DEPLOYMENT.gasPrice, DEPLOYMENT.relayer);
  return signAndBroadcast(client, sender, contract, msg, feeFor, opts);
}

export { parseContractError } from "./errors";
