import { formatTusdt } from "./noctis.ts";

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

/**
 * A tx that changed nothing on chain: the node refused it at CheckTx, or it failed in its block. Its effects,
 * such as new note commitments, never happened, so anything saved for it can go.
 */
export class TxNotApplied extends Error {
  constructor(message: string) {
    super(message);
    this.name = "TxNotApplied";
  }
}

/** What a spend or an account open returns when an earlier tx, whose answer was lost, already did the work. */
export const ALREADY_DONE = { txHash: "", alreadyDone: true } as const;

/**
 * Runs `attempt`. A lost answer (timeout, restart) can hide a tx that landed, and its retry then fails with
 * NullifierUsed, AccountExists or DuplicateOrder. On those errors only, `confirm` reads the chain: when it shows the work done,
 * this returns ALREADY_DONE; otherwise the original error stands.
 */
export async function unlessAlreadyDone<T>(
  attempt: () => Promise<T>,
  confirm: () => Promise<boolean>,
): Promise<T | typeof ALREADY_DONE> {
  try {
    return await attempt();
  } catch (err) {
    const text = err instanceof Error ? err.message : String(err);
    if (/NullifierUsed|AccountExists|DuplicateOrder/.test(text) && (await confirm().catch(() => false))) return ALREADY_DONE;
    throw err;
  }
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
    return "Noctis does not pay gas for this private account: its gas allowance is used up or was never set.";
  }
  const sent = /Transaction with ID (\w+) was submitted but was not yet found on the chain/.exec(raw);
  if (sent) {
    return `The tx ${sent[1]} was sent but is not in a block yet. Check your balance and plans before you try again.`;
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
    return "This ME ID wallet already has a private account. Unlock it instead.";
  }
  if (/CommitmentUsed/.test(text)) {
    return "These private keys are already registered.";
  }
  if ((m = /AnonymitySetTooSmall: root covers (\d+) leaves, minimum is (\d+)/.exec(text))) {
    return `Not enough people in the privacy pool yet: ${m[1]} of ${m[2]}. Try again later.`;
  }
  if (/NotAFieldElement/.test(text)) {
    return "The privacy proof is not valid. Try again.";
  }
  if (/WrongToken/.test(text)) {
    return "The contract accepts only tUSDT.";
  }
  if (/TreeFull/.test(text)) {
    return "The privacy pool is full. It cannot take more people or transfers.";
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
    return `Your private account balance is too low: need ${formatTusdt(m[1])} tUSDT, have ${formatTusdt(m[2])} tUSDT.`;
  }
  if ((m = /AmountTooSmall: minimum is (\d+)/.exec(text))) {
    return `Amount is too small. Minimum principal for this tenor is ${formatTusdt(m[1])} tUSDT.`;
  }
  if (/AccountExists/.test(text)) {
    return "Your private account is already open.";
  }
  if (/AccountHasDid/.test(text)) {
    return "A private account must be a new address with no ME ID.";
  }
  if (/NoAccount/.test(text)) {
    return "No private account found. Set up your private account first.";
  }
  if (/AccountBlocked/.test(text)) {
    return "A missed payment blocks your account. Pay it on My Plans to unblock it.";
  }
  if (/TierTooLow/.test(text)) {
    return "Cash loans unlock after you make Pay Later payments on time.";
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
    return "This was already used. Refresh the page.";
  }
  if (/InvalidProof/.test(text)) {
    return "The privacy proof did not verify. Try again.";
  }
  if (/UnknownRoot/.test(text)) {
    return "The privacy pool changed while your browser built the proof. Try again.";
  }
  if (/WrongScope|WrongMessage|WrongDepth/.test(text)) {
    return "The privacy proof does not match this action. Try again.";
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
