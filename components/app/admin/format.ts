import { TUSDT } from "@/lib/noctis";

const UMEC = 1_000_000n;
const ME_ADDRESS_RE = /^me1[02-9ac-hj-np-z]{38,}$/;

export function isMeAddress(value: string): boolean {
  return ME_ADDRESS_RE.test(value.trim());
}

/** Formats umec (6 decimals) as e.g. "4.2500" (without unit suffix). */
export function formatMec(umec: string | bigint | null | undefined, digits = 4): string {
  if (umec === null || umec === undefined || umec === "") return "—";
  try {
    const v = BigInt(umec);
    const whole = v / UMEC;
    const frac = (v % UMEC).toString().padStart(6, "0").slice(0, digits);
    return digits > 0 ? `${whole.toLocaleString("en-US")}.${frac}` : whole.toLocaleString("en-US");
  } catch {
    return "—";
  }
}

/** Formats basis points (e.g. 260 -> "2.6%", 300 -> "3%", 7000 -> "70%"). */
export function formatBps(bps: number): string {
  const pct = bps / 100;
  if (Number.isInteger(pct)) return `${pct}%`;
  return `${pct.toFixed(2).replace(/0+$/, "").replace(/\.$/, "")}%`;
}

/** Formats duration in seconds with human-readable companion label (e.g. "120s (2 min)"). */
export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds % 86_400 === 0) {
    const days = seconds / 86_400;
    return `${seconds}s (${days}d)`;
  }
  if (seconds % 3_600 === 0) {
    const hrs = seconds / 3_600;
    return `${seconds}s (${hrs}h)`;
  }
  if (seconds % 60 === 0) {
    const mins = seconds / 60;
    return `${seconds}s (${mins} min)`;
  }
  const mins = Math.floor(seconds / 60);
  const rem = seconds % 60;
  return `${seconds}s (${mins}m ${rem}s)`;
}

/** Formats a tUSDT base-unit string into a compact whole/decimal display. */
export function formatLimitCompact(amount: string | bigint): string {
  const v = BigInt(amount);
  const whole = v / TUSDT;
  const rem = v % TUSDT;
  if (rem === 0n) return whole.toLocaleString("en-US");
  const frac = rem.toString().padStart(6, "0").replace(/0+$/, "");
  return `${whole.toLocaleString("en-US")}.${frac}`;
}

/** Formats an ISO timestamp in compact UTC ("YYYY-MM-DD HH:MM:SS UTC"). */
export function formatUtcTime(iso: string | undefined): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}:${pad(d.getUTCSeconds())} UTC`;
}
