import { Secp256k1HdWallet } from "@cosmjs/amino";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import {
  ACCOUNT_SCOPE_TEXT,
  IDENTITY_TEXT,
  adr36SignDoc,
  deriveKeys,
  formatTusdt,
  hookMsg,
  noteScopeText,
  type AccountResponse,
  type Deployment,
  type Plan,
  type PoolResponse,
  type TreeResponse,
} from "../lib/noctis.ts";
import { identityFromKey, newNoteIdentity, prove, type Artifacts } from "../lib/zk.ts";
import { keeperTick, openAccount, shieldWithdraw } from "../relayer/src/actions.ts";
import { contractError, executeMsg, senderFromKey, senderFromMnemonic, serviceSenders, type Sender } from "../relayer/src/chain.ts";

/**
 * Runs every Noctis flow on ME testnet with the demo keys and writes deployments/testnet-run.json.
 * Usage: node scripts/e2e.ts <keys.json>. The buyer-demo key needs an active ME ID with KYC level 2.
 * Never prints a mnemonic or a derived key. Takes about 12 minutes because it waits for due dates.
 * It signs with the relayer and keeper keys, so stop the deployed backend or set its KEEPER_INTERVAL_MS=0 during a run.
 * A rerun on the same deployment skips the steps that only hold once (register, open, the lonely note).
 */
const keysPath = process.argv[2];
if (!keysPath) throw new Error("usage: node scripts/e2e.ts <keys.json>");
const root = new URL("../", import.meta.url);
const dep: Deployment = JSON.parse(readFileSync(new URL("deployments/testnet.json", root), "utf8"));
const keys: { role: string; address: string; mnemonic: string }[] = JSON.parse(readFileSync(keysPath, "utf8")).keys;
const mnemonic = (role: string) => {
  const k = keys.find((x) => x.role === role);
  if (!k) throw new Error(`no ${role} key`);
  return k.mnemonic;
};
const artifacts: Artifacts = {
  wasm: fileURLToPath(new URL("public/zk/semaphore-20.wasm", root)),
  zkey: fileURLToPath(new URL("public/zk/semaphore-20.zkey", root)),
};
const { noctis, tusdt } = dep.contracts;
const T = 1_000_000n;

interface RunRecord {
  flow: string;
  step: string;
  signer: string;
  tx?: string;
  height?: number;
  gasUsed?: number;
  rejectedWith?: string;
  note?: string;
}
const records: RunRecord[] = [];
const log = (r: RunRecord) => {
  records.push(r);
  console.log(`${r.flow.padEnd(10)} ${r.step.padEnd(34)} ${r.tx ?? `rejected: ${r.rejectedWith}`}${r.note ? `  (${r.note})` : ""}`);
  save();
};
const save = () => {
  mkdirSync(new URL("deployments/", root), { recursive: true });
  writeFileSync(
    new URL("deployments/testnet-run.json", root),
    JSON.stringify({ chainId: dep.chainId, rest: dep.rest, contracts: dep.contracts, ranAt: new Date().toISOString(), records }, null, 2),
  );
};

async function exec(flow: string, step: string, who: Sender, contract: string, msg: unknown, opts: { granter?: string; note?: string } = {}) {
  const r = await who.send([executeMsg(who.address, contract, msg)], `noctis e2e ${flow}`, opts.granter);
  log({ flow, step, signer: who.address, tx: r.transactionHash, height: r.height, gasUsed: Number(r.gasUsed), note: opts.note });
  return r;
}

/** Simulates a message that must fail and records the contract error. Throws if it succeeds. */
async function expectReject(flow: string, step: string, who: Sender, contract: string, msg: unknown, pattern: RegExp) {
  try {
    await who.simulate([executeMsg(who.address, contract, msg)]);
  } catch (e) {
    const error = contractError(e);
    if (!pattern.test(error)) throw new Error(`${step}: expected ${pattern}, got ${error}`);
    log({ flow, step, signer: who.address, rejectedWith: error });
    return;
  }
  throw new Error(`${step}: expected a rejection, but it passed`);
}

