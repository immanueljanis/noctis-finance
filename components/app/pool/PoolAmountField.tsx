"use client";

import { useId } from "react";
import { TUSDT } from "@/lib/noctis";

/** Formats 6-decimal base units into an exact decimal string suitable for `parseTusdt` inputs. */
export function formatExactBaseUnits(baseUnits: bigint): string {
  if (baseUnits <= 0n) return "0";
  const whole = baseUnits / TUSDT;
  const fracRaw = (baseUnits % TUSDT).toString().padStart(6, "0").replace(/0+$/, "");
  return fracRaw.length > 0 ? `${whole}.${fracRaw}` : whole.toString();
}

/** Formats 6-decimal base units with comma grouping (e.g. `1,250.00`). */
export function formatGroupedTusdt(amount: string | bigint, digits = 2): string {
  const v = BigInt(amount);
  const negative = v < 0n;
  const abs = negative ? -v : v;
  const whole = abs / TUSDT;
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const frac = (abs % TUSDT).toString().padStart(6, "0").slice(0, digits);
  const prefix = negative ? "-" : "";
  return digits > 0 ? `${prefix}${wholeStr}.${frac}` : `${prefix}${wholeStr}`;
}

export type PoolAmountFieldProps = {
  label: string;
  unit: string;
  value: string;
  onChange: (value: string) => void;
  maxBaseUnits?: bigint;
  disabled?: boolean;
  hint?: string;
  hintTone?: "faint" | "alert" | "accent";
};

const QUICK_FRACTIONS: readonly { label: string; num: bigint; den: bigint }[] = [
  { label: "25%", num: 1n, den: 4n },
  { label: "50%", num: 1n, den: 2n },
  { label: "MAX", num: 1n, den: 1n },
];

export function PoolAmountField({
  label,
  unit,
  value,
  onChange,
  maxBaseUnits,
  disabled,
  hint,
  hintTone = "faint",
}: PoolAmountFieldProps) {
  const id = useId();
  const hasMax = maxBaseUnits !== undefined && maxBaseUnits > 0n;

  const hintColor =
    hintTone === "alert"
      ? "text-app-alert"
      : hintTone === "accent"
        ? "text-arche-accent"
        : "text-app-faint";

  return (
    <div className="flex flex-col gap-[8px]">
      <div className="flex flex-wrap items-center justify-between gap-x-[10px] gap-y-[6px]">
        <label
          htmlFor={id}
          className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-muted"
        >
          {label}
        </label>
        {maxBaseUnits !== undefined && (
          <div className="flex items-center gap-[4px]">
            {QUICK_FRACTIONS.map((frac) => (
              <button
                key={frac.label}
                type="button"
                disabled={disabled || !hasMax}
                onClick={() => {
                  const target = (maxBaseUnits * frac.num) / frac.den;
                  onChange(formatExactBaseUnits(target));
                }}
                className="wl-btn arche-mono cursor-pointer border border-dashed border-arche-line bg-white px-[8px] py-[3px] text-[10px] font-semibold uppercase tracking-[0.05em] text-arche-accent transition-colors hover:border-arche-accent hover:bg-arche-accent hover:text-white"
              >
                {frac.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="flex items-stretch">
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          placeholder="0.00"
          value={value}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value.replace(",", "."))}
          className="wl-field app-num min-w-0 flex-1 bg-white px-[14px] py-[12px] text-[22px] leading-[28px] font-medium"
        />
        <span className="arche-mono flex items-center border border-l-0 border-dashed border-arche-line bg-app-wash px-[14px] text-[12px] font-medium uppercase tracking-[0.06em] text-app-muted">
          {unit}
        </span>
      </div>

      {hint && (
        <div className={`arche-mono truncate text-[11px] leading-[16px] ${hintColor}`}>
          {hint}
        </div>
      )}
    </div>
  );
}
