import assert from "node:assert/strict";
import { test } from "node:test";
import { fromUtf8 } from "@cosmjs/encoding";
import type { MsgExecuteContract } from "cosmjs-types/cosmwasm/wasm/v1/tx.js";
import { AllowedMsgAllowance, BasicAllowance } from "cosmjs-types/cosmos/feegrant/v1beta1/feegrant.js";
import { MsgGrantAllowance } from "cosmjs-types/cosmos/feegrant/v1beta1/tx.js";
import type { AccountResponse, ContractProof, Plan } from "../../lib/types.ts";
import {
  affordableAutodebits,
  dueInstallments,
  overdueAccounts,
  parseAddress,
  parseProof,
  GRANT_RESERVE_UMEC,
  keeperTick,
  openAccount,
  repairGrant,
} from "./actions.ts";
import { EXECUTE_TYPE_URL, contractError, feeGrantMsg, type EncodeObject, type Sender } from "./chain.ts";

const ME = "me1gp4cmfzpz0muukacuul96fypeam9fam7awyzj9";

const proof = (over: Partial<ContractProof> = {}): ContractProof => ({
  merkle_tree_depth: 20,
  merkle_tree_root: "123",
  nullifier: "456",
  message: "789",
  scope: "1011",
  points: ["1", "2", "3", "4", "5", "6", "7", "8"],
  ...over,
});

const plan = (id: number, account: string, dues: [number, string, boolean][]): Plan => ({
  id,
  account,
  kind: "paylater",
  merchant: null,
  order_id: null,
  principal: "0",
  fee: "0",
  tenor: dues.length,
  start: 0,
  status: "open",
  installments: dues.map(([due, amount, paid]) => ({
    due,
    amount,
    principal_part: amount,
    fee_part: "0",
    paid_at: paid ? due : null,
    on_time: paid ? true : null,
  })),
});

const acc = (balance: string, autodebit: boolean): AccountResponse =>
  ({ account: { balance, autodebit } } as unknown as AccountResponse);

test("parseProof accepts a depth-20 proof with 8 decimal points", () => {
  assert.deepEqual(parseProof(proof()), proof());
});

test("parseProof rejects the wrong depth, point count, non-decimal values and extra fields", () => {
  assert.throws(() => parseProof(proof({ merkle_tree_depth: 16 })), { code: "INVALID_INPUT" });
  assert.throws(() => parseProof(proof({ points: ["1", "2"] })), { code: "INVALID_INPUT" });
  assert.throws(() => parseProof(proof({ nullifier: "0x12" })), { code: "INVALID_INPUT" });
  assert.throws(() => parseProof(proof({ scope: 5 as unknown as string })), { code: "INVALID_INPUT" });
  assert.throws(() => parseProof(null), { code: "INVALID_INPUT" });
  const withExtra = { ...proof(), evil: "x" };
  assert.equal("evil" in parseProof(withExtra), false);
});

test("parseAddress keeps me1 addresses and rejects others", () => {
  assert.equal(parseAddress(ME), ME);
  assert.throws(() => parseAddress("cosmos1gp4cmfzpz0muukacuul96fypeam9fam7jvxk6d"), { code: "INVALID_INPUT" });
  assert.throws(() => parseAddress("me1notbech32"), { code: "INVALID_INPUT" });
  assert.throws(() => parseAddress(42), { code: "INVALID_INPUT" });
});

test("overdueAccounts uses the contract rule now > due + grace and ignores paid installments", () => {
  const plans = [plan(1, "a", [[100, "5", false]]), plan(2, "b", [[50, "5", true], [170, "5", false]])];
  assert.deepEqual(overdueAccounts(plans, 220, 120), []);
  assert.deepEqual(overdueAccounts(plans, 221, 120), ["a"]);
  assert.deepEqual(overdueAccounts(plans, 291, 120), ["a", "b"]);
});

test("dueInstallments takes the next unpaid installment once due and skips accounts about to default", () => {
  const plans = [plan(1, "a", [[100, "5", false], [220, "5", false]]), plan(2, "b", [[150, "7", false]])];
  assert.deepEqual(dueInstallments(plans, 99, new Set()), []);
  assert.deepEqual(dueInstallments(plans, 150, new Set()), [
    { account: "a", plan: 1, amount: 5n },
    { account: "b", plan: 2, amount: 7n },
  ]);
  assert.deepEqual(dueInstallments(plans, 150, new Set(["a"])), [{ account: "b", plan: 2, amount: 7n }]);
});