const q = <T>(who: Sender, msg: unknown): Promise<T> => who.client.queryContractSmart(noctis, msg);

async function blockTime(who: Sender): Promise<number> {
  const block = await who.client.getBlock();
  return Math.floor(new Date(block.header.time).getTime() / 1000);
}

async function waitForChainTime(who: Sender, target: number, why: string) {
  console.log(`waiting for ${why}`);
  for (let t = await blockTime(who); t <= target; t = await blockTime(who)) {
    await new Promise((r) => setTimeout(r, Math.min(15_000, (target - t + 2) * 1000)));
  }
}

const tusdtBalance = async (who: Sender, address: string) =>
  BigInt((await who.client.queryContractSmart(tusdt, { balance: { address } })).balance);

async function faucet(flow: string, who: Sender, granter?: string) {
  try {
    await exec(flow, "tUSDT faucet", who, tusdt, { faucet: {} }, { granter });
  } catch (e) {
    if (!/FaucetCooldown/.test(contractError(e))) throw e;
    console.log(`faucet cooldown for ${who.address}, using the balance it has`);
  }
}

const { relayer, keeper } = await serviceSenders(mnemonic("relayer"), dep.rpc, dep.gasPrice);
const deployer = await senderFromMnemonic(mnemonic("deployer"), dep.rpc, dep.gasPrice);
const buyerWallet = await Secp256k1HdWallet.fromMnemonic(mnemonic("buyer-demo"), { prefix: "me" });
const [{ address: buyerAddress }] = await buyerWallet.getAccounts();
const buyer = await senderFromMnemonic(mnemonic("buyer-demo"), dep.rpc, dep.gasPrice);

const sign = async () => (await buyerWallet.signAmino(buyerAddress, adr36SignDoc(buyerAddress, IDENTITY_TEXT))).signature.signature;
const [sig1, sig2] = [await sign(), await sign()];
if (sig1 !== sig2) throw new Error("the identity signature is not deterministic");
const derived = deriveKeys(sig1);
const identity = identityFromKey(derived.semaphoreKey);
const anon = await senderFromKey(derived.accountKey, dep.rpc, dep.gasPrice);
console.log(`ME ID wallet ${buyerAddress}\nNoctis account ${anon.address}`);

const registered: boolean = await q(buyer, { is_registered: { address: buyerAddress } });
if (!registered) {
  await exec("register", "register ME ID commitment", buyer, noctis, { register: { commitment: identity.commitment.toString() } });
} else {
  console.log("already registered");
}
await expectReject("register", "second register, same DID", buyer, noctis, { register: { commitment: "1" } }, /AlreadyRegistered/);
await expectReject("register", "register without a DID", relayer, noctis, { register: { commitment: "2" } }, /NoActiveDid/);

let account: AccountResponse | null = await q(buyer, { account: { address: anon.address } });
if (!account) {
  const members: string[] = await q(buyer, { members: { limit: 500 } });
  const tree: TreeResponse = await q(buyer, { member_tree: {} });
  if (tree.size > members.length) throw new Error("more than 500 members: page the members query");
  const proof = await prove(identity, members, tree.root, anon.address, ACCOUNT_SCOPE_TEXT, artifacts);
  const r = await openAccount(relayer, dep.contracts, anon.address, proof, "5000000");
  log({ flow: "account", step: "open account + fee grant (relayer)", signer: relayer.address, tx: r.transactionHash, height: r.height, gasUsed: Number(r.gasUsed) });
  await expectReject("account", "proof reused for another address", relayer, noctis, { open_account: { account: buyerAddress, proof } }, /WrongMessage/);
  account = await q(buyer, { account: { address: anon.address } });
} else {
  console.log("account already open");
}

const g = { granter: relayer.address };
await faucet("account", anon, relayer.address);
await exec("account", "top up 60 tUSDT", anon, tusdt, { send: { contract: noctis, amount: (60n * T).toString(), msg: hookMsg({ top_up: {} }) } }, g);

