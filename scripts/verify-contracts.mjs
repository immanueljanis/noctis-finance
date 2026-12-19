import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";

/**
 * Checks the deployed contracts against this repository: the sha256 of each wasm in artifacts/ must equal the code
 * hash the chain stores for its code id, each contract address must run that code id, and no contract may have a
 * migrate admin. Build the wasm first with `pnpm build:wasm`. Usage: node scripts/verify-contracts.mjs [deployment.json]
 */
const deployment = JSON.parse(readFileSync(process.argv[2] ?? new URL("../deployments/testnet.json", import.meta.url), "utf8"));

async function rest(path) {
  const res = await fetch(`${deployment.rest}${path}`);
  if (!res.ok) throw new Error(`${path} answered ${res.status}`);
  return res.json();
}

let failed = false;
for (const [name, codeId] of Object.entries(deployment.codeIds)) {
  const local = createHash("sha256").update(readFileSync(new URL(`../artifacts/${name}.wasm`, import.meta.url))).digest("hex");
  const { code_info: code } = await rest(`/cosmwasm/wasm/v1/code/${codeId}`);
  const address = deployment.contracts[name];
  const { contract_info: contract } = await rest(`/cosmwasm/wasm/v1/contract/${address}`);
  const checks = [
    [`artifacts/${name}.wasm sha256 equals code ${codeId} hash`, local === code.data_hash.toLowerCase()],
    [`${address} runs code ${codeId}`, String(contract.code_id) === String(codeId)],
    ["no migrate admin", contract.admin === ""],
    [`stored by the deployer ${deployment.deployer}`, code.creator === deployment.deployer],
  ];
  console.log(`${name}: code ${codeId}, sha256 ${local}`);
  for (const [label, ok] of checks) {
    console.log(`  ${ok ? "ok  " : "FAIL"} ${label}`);
    if (!ok) failed = true;
  }
}
process.exit(failed ? 1 : 0);
