/**
 * Where the person stands with their private account, in the order the app must resolve it:
 * - `no-keplr`: the Keplr extension is missing.
 * - `disconnected`: Keplr is there, but no ME ID wallet is connected.
 * - `checking`: a chain query that decides the next step is still loading.
 * - `new`: the ME ID wallet never registered, so the person must create the private account.
 * - `locked`: the wallet registered, but this browser session has not derived the account keys yet (one signature).
 * - `unopened`: the keys are derived and registered, but the account is not open on chain yet.
 * - `ready`: the private account is open and its keys are in memory.
 */
export type AccountStatus = "no-keplr" | "disconnected" | "checking" | "new" | "locked" | "unopened" | "ready";

/** Inputs of `accountStatus`. `undefined` means the query has no answer yet. */
export interface AccountStatusInput {
  keplrAvailable: boolean;
  meAddress: string | null;
  registered: boolean | undefined;
  noctisAddress: string | null;
  accountOpen: boolean | undefined;
}

/** The one place that decides the account step, so every page shows the same next action. */
export function accountStatus(input: AccountStatusInput): AccountStatus {
  if (input.noctisAddress && input.accountOpen === true) return "ready";
  if (!input.meAddress) return input.keplrAvailable ? "disconnected" : "no-keplr";
  if (input.registered === undefined) return "checking";
  if (!input.registered) return "new";
  if (!input.noctisAddress) return "locked";
  if (input.accountOpen === undefined) return "checking";
  return input.accountOpen ? "ready" : "unopened";
}