const runId = Date.now().toString(36);
const buy = (item: string, price: bigint, tenor: number) => ({
  checkout: { merchant: dep.merchant, order_id: `e2e-${runId}-${item}`, price: price.toString(), tenor },
});
const merchantBefore = await tusdtBalance(relayer, dep.merchant);
const vps = await exec("paylater", "checkout Cloud VPS 3 months, 15 x3", anon, noctis, buy("vps3", 15n * T, 3), g);
const merchantGot = (await tusdtBalance(relayer, dep.merchant)) - merchantBefore;
log({ flow: "paylater", step: "merchant received", signer: dep.merchant, note: `${formatTusdt(merchantGot)} tUSDT for a 15.00 price`, tx: vps.transactionHash });
await expectReject("paylater", "same order id again", anon, noctis, buy("vps3", 15n * T, 3), /DuplicateOrder/);
await expectReject("paylater", "over the limit", anon, noctis, buy("big", 100n * T, 1), /LimitExceeded/);

const plans = async (): Promise<Plan[]> => q(anon, { plans: { account: anon.address } });
const vpsPlan = (await plans()).find((p) => p.order_id === `e2e-${runId}-vps3`);
if (!vpsPlan) throw new Error("plan not found");
for (let k = 1; k <= 3; k++) {
  await exec("paylater", `pay installment ${k} of 3`, anon, noctis, { pay_installment: { plan_id: vpsPlan.id } }, g);
}
account = await q(anon, { account: { address: anon.address } });
log({ flow: "paylater", step: "tier after on-time payments", signer: anon.address, note: `tier ${account?.tier}, on time ${account?.account.on_time}, limit ${formatTusdt(account?.limit ?? "0")}` });

await exec("lender", "faucet for the lender", deployer, tusdt, { faucet: {} }).catch((e) => console.log("lender faucet:", contractError(e)));
await exec("lender", "deposit 100 tUSDT into the pool", deployer, tusdt, { send: { contract: noctis, amount: (100n * T).toString(), msg: hookMsg({ pool_deposit: {} }) } });
await exec("lender", "withdraw 10 shares", deployer, noctis, { pool_withdraw: { shares: (10n * T).toString() } });
const pool: PoolResponse = await q(anon, { pool: {} });
log({ flow: "lender", step: "pool after deposit and withdraw", signer: deployer.address, note: `value ${formatTusdt(pool.value)}, share value ${pool.share_value}` });

if ((account?.tier ?? 0) >= 1) {
  await exec("cash", "borrow 5 tUSDT for 1 month", anon, noctis, { borrow: { amount: (5n * T).toString(), tenor: 1 } }, g);
}

await exec("autodebit", "turn autodebit on", anon, noctis, { set_autodebit: { on: true } }, g);
await exec("autodebit", "checkout RPC API credits, 10 x1", anon, noctis, buy("rpc", 10n * T, 1), g);
await waitForChainTime(anon, (await blockTime(anon)) + dep.params.monthSeconds + 5, "the first due date (autodebit)");
for (const r of await keeperTick(keeper, dep.contracts)) {
  if (r.account !== anon.address) continue;
  if (r.tx) log({ flow: "autodebit", step: `keeper ${r.action} plan ${r.plan}`, signer: keeper.address, tx: r.tx });
  else console.log("keeper error", r.error);
}

await faucet("shield", buyer);
const note1 = newNoteIdentity();
const d10 = (10n * T).toString();
const depositNote = (step: string, note: typeof note1) =>
  exec("shield", step, buyer, tusdt, {
    send: { contract: noctis, amount: d10, msg: hookMsg({ shield_deposit: { notes: [{ denom: d10, commitment: note.commitment.toString() }] } }) },
  });
