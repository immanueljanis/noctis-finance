import { SigningCosmWasmClient, type ExecuteResult } from "@cosmjs/cosmwasm-stargate";
import { toUtf8 } from "@cosmjs/encoding";
import { DirectSecp256k1HdWallet, DirectSecp256k1Wallet, makeCosmoshubPath, type EncodeObject } from "@cosmjs/proto-signing";
import { GasPrice, calculateFee, type DeliverTxResponse, type StdFee } from "@cosmjs/stargate";
import { MsgExecuteContract } from "cosmjs-types/cosmwasm/wasm/v1/tx.js";
import { AllowedMsgAllowance, BasicAllowance } from "cosmjs-types/cosmos/feegrant/v1beta1/feegrant.js";
import { MsgGrantAllowance } from "cosmjs-types/cosmos/feegrant/v1beta1/tx.js";
import { AppError } from "./http.ts";

export const GAS_MARGIN = 1.3;
export const EXECUTE_TYPE_URL = "/cosmwasm.wasm.v1.MsgExecuteContract";

/** Signed txs that may wait for the signer at once. One tx takes about one block, so 8 is a wait of under a minute. */
export const MAX_PENDING_TXS = 8;

/**
 * A FIFO queue that runs one job at a time. Past `maxPending` waiting or running jobs it rejects at once with BUSY,
 * so a flood cannot grow the wait without bound. A failed job does not stop the jobs after it.
 */
export function serialQueue(maxPending: number) {
  let tail: Promise<unknown> = Promise.resolve();
  let pending = 0;
  return <T>(job: () => Promise<T>): Promise<T> => {
    if (pending >= maxPending) return Promise.reject(new AppError("BUSY", "The relayer is busy, try again in a minute"));
    pending++;
    const next = tail.then(job, job).finally(() => pending--);
    tail = next.catch(() => undefined);
    return next;
  };
}

/**
 * A signer that simulates, signs and broadcasts one tx at a time. The simulate must run inside the queue: the node
 * simulates against its mempool state, so while an earlier tx of this signer waits for its block, a simulate with the
 * committed sequence fails with "account sequence mismatch". Running it after the earlier tx landed also rejects a
 * duplicate request for free, before any fee is spent. The keeper has its own Sender and queue.
 */
export interface Sender {
  address: string;
  client: SigningCosmWasmClient;
  send(msgs: EncodeObject[], memo?: string, granter?: string): Promise<DeliverTxResponse>;
  simulate(msgs: EncodeObject[]): Promise<number>;
}

export async function senderFromMnemonic(mnemonic: string, rpc: string, gasPrice: string): Promise<Sender> {
  const wallet = await DirectSecp256k1HdWallet.fromMnemonic(mnemonic, { prefix: "me" });
  return senderFromWallet(wallet, rpc, gasPrice);
}

/**
 * The relayer (HD index 0) and the keeper (HD index 1) from one mnemonic, each with its own queue. Separate keys, so
 * fee grantees and relay traffic can never spend the keeper's fees or hold up its txs.
 */
export async function serviceSenders(mnemonic: string, rpc: string, gasPrice: string): Promise<{ relayer: Sender; keeper: Sender }> {
  const wallet = await DirectSecp256k1HdWallet.fromMnemonic(mnemonic, { prefix: "me", hdPaths: [makeCosmoshubPath(0), makeCosmoshubPath(1)] });
  const [relayer, keeper] = await wallet.getAccounts();
  const client = await SigningCosmWasmClient.connectWithSigner(rpc, wallet);
  const price = GasPrice.fromString(gasPrice);
  return { relayer: makeSender(relayer.address, client, price), keeper: makeSender(keeper.address, client, price) };
}

/**
 * Stops the start when RELAYER_MNEMONIC does not give the relayer and keeper that the deployment names. The web takes
 * the fee granter from the deployment, so a mismatch would leave every fee-granted tx without a grant.
 */
export function checkSigners(deployment: { relayer: string; keeper: string }, relayer: string, keeper: string): void {
  if (relayer !== deployment.relayer) throw new Error(`RELAYER_MNEMONIC gives relayer ${relayer}, but the deployment names ${deployment.relayer}`);
  if (keeper !== deployment.keeper) throw new Error(`RELAYER_MNEMONIC gives keeper ${keeper}, but the deployment names ${deployment.keeper}`);
}

export async function senderFromKey(key: Uint8Array, rpc: string, gasPrice: string): Promise<Sender> {
  return senderFromWallet(await DirectSecp256k1Wallet.fromKey(key, "me"), rpc, gasPrice);
}

async function senderFromWallet(
  wallet: DirectSecp256k1HdWallet | DirectSecp256k1Wallet,
  rpc: string,
  gasPrice: string,
): Promise<Sender> {
  const [{ address }] = await wallet.getAccounts();
  return makeSender(address, await SigningCosmWasmClient.connectWithSigner(rpc, wallet), GasPrice.fromString(gasPrice));
}

/** The queued signer over a connected client. Split from the wallet setup so tests can pass a fake client. */
export function makeSender(address: string, client: SigningCosmWasmClient, price: GasPrice): Sender {
  const queue = serialQueue(MAX_PENDING_TXS);
  const simulate = (msgs: EncodeObject[]) => client.simulate(address, msgs, "");
  const send = (msgs: EncodeObject[], memo = "", granter?: string) =>
    queue(async () => {
      const gas = await simulate(msgs);
      const fee: StdFee = { ...calculateFee(Math.ceil(gas * GAS_MARGIN), price), ...(granter ? { granter } : {}) };
      const res = await client.signAndBroadcast(address, msgs, fee, memo);
      if (res.code !== 0) throw new Error(`tx ${res.transactionHash} failed: ${res.rawLog}`);
      return res;
    });
  return { address, client, send, simulate };
}

/** A `MsgExecuteContract` with no funds. */
export function executeMsg(sender: string, contract: string, msg: unknown): EncodeObject {
  return {
    typeUrl: EXECUTE_TYPE_URL,
    value: MsgExecuteContract.fromPartial({ sender, contract, msg: toUtf8(JSON.stringify(msg)), funds: [] }),
  };
}

/**
 * Lets `grantee` pay contract-execute fees from `granter`, up to `capUmec` in total.
 * The chain creates the grantee account if it does not exist, so a fresh Noctis account can sign at once.
 */
export function feeGrantMsg(granter: string, grantee: string, capUmec: string): EncodeObject {
  const basic = BasicAllowance.fromPartial({ spendLimit: [{ denom: "umec", amount: capUmec }] });
  const allowed = AllowedMsgAllowance.fromPartial({
    allowance: { typeUrl: "/cosmos.feegrant.v1beta1.BasicAllowance", value: BasicAllowance.encode(basic).finish() },
    allowedMessages: [EXECUTE_TYPE_URL],
  });
  return {
    typeUrl: "/cosmos.feegrant.v1beta1.MsgGrantAllowance",
    value: MsgGrantAllowance.fromPartial({
      granter,
      grantee,
      allowance: { typeUrl: "/cosmos.feegrant.v1beta1.AllowedMsgAllowance", value: AllowedMsgAllowance.encode(allowed).finish() },
    }),
  };
}

/** The contract error text inside a failed simulate or broadcast, without the SDK wrapping. */
export function contractError(e: unknown): string {
  const text = e instanceof Error ? e.message : String(e);
  const m = /message index: \d+: (.*?): execute wasm contract failed/.exec(text);
  return (m?.[1] ?? text).replace(/^Generic error: /, "").slice(0, 300);
}

export type { DeliverTxResponse, EncodeObject, ExecuteResult };
