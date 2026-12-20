import { Square } from "@/components/arche/primitives/Square";
import { feeRateText, monthsText } from "@/lib/plans";

/** The plan length choice: one radio card per tenor with its fee and one tick per payment. */
export function TenorPicker({
  label,
  tenors,
  value,
  onChange,
  feeBps,
  disabled = false,
}: {
  label: string;
  tenors: readonly number[];
  value: number;
  onChange: (tenor: number) => void;
  feeBps: (tenor: number) => number;
  disabled?: boolean;
}) {
  return (
    <div className="grid grid-cols-4 gap-[8px] phone:grid-cols-2" role="radiogroup" aria-label={label}>
      {tenors.map((t) => {
        const active = t === value;
        return (
          <button
            key={t}
            type="button"
            role="radio"
            aria-checked={active}
            disabled={disabled}
            onClick={() => onChange(t)}
            className={`app-focus arche-mono relative flex cursor-pointer flex-col gap-[8px] p-[12px] text-left transition-colors disabled:cursor-not-allowed ${
              active ? "bg-arche-accent text-white" : "bg-white text-black hover:bg-arche-accent/[0.04]"
            }`}
          >
            <Square tone={active ? "white" : "accent"} />
            <span className="relative text-[13px] font-semibold uppercase">{monthsText(t)}</span>
            <span className={`relative text-[11px] ${active ? "text-white/85" : "text-app-muted"}`}>
              {feeRateText(feeBps(t))}
            </span>
            <span className="relative flex items-center gap-[2px]" aria-hidden>
              {Array.from({ length: t }, (_, i) => (
                <span
                  key={i}
                  className={`h-[6px] flex-1 ${active ? "bg-white/85" : i === 0 ? "bg-arche-accent" : "bg-black/15"}`}
                />
              ))}
            </span>
          </button>
        );
      })}
    </div>
  );
}
