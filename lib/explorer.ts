/** The live ME testnet explorer. Its routes carry a language prefix. */
export const EXPLORER_BASE = "https://www.explorer-testnet.me/en-US";

/** A wasm contract address holds 32 bytes, so its bech32 form is far longer than a 20-byte wallet address. */
const CONTRACT_ADDRESS_MIN_LENGTH = 50;

export function explorerTxUrl(txHash: string): string {
  return `${EXPLORER_BASE}/transactions/${encodeURIComponent(txHash)}`;
}

/** The explorer shows a contract only with `isContractAddress=true`; a wallet address opens without it. */
export function explorerAddressUrl(address: string): string {
  const base = `${EXPLORER_BASE}/accountDetails/${encodeURIComponent(address)}`;
  return address.length >= CONTRACT_ADDRESS_MIN_LENGTH ? `${base}?isContractAddress=true` : base;
}
