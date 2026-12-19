import { CosmWasmClient, SigningCosmWasmClient } from "@cosmjs/cosmwasm-stargate";
import { toUtf8 } from "@cosmjs/encoding";
import { DirectSecp256k1Wallet, type EncodeObject } from "@cosmjs/proto-signing";
import { GasPrice, calculateFee, type StdFee } from "@cosmjs/stargate";
import { TxRaw } from "cosmjs-types/cosmos/tx/v1beta1/tx";
import { MsgExecuteContract } from "cosmjs-types/cosmwasm/wasm/v1/tx";
import { DEPLOYMENT } from "./deployment";
import { grantedFee } from "./fee";
import { formatTusdt } from "./noctis";
import { RelayerError } from "./relayer";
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

export interface TxResult {
  txHash: string;
  height?: number;
  gasUsed?: number;
}

export interface NoctisSignerBundle {
  address: string;
  wallet: DirectSecp256k1Wallet;
  client: SigningCosmWasmClient;
}

const EXECUTE_TYPE_URL = "/cosmwasm.wasm.v1.MsgExecuteContract";
const GAS_MARGIN = 1.3;
const TREE_PAGE_LIMIT = 500;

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

/**
 * Paginates all member commitments in insertion order (`0 .. size - 1`)
 * so the browser can rebuild the exact Semaphore member group.
 */