test("affordableAutodebits needs autodebit on and keeps a running balance per account", () => {
  const candidates = [
    { account: "a", plan: 1, amount: 5n },
    { account: "a", plan: 2, amount: 5n },
    { account: "b", plan: 3, amount: 1n },
    { account: "c", plan: 4, amount: 1n },
  ];
  const accounts = new Map([
    ["a", acc("8", true)],
    ["b", acc("100", false)],
    ["c", null],
  ]);
  assert.deepEqual(affordableAutodebits(candidates, accounts), [{ account: "a", plan: 1, amount: 5n }]);
});

test("contractError extracts the contract message from a chain error", () => {
  const raw =
    "Query failed with (6): rpc error: code = Unknown desc = failed to execute message; message index: 0: LimitExceeded: free limit is 5000000: execute wasm contract failed [CosmWasm/wasmd@v0.43.0/x/wasm/keeper/keeper.go:395] With gas wanted";
  assert.equal(contractError(new Error(raw)), "LimitExceeded: free limit is 5000000");
  assert.equal(contractError(new Error("socket hang up")), "socket hang up");
});

test("feeGrantMsg limits the grant to contract execute with a spend cap", () => {
  const msg = feeGrantMsg(ME, "me1grantee", "5000000");
  assert.equal(msg.typeUrl, "/cosmos.feegrant.v1beta1.MsgGrantAllowance");
  const grant = msg.value as MsgGrantAllowance;
  assert.equal(grant.allowance?.typeUrl, "/cosmos.feegrant.v1beta1.AllowedMsgAllowance");
  const allowed = AllowedMsgAllowance.decode(grant.allowance!.value);
  assert.deepEqual(allowed.allowedMessages, [EXECUTE_TYPE_URL]);
  const basic = BasicAllowance.decode(allowed.allowance!.value);
  assert.deepEqual(basic.spendLimit, [{ denom: "umec", amount: "5000000" }]);
  assert.equal(basic.expiration, undefined);
});

test("the keeper skips plans already in default for MarkDefault, but autodebits them so the account can unblock", () => {
  const defaulted: Plan = { ...plan(3, "c", [[100, "5", false]]), status: "default" };
  assert.deepEqual(overdueAccounts([defaulted], 999, 120), []);
  assert.deepEqual(dueInstallments([defaulted], 999, new Set()), [{ account: "c", plan: 3, amount: 5n }]);
});

test("dueInstallments puts the nearest due date first", () => {
  const plans = [plan(1, "a", [[200, "5", false]]), plan(2, "b", [[100, "7", false]]), plan(3, "c", [[150, "1", false]])];
  assert.deepEqual(dueInstallments(plans, 300, new Set()).map((c) => c.plan), [2, 3, 1]);
});

const CONTRACTS = { noctis: "me18lv6rzq34dq068cwvdxhpv5j86w5zqdlpz75wsje3dsf8hajlfss3tcfkc", tusdt: "me1tusdt" };
const GRANTEE = "me1q9lsa3nkdt0y79zdr370t8zp3sm4zc357z9fwk";
const GRANT_TYPE = "/cosmos.feegrant.v1beta1.MsgGrantAllowance";

interface FakeChain {
  balance?: bigint;
  noctisAccount?: unknown;
  sequence?: number | null;
  allowance?: "none" | "exists" | "fails";
}

function fakeRelayer(chain: FakeChain = {}) {
  const sent: EncodeObject[][] = [];
  const client = {
    getBalance: async () => ({ denom: "umec", amount: String(chain.balance ?? 10n ** 9n) }),
    queryContractSmart: async () => chain.noctisAccount ?? null,
    getAccount: async () => (chain.sequence === null || chain.sequence === undefined ? null : { sequence: chain.sequence }),
    forceGetQueryClient: () => ({
      queryAbci: async () => {
        if (chain.allowance === "exists") return { value: new Uint8Array([1]) };
        if (chain.allowance === "fails") throw new Error("connect ECONNREFUSED");
        throw new Error("rpc error: code = NotFound desc = fee-grant not found: key not found");
      },
    }),
  };
  const relayer = {
    address: ME,
    client,
    simulate: async () => 1,
    send: async (msgs: EncodeObject[]) => {
      sent.push(msgs);
      return { transactionHash: "T", height: 1, gasUsed: 1n, code: 0 };
    },
  } as unknown as Sender;
  return { relayer, sent };
}

