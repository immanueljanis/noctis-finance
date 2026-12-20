import assert from "node:assert/strict";
import { test } from "node:test";
import { accountStatus, type AccountStatusInput } from "./account-status.ts";

const base: AccountStatusInput = {
  keplrAvailable: true,
  meAddress: "me1wallet",
  registered: false,
  noctisAddress: null,
  accountOpen: undefined,
};

test("no Keplr and no wallet come first", () => {
  assert.equal(accountStatus({ ...base, keplrAvailable: false, meAddress: null }), "no-keplr");
  assert.equal(accountStatus({ ...base, meAddress: null }), "disconnected");
});

test("a connected wallet waits for the register check before it picks a step", () => {
  assert.equal(accountStatus({ ...base, registered: undefined }), "checking");
});

test("a wallet that never registered must create the private account", () => {
  assert.equal(accountStatus(base), "new");
  assert.equal(accountStatus({ ...base, noctisAddress: "me1anon", accountOpen: false }), "new");
});

test("a registered wallet without the derived keys is locked", () => {
  assert.equal(accountStatus({ ...base, registered: true }), "locked");
});

test("after unlock the account query decides between finishing setup and ready", () => {
  const unlocked = { ...base, registered: true, noctisAddress: "me1anon" };
  assert.equal(accountStatus({ ...unlocked, accountOpen: undefined }), "checking");
  assert.equal(accountStatus({ ...unlocked, accountOpen: false }), "unopened");
  assert.equal(accountStatus({ ...unlocked, accountOpen: true }), "ready");
});

test("an open account is ready even while the register check reloads", () => {
  assert.equal(accountStatus({ ...base, registered: undefined, noctisAddress: "me1anon", accountOpen: true }), "ready");
});