await depositNote("ME ID wallet deposits a 10 note", note1);
await waitForChainTime(anon, (await blockTime(anon)) + 60, "the 1 minute privacy delay");
const noteProof = async (note: typeof note1, bindTo: string) => {
  const leaves: string[] = await q(anon, { notes: { denom: d10, limit: 500 } });
  const tree: TreeResponse = await q(anon, { note_tree: { denom: d10 } });
  return prove(note, leaves, tree.root, bindTo, noteScopeText(10n * T), artifacts);
};
const lonelyTree: TreeResponse = await q(anon, { note_tree: { denom: d10 } });
if (lonelyTree.size === 1) {
  const lonely = await noteProof(note1, anon.address);
  await expectReject("shield", "spend while the note tree holds one note", anon, noctis, { shield_to_balance: { denom: d10, proof: lonely } }, /AnonymitySetTooSmall/);
}
await depositNote("ME ID wallet deposits a second 10 note", newNoteIdentity());
const p1 = await noteProof(note1, anon.address);
await exec("shield", "account spends the note into its balance", anon, noctis, { shield_to_balance: { denom: d10, proof: p1 } }, g);
await expectReject("shield", "same note again", anon, noctis, { shield_to_balance: { denom: d10, proof: p1 } }, /NullifierUsed/);
const note2 = newNoteIdentity();
await exec("shield", "account turns 10 of balance into a note", anon, noctis, { balance_to_shield: { notes: [{ denom: d10, commitment: note2.commitment.toString() }] } }, g);
await waitForChainTime(anon, (await blockTime(anon)) + 60, "the 1 minute privacy delay");
const p2 = await noteProof(note2, buyerAddress);
await expectReject("shield", "withdraw to a wallet without a DID", relayer, noctis, { shield_withdraw: { denom: d10, proof: p2, recipient: relayer.address } }, /NoActiveDid/);
const w = await shieldWithdraw(relayer, dep.contracts, d10, p2, buyerAddress);
log({ flow: "shield", step: "relayer pays the note to an ME ID wallet", signer: relayer.address, tx: w.transactionHash, height: w.height, gasUsed: Number(w.gasUsed) });

await exec("admin", "pause", deployer, noctis, { set_paused: { paused: true } });
await expectReject("admin", "checkout while paused", anon, noctis, buy("paused", T, 1), /Paused/);
await exec("admin", "unpause", deployer, noctis, { set_paused: { paused: false } });

await exec("default", "turn autodebit off", anon, noctis, { set_autodebit: { on: false } }, g);
await exec("default", "checkout Domain 1 year, 12 x1", anon, noctis, buy("domain", 12n * T, 1), g);
const start = await blockTime(anon);
await waitForChainTime(anon, start + dep.params.monthSeconds + dep.params.graceSeconds + 5, "the end of the grace period");
for (const r of await keeperTick(keeper, dep.contracts)) {
  if (r.account !== anon.address) continue;
  if (r.tx) log({ flow: "default", step: `keeper ${r.action}`, signer: keeper.address, tx: r.tx });
  else console.log("keeper error", r.error);
}
const afterKeeper: AccountResponse | null = await q(anon, { account: { address: anon.address } });
if (!afterKeeper?.account.blocked) await exec("default", "mark default", keeper, noctis, { mark_default: { account: anon.address } });
await expectReject("default", "checkout while blocked", anon, noctis, buy("blocked", T, 1), /AccountBlocked/);
const open = (await plans()).filter((p) => p.status === "default");
for (const p of open) {
  const unpaid = p.installments.filter((i) => i.paid_at === null).length;
  for (let k = 0; k < unpaid; k++) {
    await exec("default", `repay plan ${p.id}`, anon, noctis, { pay_installment: { plan_id: p.id } }, g);
  }
}
account = await q(anon, { account: { address: anon.address } });
log({ flow: "default", step: "account after full repayment", signer: anon.address, note: `blocked ${account?.account.blocked}, tier ${account?.tier}, defaults ${account?.account.defaults}` });

console.log(`\n${records.length} records written to deployments/testnet-run.json`);
process.exit(0);
