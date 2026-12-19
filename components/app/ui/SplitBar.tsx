"use client";

import { useId, useState } from "react";

export type SwatchKind = "owner" | "sold" | "expired" | "baseline" | "open" | "list" | "floor" | "price";

const SWATCH: Record<SwatchKind, string> = {
  owner: "bg-app-owner",
  sold: "bg-app-sold",
  expired: "bg-app-expired",
  baseline: "app-hatch border border-app-expired",
  open: "border border-dashed border-black/40",
  list: "h-0! border-t border-dashed border-black/60",
  floor: "h-0! border-t border-dashed border-app-expired",
  price: "h-[2px]! bg-arche-accent",
};

export function ChartKey({ swatch, label, value }: { swatch: SwatchKind; label: string; value?: string }) {
  return (
    <span className="arche-mono inline-flex items-center gap-[6px] text-[12px] whitespace-nowrap">
      <span
        aria-hidden
        className={`inline-block h-[10px] w-[10px] shrink-0 ${SWATCH[swatch]} ${
          swatch === "list" || swatch === "floor" || swatch === "price" ? "w-[14px]" : ""
        }`}
      />
      <span className="text-app-muted">{label}</span>
      {value !== undefined && <span className="app-num text-black">{value}</span>}
    </span>
  );
}

export type SplitSegmentTone = "accent" | "ink" | "expired" | "hatch" | "open";

export type SplitSegment = {
  key: string;
  label: string;
  value: number;
  displayValue?: string;
  tone: SplitSegmentTone;
};

export type SplitBarProps = {
  segments: readonly SplitSegment[];
  height?: number;
  showLegend?: boolean;
  ariaLabel?: string;
  className?: string;
};

const TONE_TO_SWATCH: Record<SplitSegmentTone, SwatchKind> = {
  accent: "sold",
  ink: "owner",
  expired: "expired",
  hatch: "baseline",
  open: "open",
};

const TONE_FILL: Record<SplitSegmentTone, string> = {
  accent: "fill-app-sold",
  ink: "fill-app-owner",
  expired: "fill-app-expired",
  hatch: "",
  open: "fill-transparent stroke-black/40",
};

/**
 * Pure SVG horizontal allocation bar matching Rollover's cobalt (`#0700ff`), black ink (`#111`),
 * warm expired (`#ff5b1f`), and diagonal hatch (`.app-hatch`) visual grammar.
 */
export function SplitBar({
  segments,
  height = 28,
  showLegend = true,
  ariaLabel = "Allocation breakdown",
  className = "",
}: SplitBarProps) {
  const hatchId = useId();
  const [hovered, setHovered] = useState<string | null>(null);
  const positive = segments.filter((s) => Number.isFinite(s.value) && s.value > 0);
  const total = positive.reduce((sum, s) => sum + s.value, 0);

  let cursor = 0;
  const layout = positive.map((seg) => {
    const pct = total > 0 ? (seg.value / total) * 100 : 0;
    const x = cursor;
    cursor += pct;
    return { ...seg, x, width: pct };
  });

  return (
    <div className={`flex min-w-0 flex-col gap-[12px] ${className}`}>
      <div className="relative border border-dashed border-arche-line bg-arche-bg p-[4px]">
        <svg
          viewBox={`0 0 100 ${height}`}
          preserveAspectRatio="none"
          className="block w-full"
          style={{ height }}
          role="img"
          aria-label={ariaLabel}
          onPointerLeave={() => setHovered(null)}
        >
          <defs>
            <pattern id={hatchId} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="4" height="4" fill="rgb(255 91 31 / 0.12)" />
              <line x1="0" y1="0" x2="0" y2="4" className="stroke-app-expired" strokeWidth="1.2" />
            </pattern>
          </defs>
          {total <= 0 ? (
            <rect
              x={0.25}
              y={0.5}
              width={99.5}
              height={height - 1}
              className="fill-arche-accent/6 stroke-arche-line"
              strokeWidth={0.5}
              strokeDasharray="2 2"
            />
          ) : (
            layout.map((seg, index) => {
              const gap = index > 0 ? 0.35 : 0;
              const drawX = seg.x + gap;
              const drawW = Math.max(0.4, seg.width - gap);
              const dimmed = hovered !== null && hovered !== seg.key;
              return (
                <rect
                  key={seg.key}
                  x={drawX}
                  y={seg.tone === "open" ? 0.75 : 0}
                  width={drawW}
                  height={seg.tone === "open" ? Math.max(1, height - 1.5) : height}
                  fill={seg.tone === "hatch" ? `url(#${hatchId})` : undefined}
                  className={`${TONE_FILL[seg.tone]} transition-opacity duration-200`}
                  stroke={seg.tone === "hatch" ? "var(--color-app-expired)" : undefined}
                  strokeWidth={seg.tone === "open" || seg.tone === "hatch" ? 0.6 : undefined}
                  strokeDasharray={seg.tone === "open" ? "2 2" : undefined}
                  opacity={dimmed ? 0.35 : 1}
                  onPointerEnter={() => setHovered(seg.key)}
                >
                  <title>{`${seg.label}: ${seg.displayValue ?? `${seg.width.toFixed(1)}%`}`}</title>
                </rect>
              );
            })
          )}
        </svg>
      </div>

      {showLegend && (
        <div className="flex flex-wrap items-center gap-x-[18px] gap-y-[6px]">
          {segments.map((seg) => {
            const pct = total > 0 ? Math.round((seg.value / total) * 100) : 0;
            const valueText = seg.displayValue ? `${seg.displayValue} (${pct}%)` : `${pct}%`;
            return (
              <span
                key={seg.key}
                className={`transition-opacity duration-200 ${hovered !== null && hovered !== seg.key ? "opacity-45" : ""}`}
                onPointerEnter={() => setHovered(seg.key)}
                onPointerLeave={() => setHovered(null)}
              >
                <ChartKey swatch={TONE_TO_SWATCH[seg.tone]} label={seg.label} value={valueText} />
              </span>
            );
          })}
        </div>
      )}
    </div>
  );
}

export { SplitBar as AllocationBar };
