import { SigningCosmWasmClient } from "@cosmjs/cosmwasm-stargate";
import { DirectSecp256k1HdWallet, makeCosmoshubPath } from "@cosmjs/proto-signing";
import { GasPrice, calculateFee } from "@cosmjs/stargate";
import { toBase64, toUtf8 } from "@cosmjs/encoding";
import { MsgExecuteContract, MsgInstantiateContract, MsgStoreCode } from "cosmjs-types/cosmwasm/wasm/v1/tx.js";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";

/**
 * Deploys tUSDT and Noctis to ME testnet without a migrate admin, allows the demo merchant,
 * seeds the lender pool from the faucet, and writes deployments/testnet.json with every tx.
 * Usage: node scripts/deploy.mjs <keys.json>. Never prints a mnemonic.
 * Each step also goes to deployments/testnet.partial.json at once, so a failure halfway still leaves the addresses.
 */
const keysPath = process.argv[2];
if (!keysPath) throw new Error("usage: node scripts/deploy.mjs <keys.json>");
const RPC = "https://beta-hub-26657.explorer-testnet.me";
const REST = "https://beta-hub-1317.explorer-testnet.me";
const GAS_PRICE = GasPrice.fromString("0.05umec");
const MARGIN = 1.3;
const T = 1_000_000n;
const SEED = 1000n * T;
const MIN_INSTALLMENT = 1n * T;
const MIN_MEMBER_SET = 1;
const MIN_NOTE_SET = 2;

const keys = JSON.parse(readFileSync(keysPath, "utf8")).keys;
const key = (role) => {
  const k = keys.find((x) => x.role === role);
  if (!k) throw new Error(`no ${role} key`);
  return k;
};
const deployerKey = key("deployer");
const merchant = key("merchant-demo").address;
const serviceWallet = await DirectSecp256k1HdWallet.fromMnemonic(key("relayer").mnemonic, { prefix: "me", hdPaths: [makeCosmoshubPath(0), makeCosmoshubPath(1)] });
const [{ address: relayer }, { address: keeper }] = await serviceWallet.getAccounts();
const wallet = await DirectSecp256k1HdWallet.fromMnemonic(deployerKey.mnemonic, { prefix: "me" });
const [{ address: sender }] = await wallet.getAccounts();
if (sender !== deployerKey.address) throw new Error("mnemonic does not match the deployer address");
const client = await SigningCosmWasmClient.connectWithSigner(RPC, wallet);

/** `uint256(sha256(utf8(text)))` as a decimal string, the contract's scope encoding. */
const textToUint = (text) => BigInt("0x" + createHash("sha256").update(text, "utf8").digest("hex")).toString();

const records = [];
mkdirSync(new URL("../deployments/", import.meta.url), { recursive: true });
const record = (step, r, extra = {}) => {
  const row = { step, tx: r.transactionHash, height: r.height, gasUsed: Number(r.gasUsed), ...extra };
  records.push(row);
  writeFileSync(new URL("../deployments/testnet.partial.json", import.meta.url), JSON.stringify(records, null, 2));
  console.log(JSON.stringify(row));
};

/** Simulates the message and returns an explicit fee with a safety margin. */
async function feeFor(typeUrl, value) {
  const gas = await client.simulate(sender, [{ typeUrl, value }], "");
  return calculateFee(Math.ceil(gas * MARGIN), GAS_PRICE);
}

async function store(name) {
  const wasm = readFileSync(new URL(`../artifacts/${name}.wasm`, import.meta.url));
  const fee = await feeFor("/cosmwasm.wasm.v1.MsgStoreCode", MsgStoreCode.fromPartial({ sender, wasmByteCode: gzipSync(wasm, { level: 9 }) }));
  const r = await client.upload(sender, wasm, fee);
  record(`store ${name}`, r, { codeId: r.codeId, bytes: wasm.length, sha256: createHash("sha256").update(wasm).digest("hex") });
  return r.codeId;
}