test("openAccount sends the open and the fee grant in one tx", async () => {
  const { relayer, sent } = fakeRelayer();
  await openAccount(relayer, CONTRACTS, GRANTEE, proof(), "5000000");
  assert.deepEqual(sent.map((tx) => tx.map((m) => m.typeUrl)), [[EXECUTE_TYPE_URL, GRANT_TYPE]]);
});

test("openAccount refuses a new grant when the relayer balance is under the keeper reserve", async () => {
  const { relayer, sent } = fakeRelayer({ balance: GRANT_RESERVE_UMEC - 1n });
  await assert.rejects(openAccount(relayer, CONTRACTS, GRANTEE, proof(), "5000000"), { code: "BUSY" });
  assert.equal(sent.length, 0);
});

test("repairGrant grants only a Noctis account that never signed and has no grant", async () => {
  const ok = fakeRelayer({ noctisAccount: { account: {} }, sequence: null, allowance: "none" });
  await repairGrant(ok.relayer, CONTRACTS, GRANTEE, "5000000");
  assert.deepEqual(ok.sent.map((tx) => tx.map((m) => m.typeUrl)), [[GRANT_TYPE]]);

  const cases: [FakeChain, string][] = [
    [{ noctisAccount: null }, "NOT_FOUND"],
    [{ noctisAccount: { account: {} }, sequence: 3, allowance: "none" }, "CONFLICT"],
    [{ noctisAccount: { account: {} }, sequence: 0, allowance: "exists" }, "CONFLICT"],
    [{ noctisAccount: { account: {} }, sequence: 0, allowance: "none", balance: 1n }, "BUSY"],
  ];
  for (const [chain, code] of cases) {
    const f = fakeRelayer(chain);
    await assert.rejects(repairGrant(f.relayer, CONTRACTS, GRANTEE, "5000000"), { code });
    assert.equal(f.sent.length, 0);
  }
  const broken = fakeRelayer({ noctisAccount: { account: {} }, sequence: 0, allowance: "fails" });
  await assert.rejects(repairGrant(broken.relayer, CONTRACTS, GRANTEE, "5000000"), /ECONNREFUSED/);
  assert.equal(broken.sent.length, 0);
});

function fakeKeeper(plans: Plan[], accounts: Record<string, AccountResponse>, config: unknown = { grace_seconds: 120 }) {
  const sent: Record<string, { account: string; plan_id?: number }>[] = [];
  const client = {
    getBlock: async () => ({ header: { time: new Date(1_000_000).toISOString() } }),
    queryContractSmart: async (_contract: string, q: Record<string, { address?: string }>) => {
      if ("config" in q) return config;
      if ("open_plans" in q) return plans;
      if ("account" in q) return accounts[q.account.address ?? ""] ?? null;
      throw new Error("unexpected query");
    },
  };
  const keeper = {
    address: "me1keeper",
    client,
    simulate: async () => 1,
    send: async (msgs: EncodeObject[]) => {
      const msg = JSON.parse(fromUtf8((msgs[0].value as MsgExecuteContract).msg));
      sent.push(msg);
      if (msg.autodebit?.account === "d") throw new Error("failed to execute message; message index: 0: BalanceTooLow: execute wasm contract failed");
      return { transactionHash: "K", height: 1, gasUsed: 1n, code: 0 };
    },
  } as unknown as Sender;
  return { keeper, sent };
}

test("keeperTick marks overdue accounts, then autodebits due plans nearest first, and records each failure", async () => {
  const plans = [plan(1, "a", [[800, "5", false]]), plan(2, "b", [[950, "5", false]]), plan(3, "c", [[940, "5", false]]), plan(4, "d", [[960, "5", false]])];
  const accounts = { b: acc("10", true), c: acc("10", false), d: acc("10", true) };
  const { keeper, sent } = fakeKeeper(plans, accounts);
  const results = await keeperTick(keeper, CONTRACTS);
  assert.deepEqual(sent, [{ mark_default: { account: "a" } }, { autodebit: { account: "b", plan_id: 2 } }, { autodebit: { account: "d", plan_id: 4 } }]);
  assert.deepEqual(results.map((r) => [r.action, r.account, r.tx ?? null]), [["mark_default", "a", "K"], ["autodebit", "b", "K"], ["autodebit", "d", null]]);
  assert.match(results[2].error ?? "", /^BalanceTooLow/);
});

test("keeperTick refuses to run when the contract config has no whole grace_seconds", async () => {
  const { keeper, sent } = fakeKeeper([plan(1, "a", [[800, "5", false]])], {}, { grace: 120 });
  await assert.rejects(keeperTick(keeper, CONTRACTS), /grace_seconds/);
  assert.equal(sent.length, 0);
});
