import binaryen from "binaryen";
import { readFileSync } from "node:fs";

/**
 * Fails when a wasm file has float instructions, because wasmvm rejects any contract that has them.
 * Usage: node scripts/float-scan.mjs <wasm>...
 */
let failed = false;
for (const file of process.argv.slice(2)) {
  const text = binaryen.readBinary(readFileSync(file)).emitText();
  const ops = text.match(/\bf(32|64)\.[a-z_0-9]+/g) ?? [];
  console.log(`${file}: float ops ${ops.length}`);
  if (ops.length > 0) failed = true;
}
process.exit(failed ? 1 : 0);