export async function queryAllMembers(): Promise<string[]> {
  const all: string[] = [];
  let startAfter: number | undefined;
  for (;;) {
    const page = await queryMembers(startAfter, TREE_PAGE_LIMIT);
    all.push(...page);
    if (page.length < TREE_PAGE_LIMIT) return all;
    startAfter = all.length - 1;
  }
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

/**
 * Paginates all note commitments for a denomination in insertion order (`0 .. size - 1`)
 * so the browser can rebuild the exact Semaphore note group.
 */
export async function queryAllNotes(denom: string | bigint): Promise<string[]> {
  const all: string[] = [];
  let startAfter: number | undefined;
  for (;;) {
    const page = await queryNotes(denom, startAfter, TREE_PAGE_LIMIT);
    all.push(...page);
    if (page.length < TREE_PAGE_LIMIT) return all;
    startAfter = all.length - 1;
  }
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

/** Extracts a clean, user-readable message from CosmWasm, Cosmos SDK, Keplr, or Relayer errors. */
export function parseContractError(err: unknown): string {
  if (err instanceof RelayerError) {
    return mapContractCode(err.message) ?? err.message;
  }

  const raw = err instanceof Error ? err.message : String(err);

  if (/Request rejected/i.test(raw)) {
    return "Signature request was rejected in Keplr.";
  }
  if (/fee-grant not found/i.test(raw)) {
    return "No active gas fee grant for this anonymous account. Request a fee grant from the relayer first.";
  }
  if (/account sequence mismatch/i.test(raw)) {
    return "A previous transaction is still confirming. Wait a few seconds and try again.";
  }
  if (/insufficient funds/i.test(raw)) {
    return "Insufficient MEC balance to cover transaction gas fees.";
  }
  if (/does not exist on chain/i.test(raw)) {
    return "Account not found on chain yet. Open your anonymous account or fund this wallet with MEC first.";
  }

  const wasmMatch = /message index: \d+: (.*?): execute wasm contract failed/.exec(raw);
  const extracted = (wasmMatch?.[1] ?? raw).replace(/^Generic error:\s*/i, "").trim();

  return mapContractCode(extracted) ?? extracted.slice(0, 260);
}

function mapContractCode(text: string): string | null {
  let m: RegExpExecArray | null;

  if ((m = /FaucetCooldown: try again in (\d+) seconds/.exec(text))) {
    return `Faucet is on cooldown. Try again in ${m[1]} seconds.`;
  }
  if ((m = /KycTooLow: need level (\d+), have level (\d+)/.exec(text))) {
    return `ME ID KYC level ${m[1]} is required (your wallet has level ${m[2]}).`;
  }
  if (/NoActiveDid/.test(text)) {
    return "An active ME ID (DID) is required for this wallet.";
  }
  if (/AlreadyRegistered/.test(text)) {
    return "This ME ID is already registered in the Noctis member tree.";
  }
  if (/CommitmentUsed/.test(text)) {
    return "This commitment is already registered on chain.";
  }
  if (/AnonymitySetTooSmall: root covers (\d+) leaves, minimum is (\d+)/.exec(text)) {
    const match = /AnonymitySetTooSmall: root covers (\d+) leaves, minimum is (\d+)/.exec(text)!;
    return `Anonymity set is too small (${match[1]} notes in tree, minimum ${match[2]} required before spending).`;
  }
  if ((m = /LimitExceeded: free limit is (\d+)/.exec(text))) {
    return `Credit limit exceeded. Available limit: ${formatTusdt(m[1])} tUSDT.`;
  }
  if ((m = /CashLimitExceeded: free cash limit is (\d+)/.exec(text))) {
    return `Cash borrow limit exceeded. Available cash limit: ${formatTusdt(m[1])} tUSDT.`;
  }
  if ((m = /PoolCashTooLow: free cash is (\d+)/.exec(text))) {
    return `Lender pool free cash is too low (${formatTusdt(m[1])} tUSDT available).`;
  }
  if ((m = /BalanceTooLow: need (\d+), have (\d+)/.exec(text))) {
    return `Insufficient Noctis balance: need ${formatTusdt(m[1])} tUSDT, have ${formatTusdt(m[2])} tUSDT.`;
  }
  if ((m = /AmountTooSmall: minimum is (\d+)/.exec(text))) {
    return `Amount is too small. Minimum principal for this tenor is ${formatTusdt(m[1])} tUSDT.`;
  }
  if (/AccountExists/.test(text)) {
    return "An anonymous Noctis account already exists at this address.";
  }
  if (/AccountHasDid/.test(text)) {
    return "A Noctis account must be a fresh anonymous address without an ME ID.";
  }
  if (/NoAccount/.test(text)) {
    return "No Noctis account found at this address. Open your anonymous account first.";
  }
  if (/AccountBlocked/.test(text)) {
    return "Account is blocked due to an overdue or defaulted plan. Repay defaulted installments to unblock.";
  }
  if (/TierTooLow/.test(text)) {
    return "Cash loans unlock at Tier 1. Complete on-time PayLater payments to upgrade your tier.";
  }
  if (/MerchantNotAllowed/.test(text)) {
    return "Selected merchant is not on the Noctis allowlist.";
  }
  if (/InvalidTenor/.test(text)) {
    return "Unsupported repayment tenor selected.";
  }
  if (/DuplicateOrder/.test(text)) {
    return "This order ID has already been checked out with this merchant.";
  }
  if (/NullifierUsed/.test(text)) {
    return "This zero-knowledge proof or note has already been spent.";
  }
  if (/InvalidProof/.test(text)) {
    return "Zero-knowledge proof verification failed.";
  }
  if (/UnknownRoot/.test(text)) {
    return "Merkle root is outdated. Refresh and regenerate the proof.";
  }
  if (/WrongScope|WrongMessage|WrongDepth/.test(text)) {
    return "Proof parameters do not match the contract expectation.";
  }
  if (/TooManyPlans/.test(text)) {
    return "Maximum of 10 active unpaid plans reached. Pay off a plan first.";
  }
  if (/NothingDue/.test(text)) {
    return "No unpaid installment is currently due on this plan.";
  }
  if (/NotOverdue/.test(text)) {
    return "This account has no installments past the grace period.";
  }
  if (/AutodebitOff/.test(text)) {
    return "Autodebit is turned off for this account.";
  }
  if (/NotEnoughShares/.test(text)) {
    return "You do not hold enough pool shares for this withdrawal.";
  }
  if (/WrongDenomination/.test(text)) {
    return "Notes must use fixed denominations of 1, 10, or 100 tUSDT.";
  }
  if (/InvalidAmount/.test(text)) {
    return "Invalid amount provided.";
  }
  if (/Paused/.test(text)) {
    return "Protocol is currently paused for new credit and deposits.";
  }
  if (/Unauthorized/.test(text)) {
    return "Your wallet is not authorized to perform this action.";
  }
  if (/NoPlan/.test(text)) {
    return "Installment plan not found.";
  }

  return null;
}
