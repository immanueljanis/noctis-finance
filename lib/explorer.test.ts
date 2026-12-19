import assert from "node:assert/strict";
import { test } from "node:test";
import { explorerAddressUrl, explorerTxUrl } from "./explorer.ts";

test("tx links use the live ME explorer route for a transaction", () => {
  assert.equal(
    explorerTxUrl("EEFE97FDBA69270D317273835D0D4CE9AD165138D50D9A36879C7F0A96C43A77"),
    "https://www.explorer-testnet.me/en-US/transactions/EEFE97FDBA69270D317273835D0D4CE9AD165138D50D9A36879C7F0A96C43A77",
  );
});

test("a contract address opens the contract view and a wallet address the account view", () => {
  assert.equal(
    explorerAddressUrl("me1zsfmlg3qjgl6ksagsxdkklmgzu4ferjz7ukpenax0y6w8sj4cujqlmzzfh"),
    "https://www.explorer-testnet.me/en-US/accountDetails/me1zsfmlg3qjgl6ksagsxdkklmgzu4ferjz7ukpenax0y6w8sj4cujqlmzzfh?isContractAddress=true",
  );
  assert.equal(
    explorerAddressUrl("me10042er05xgvegchc2mryacx26n498c7w67gfjj"),
    "https://www.explorer-testnet.me/en-US/accountDetails/me10042er05xgvegchc2mryacx26n498c7w67gfjj",
  );
});
