import { fromBech32 } from "@cosmjs/encoding";
import { QueryAllowanceRequest } from "cosmjs-types/cosmos/feegrant/v1beta1/query.js";
import { nextUnpaid, type AccountResponse, type ContractProof, type Plan } from "../../lib/types.ts";
import { contractError, executeMsg, feeGrantMsg, type DeliverTxResponse, type Sender } from "./chain.ts";
import { AppError } from "./http.ts";

const DECIMAL = /^\d{1,78}$/;

/** Checks the request shape once at the trust boundary. The contract still checks the proof itself. */
export function parseProof(value: unknown): ContractProof {
  const p = value as ContractProof;
  const ok =
    p !== null &&
    typeof p === "object" &&
    p.merkle_tree_depth === 20 &&
    [p.merkle_tree_root, p.nullifier, p.message, p.scope].every((x) => typeof x === "string" && DECIMAL.test(x)) &&
    Array.isArray(p.points) &&
    p.points.length === 8 &&
    p.points.every((x) => typeof x === "string" && DECIMAL.test(x));
  if (!ok) throw new AppError("INVALID_INPUT", "proof has the wrong shape");
  return {
    merkle_tree_depth: 20,
    merkle_tree_root: p.merkle_tree_root,
    nullifier: p.nullifier,
    message: p.message,
    scope: p.scope,
    points: p.points,
  };
}

const bech32Prefix = (text: string): string | null => {
  try {
    return fromBech32(text).prefix;
  } catch {
    return null;
  }
};

export function parseAddress(value: unknown): string {
  if (typeof value !== "string" || bech32Prefix(value) !== "me") throw new AppError("INVALID_INPUT", "address is not an me1 address");
  return value;
}

/** The three note sizes in base units: 1, 10 and 100 tUSDT. */
export const NOTE_DENOMS = ["1000000", "10000000", "100000000"] as const;

export function parseDenom(value: unknown): string {
  if (typeof value !== "string" || !(NOTE_DENOMS as readonly string[]).includes(value)) {
    throw new AppError("INVALID_INPUT", "denom must be 1, 10 or 100 tUSDT in base units");
  }
  return value;
}

export interface Contracts {
  noctis: string;
  tusdt: string;
}

/**
 * Relayer funds kept for the relays it pays itself (account opening and withdrawals): 0.5 MEC. Below it the relayer
 * gives no new fee grant, because a grant is an allowance on the relayer balance, not a transfer, and many grants could
 * otherwise leave nothing for withdrawals. The keeper signs with its own key, so grantees can never drain its fees.
 */
export const GRANT_RESERVE_UMEC = 50_000_000n;

async function ensureReserve(relayer: Sender): Promise<void> {
  const { amount } = await relayer.client.getBalance(relayer.address, "umec");
  if (BigInt(amount) < GRANT_RESERVE_UMEC) throw new AppError("BUSY", "The relayer is low on funds for new accounts, try again later");
}

/** Opens the anonymous account and grants it fees in one tx, so a failed proof never gets a grant. */
export async function openAccount(
  relayer: Sender,
  contracts: Contracts,
  account: string,
  proof: ContractProof,
  grantCapUmec: string,
): Promise<DeliverTxResponse> {
  await ensureReserve(relayer);
  return relayer.send(
    [
      executeMsg(relayer.address, contracts.noctis, { open_account: { account, proof } }),
      feeGrantMsg(relayer.address, account, grantCapUmec),
    ],
    "noctis open account",
  );
}

/**
 * Gives the fee grant to a Noctis account that exists on chain without one, for example when someone else landed its
 * OpenAccount first. Only an account that never signed a tx and holds no grant from the relayer qualifies, so each
 * account gets at most one grant: a grant used up means the account signed. A failed grant lookup rejects and sends nothing.
 */
export async function repairGrant(relayer: Sender, contracts: Contracts, account: string, grantCapUmec: string): Promise<DeliverTxResponse> {
  const noctisAccount: unknown = await relayer.client.queryContractSmart(contracts.noctis, { account: { address: account } });
  if (noctisAccount === null) throw new AppError("NOT_FOUND", "No Noctis account at this address");
  const auth = await relayer.client.getAccount(account);
  if (auth && auth.sequence > 0) throw new AppError("CONFLICT", "This account already sent a tx");
  const request = QueryAllowanceRequest.encode({ granter: relayer.address, grantee: account }).finish();
  const granted = await relayer.client["forceGetQueryClient"]()
    .queryAbci("/cosmos.feegrant.v1beta1.Query/Allowance", request)
    .then(
      () => true,
      (err: unknown) => {
        if (err instanceof Error && /fee-grant not found/i.test(err.message)) return false;
        throw err;
      },
    );
  if (granted) throw new AppError("CONFLICT", "This account already has a fee grant");
  await ensureReserve(relayer);
  return relayer.send([feeGrantMsg(relayer.address, account, grantCapUmec)], "noctis grant repair");
}

