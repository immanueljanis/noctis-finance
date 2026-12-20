import { formatTusdt } from "./noctis.ts";

/** Plain names for the `action` attribute the Noctis contract writes on each event. */
const ACTION_LABELS: Readonly<Record<string, string>> = {
  instantiate: "Contract created",
  register: "ME ID registered",
  open_account: "Account opened",
  top_up: "Top up",
  checkout: "Pay later purchase",
  borrow: "Cash loan",
  pay_installment: "Payment",
  set_autodebit: "Autopay changed",
  autodebit: "Autopay payment",
  mark_default: "Missed payment",
  pool_deposit: "Lender deposit",
  pool_withdraw: "Lender withdrawal",
  shield_deposit: "Private transfer in",
  shield_to_balance: "Private transfer to balance",
  balance_to_shield: "Balance to private transfer",
  shield_withdraw: "Private transfer out",
  add_merchant: "Store added",
  remove_merchant: "Store removed",
  set_paused: "Pause changed",
};

/** Plain names for the flows of the end-to-end testnet run. */
const FLOW_LABELS: Readonly<Record<string, string>> = {
  register: "Register ME ID",
  account: "Open account",
  paylater: "Pay later",
  lender: "Lend",
  cash: "Cash loan",
  autodebit: "Autopay",
  shield: "Private transfer",
  admin: "Admin pause",
  default: "Missed payment",
};

/** Event attributes that carry tUSDT base units (6 decimals). */
const TUSDT_KEYS = new Set([
  "amount",
  "price",
  "principal",
  "fee",
  "merchant_fee",
  "net",
  "payout",
  "denom",
  "written_off",
  "recovered",
]);

/** Pool shares use the same 6 decimals as tUSDT, so 10000000 base units is 10 shares. */
const SHARE_DECIMALS = 6;

function sentenceCase(snake: string): string {
  const words = snake.split("_").filter(Boolean).join(" ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The plain name of a contract action; the raw snake-case name stays the source of truth for filters. */
export function eventActionLabel(action: string): string {
  if (!action) return "Contract call";
  return ACTION_LABELS[action] ?? sentenceCase(action);
}

/** Formats a token amount or a pool share count, or returns null when the value shows as it is. */
export function formatEventAmount(key: string, value: string): string | null {
  if (!/^\d+$/.test(value)) return null;
  if (TUSDT_KEYS.has(key)) return `${formatTusdt(value)} tUSDT`;
  if (key === "shares") return formatTusdt(value, SHARE_DECIMALS);
  return null;
}

/** The contract error name of a rejection, which is the text before the first colon. */
export function rejectionName(rejectedWith: string): string {
  return rejectedWith.split(":", 1)[0].trim();
}

/** The plain name of a run flow. */
export function flowLabel(flow: string): string {
  return FLOW_LABELS[flow] ?? sentenceCase(flow);
}

/**
 * Counts the distinct transactions and the expected rejections of a run. A record that reads back
 * the result of an earlier transaction repeats its hash, so hashes count once.
 */
export function runCounts(records: ReadonlyArray<{ tx?: string; rejectedWith?: string }>): {
  txs: number;
  rejections: number;
} {
  const txs = new Set(records.flatMap((r) => (r.tx ? [r.tx] : [])));
  return { txs: txs.size, rejections: records.filter((r) => r.rejectedWith).length };
}
