import type { SigningCosmWasmClient } from "@cosmjs/cosmwasm-stargate";
import { sha256 } from "@cosmjs/crypto";
import { toHex, toUtf8 } from "@cosmjs/encoding";
import type { EncodeObject } from "@cosmjs/proto-signing";
import { BroadcastTxError, type StdFee } from "@cosmjs/stargate";
import { TxRaw } from "cosmjs-types/cosmos/tx/v1beta1/tx.js";
import { MsgExecuteContract } from "cosmjs-types/cosmwasm/wasm/v1/tx.js";
import { TxNotApplied } from "./errors.ts";

const EXECUTE_TYPE_URL = "/cosmwasm.wasm.v1.MsgExecuteContract";
const GAS_MARGIN = 1.3;

/** `alreadyDone` marks a retry whose earlier tx landed with a lost answer; then `txHash` is empty. */
export interface TxResult {
  txHash: string;
  height?: number;
  gasUsed?: number;
  alreadyDone?: boolean;
}

/** The client calls a broadcast needs, so a test can stand in for the chain. */
export type BroadcastClient = Pick<SigningCosmWasmClient, "simulate" | "sign" | "broadcastTx">;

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

/** `beforeBroadcast` runs after the signature and before the tx leaves the browser, with the hash the tx will have. */
export interface TxOptions {
  memo?: string;
  beforeBroadcast?: (txHash: string) => void;
}

/**
 * Simulates, signs, hands the tx hash to `beforeBroadcast`, then broadcasts. A refusal at CheckTx or a failure in
 * the block throws TxNotApplied, because such a tx changed nothing; a timeout keeps its own error, because it may land.
 */
export async function signAndBroadcast(
  client: BroadcastClient,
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
  const txBytes = TxRaw.encode(signed).finish();
  opts.beforeBroadcast?.(toHex(sha256(txBytes)).toUpperCase());
  const res = await client.broadcastTx(txBytes).catch((err: unknown) => {
    throw err instanceof BroadcastTxError ? new TxNotApplied(err.message) : err;
  });
  if (res.code !== 0) {
    throw new TxNotApplied(res.rawLog || `Transaction ${res.transactionHash} failed with code ${res.code}`);
  }
  return {
    txHash: res.transactionHash,
    height: res.height,
    gasUsed: Number(res.gasUsed),
  };
}