/** Pays one note to `recipient`. The relayer signs, so the Noctis account never appears in this tx. */
export function shieldWithdraw(
  relayer: Sender,
  contracts: Contracts,
  denom: string,
  proof: ContractProof,
  recipient: string,
): Promise<DeliverTxResponse> {
  return relayer.send([executeMsg(relayer.address, contracts.noctis, { shield_withdraw: { denom, proof, recipient } })], "noctis withdraw");
}

export interface KeeperResult {
  action: "autodebit" | "mark_default";
  account: string;
  plan?: number;
  tx?: string;
  error?: string;
}

/**
 * Accounts with an unpaid installment past due + grace, the same rule as the contract's `MarkDefault`.
 * A plan already in default is skipped: its account is blocked, and a second mark would only fail.
 */
export function overdueAccounts(plans: readonly Plan[], now: number, graceSeconds: number): string[] {
  const out = new Set<string>();
  for (const plan of plans) {
    if (plan.status === "default") continue;
    const due = nextUnpaid(plan);
    if (due && now > due.due + graceSeconds) out.add(plan.account);
  }
  return [...out];
}

export interface AutodebitCandidate {
  account: string;
  plan: number;
  amount: bigint;
}

/**
 * Due installments of accounts that are not about to default, nearest due date first, so a short balance pays the
 * most urgent one. Plans in default are included: paying them is how an autodebit account unblocks.
 */
export function dueInstallments(plans: readonly Plan[], now: number, skip: ReadonlySet<string>): AutodebitCandidate[] {
  return plans
    .flatMap((plan) => {
      const due = nextUnpaid(plan);
      return due && !skip.has(plan.account) && now >= due.due ? [{ due: due.due, c: { account: plan.account, plan: plan.id, amount: BigInt(due.amount) } }] : [];
    })
    .sort((x, y) => x.due - y.due)
    .map((x) => x.c);
}

/**
 * Picks the autodebits that can succeed: autodebit is on and the balance, after earlier picks for the
 * same account, still covers the installment.
 */
export function affordableAutodebits(
  candidates: readonly AutodebitCandidate[],
  accounts: ReadonlyMap<string, AccountResponse | null>,
): AutodebitCandidate[] {
  const left = new Map<string, bigint>();
  return candidates.filter((c) => {
    const acc = accounts.get(c.account);
    if (!acc?.account.autodebit) return false;
    const balance = left.get(c.account) ?? BigInt(acc.account.balance);
    if (balance < c.amount) return false;
    left.set(c.account, balance - c.amount);
    return true;
  });
}

async function openPlans(relayer: Sender, contracts: Contracts): Promise<Plan[]> {
  const plans: Plan[] = [];
  for (let start: number | undefined; ; ) {
    const page: Plan[] = await relayer.client.queryContractSmart(contracts.noctis, { open_plans: { start_after: start, limit: 100 } });
    plans.push(...page);
    if (page.length < 100) return plans;
    start = page[page.length - 1].id;
  }
}

/**
 * One keeper pass over all unpaid plans: marks overdue accounts as default, then runs autodebit on due installments.
 * Time comes from the latest block and the grace period from the contract config, the values the contract checks
 * against; a config without a whole `grace_seconds` stops the pass, so the keeper never runs on a guessed rule. Each
 * failure is recorded with its contract error and skipped, so one bad account never stops the others. The account reads
 * run in parallel. `keeper` signs with its own key, so user relays cannot starve it or drain its fees.
 */
export async function keeperTick(keeper: Sender, contracts: Contracts): Promise<KeeperResult[]> {
  const now = Math.floor(new Date((await keeper.client.getBlock()).header.time).getTime() / 1000);
  const config: { grace_seconds?: unknown } = await keeper.client.queryContractSmart(contracts.noctis, { config: {} });
  const graceSeconds = config.grace_seconds;
  if (typeof graceSeconds !== "number" || !Number.isSafeInteger(graceSeconds)) throw new Error("The contract config has no whole grace_seconds");
  const plans = await openPlans(keeper, contracts);
  const results: KeeperResult[] = [];
  const run = async (r: KeeperResult, msg: unknown) => {
    try {
      r.tx = (await keeper.send([executeMsg(keeper.address, contracts.noctis, msg)], "noctis keeper")).transactionHash;
    } catch (e) {
      r.error = contractError(e);
    }
    results.push(r);
  };
  const overdue = overdueAccounts(plans, now, graceSeconds);
  for (const account of overdue) {
    await run({ action: "mark_default", account }, { mark_default: { account } });
  }
  const candidates = dueInstallments(plans, now, new Set(overdue));
  const accounts = new Map<string, AccountResponse | null>(
    await Promise.all(
      [...new Set(candidates.map((c) => c.account))].map(
        async (account) => [account, await keeper.client.queryContractSmart(contracts.noctis, { account: { address: account } })] as const,
      ),
    ),
  );
  for (const c of affordableAutodebits(candidates, accounts)) {
    await run({ action: "autodebit", account: c.account, plan: c.plan }, { autodebit: { account: c.account, plan_id: c.plan } });
  }
  return results;
}
