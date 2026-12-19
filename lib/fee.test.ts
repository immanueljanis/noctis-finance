import assert from "node:assert/strict";
import { test } from "node:test";
import { grantedFee } from "./fee.ts";

const RELAYER = "me10042er05xgvegchc2mryacx26n498c7w67gfjj";

test("a Noctis account fee is paid by the relayer grant at the deployment gas price", () => {
  assert.deepEqual(grantedFee(200_000, "0.05umec", RELAYER), {
    amount: [{ denom: "umec", amount: "10000" }],
    gas: "200000",
    granter: RELAYER,
  });
});

test("gas is rounded up to a whole unit", () => {
  assert.equal(grantedFee(1000.2, "0.05umec", RELAYER).gas, "1001");
});

test("a Noctis account fee without a granter is refused instead of self-paid", () => {
  assert.throws(() => grantedFee(200_000, "0.05umec", ""), /fee granter/);
});
