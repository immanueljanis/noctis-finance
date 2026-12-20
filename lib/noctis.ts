import type { StdSignDoc } from "@cosmjs/amino";
import { sha256 } from "@cosmjs/crypto";
import { fromBase64, toBase64, toHex, toUtf8 } from "@cosmjs/encoding";

/** The fixed text the ME ID wallet signs with Keplr `signArbitrary` to derive one Noctis identity. */
export const IDENTITY_TEXT = "Noctis identity v1";
export const ACCOUNT_SCOPE_TEXT = "noctis-account-v1";
export const TUSDT = 1_000_000n;
export const NOTE_DENOMS = [TUSDT, 10n * TUSDT, 100n * TUSDT] as const;

/** Scope text of the note tree for one denomination, e.g. "noctis-note-10". */
export const noteScopeText = (denom: bigint): string => `noctis-note-${denom / TUSDT}`;

/** `uint256(sha256(utf8(text)))`, the contract's encoding of a proof message or scope. */
export function textToUint256(text: string): bigint {
  return BigInt("0x" + toHex(sha256(toUtf8(text))));
}

/** Private keys that come from one arbitrary-message signature of `IDENTITY_TEXT`. The same wallet always gets the same keys. */
export interface DerivedKeys {
  semaphoreKey: Uint8Array;
  accountKey: Uint8Array;
}

/** `seed = sha256(signature)`; each key is `sha256(label || seed)`. */
export function deriveKeys(signatureBase64: string): DerivedKeys {
  const seed = sha256(fromBase64(signatureBase64));
  const derive = (label: string) => sha256(new Uint8Array([...toUtf8(label), ...seed]));
  return { semaphoreKey: derive("semaphore"), accountKey: derive("account") };
}

/**
 * Asks the wallet for the `IDENTITY_TEXT` signature and returns it only when it is known to repeat.
 * A wallet whose signature changes would derive a different account each time and lock the person out,
 * because the DID and the account nullifier are single-use. When `rebuildsAccount` says the first signature derives
 * an account that is already on chain, that signature is the one that opened it, so one request is enough.
 * Otherwise, and when the check fails, the wallet is asked a second time and both signatures must match.
 */
export async function stableSignature(
  sign: () => Promise<string>,
  rebuildsAccount: (signature: string) => Promise<boolean> = async () => false,
): Promise<string> {
  const first = await sign();
  if (await rebuildsAccount(first).catch(() => false)) return first;
  const second = await sign();
  if (first !== second) throw new Error("This wallet cannot recover a Noctis account. Use Keplr.");
  return first;
}

/** The amino sign doc that Keplr `signArbitrary` signs for arbitrary data. Scripts use it to act like Keplr. */
export function adr36SignDoc(signer: string, data: string): StdSignDoc {
  return {
    chain_id: "",
    account_number: "0",
    sequence: "0",
    fee: { gas: "0", amount: [] },
    msgs: [{ type: "sign/MsgSignData", value: { signer, data: toBase64(toUtf8(data)) } }],
    memo: "",
  };
}

/** MEC base units (umec) per MEC: MEC has 8 decimals. */
export const UMEC = 100_000_000n;

/** Shows "—" for a value that is not a whole number of base units, so bad data from a server cannot break a render. */
function formatUnits(amount: string | bigint, decimals: number, digits: number): string {
  if (typeof amount === "string" && !/^\d+$/.test(amount)) return "—";
  const v = BigInt(amount);
  const one = 10n ** BigInt(decimals);
  const frac = (v % one).toString().padStart(decimals, "0").slice(0, digits);
  return digits > 0 ? `${v / one}.${frac}` : (v / one).toString();
}

/** Formats base units of tUSDT (6 decimals) as "19.40". */
export function formatTusdt(amount: string | bigint, digits = 2): string {
  return formatUnits(amount, 6, digits);
}

/** Formats umec (MEC has 8 decimals) as "1.00". */
export function formatMec(umec: string | bigint, digits = 2): string {
  return formatUnits(umec, 8, digits);
}

/** Parses "19.4" into base units. Returns null for anything that is not a plain positive number. */
export function parseTusdt(text: string): bigint | null {
  const m = /^(\d+)(?:\.(\d{1,6}))?$/.exec(text.trim());
  if (!m) return null;
  return BigInt(m[1]) * TUSDT + BigInt((m[2] ?? "").padEnd(6, "0"));
}

export * from "./types.ts";

/** Base64 JSON for a CW20 `Send` hook message. */
export const hookMsg = (msg: unknown): string => toBase64(toUtf8(JSON.stringify(msg)));