async function instantiate(codeId, msg, label) {
  const fee = await feeFor(
    "/cosmwasm.wasm.v1.MsgInstantiateContract",
    MsgInstantiateContract.fromPartial({ sender, codeId: BigInt(codeId), label, msg: toUtf8(JSON.stringify(msg)), funds: [] }),
  );
  const r = await client.instantiate(sender, codeId, msg, label, fee);
  record(`instantiate ${label}`, r, { contract: r.contractAddress });
  return r.contractAddress;
}

async function exec(step, contract, msg) {
  const fee = await feeFor("/cosmwasm.wasm.v1.MsgExecuteContract", MsgExecuteContract.fromPartial({ sender, contract, msg: toUtf8(JSON.stringify(msg)), funds: [] }));
  const r = await client.execute(sender, contract, msg, fee);
  record(step, r);
  return r;
}

const tusdtCode = await store("tusdt");
const noctisCode = await store("noctis");
const tusdt = await instantiate(
  tusdtCode,
  { name: "Test USDT", symbol: "tUSDT", decimals: 6, faucet_amount: (1000n * T).toString(), faucet_cooldown_seconds: 60 },
  "noctis-tusdt",
);
const noctis = await instantiate(
  noctisCode,
  {
    admin: sender,
    treasury: sender,
    tusdt,
    min_kyc_level: 2,
    month_seconds: 120,
    grace_seconds: 120,
    limits: [25n * T, 50n * T, 100n * T].map(String),
    cash_limit_bps: 5000,
    paylater_fees: [
      { tenor: 1, bps_per_month: 0 },
      { tenor: 3, bps_per_month: 0 },
      { tenor: 6, bps_per_month: 260 },
      { tenor: 12, bps_per_month: 260 },
    ],
    cash_fee_bps_per_month: 260,
    merchant_fee_bps: 300,
    lender_share_bps: 8000,
    account_scope: textToUint("noctis-account-v1"),
    note_scopes: [
      { denom: (1n * T).toString(), scope: textToUint("noctis-note-1") },
      { denom: (10n * T).toString(), scope: textToUint("noctis-note-10") },
      { denom: (100n * T).toString(), scope: textToUint("noctis-note-100") },
    ],
    root_history: 30,
    min_installment: MIN_INSTALLMENT.toString(),
    min_member_set: MIN_MEMBER_SET,
    min_note_set: MIN_NOTE_SET,
  },
  "noctis",
);

await exec("add demo merchant", noctis, { add_merchant: { address: merchant, name: "Noctis Demo Store" } });
await exec("faucet for pool seed", tusdt, { faucet: {} });
await exec("seed lender pool", tusdt, {
  send: { contract: noctis, amount: SEED.toString(), msg: toBase64(toUtf8(JSON.stringify({ pool_deposit: {} }))) },
});

const pool = await client.queryContractSmart(noctis, { pool: {} });
console.log(`pool value ${pool.value} shares ${pool.total_shares}`);

const deployment = {
  chainId: await client.getChainId(),
  rpc: RPC,
  rest: REST,
  gasPrice: "0.05umec",
  deployedAt: new Date().toISOString(),
  deployer: sender,
  codeIds: { tusdt: tusdtCode, noctis: noctisCode },
  contracts: { tusdt, noctis },
  merchant,
  relayer,
  keeper,
  params: {
    monthSeconds: 120,
    graceSeconds: 120,
    minKycLevel: 2,
    faucetAmount: (1000n * T).toString(),
    minInstallment: MIN_INSTALLMENT.toString(),
    minMemberSet: MIN_MEMBER_SET,
    minNoteSet: MIN_NOTE_SET,
  },
  scopes: { account: "noctis-account-v1", notes: { 1: "noctis-note-1", 10: "noctis-note-10", 100: "noctis-note-100" } },
  runRecords: records,
};
writeFileSync(new URL("../deployments/testnet.json", import.meta.url), JSON.stringify(deployment, null, 2));
console.log("wrote deployments/testnet.json");
process.exit(0);
