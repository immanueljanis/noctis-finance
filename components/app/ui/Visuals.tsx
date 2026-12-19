import type { ReactNode } from "react";
import Link from "next/link";
import { Square } from "@/components/arche/primitives/Square";

export type GlyphName =
  | "dashboard"
  | "wallet"
  | "shield"
  | "key"
  | "unlink"
  | "bolt"
  | "card"
  | "pool"
  | "lock"
  | "unlock"
  | "check"
  | "clock"
  | "alert"
  | "arrow"
  | "arrowDown"
  | "layers"
  | "coins"
  | "sliders"
  | "eyeOff"
  | "refresh"
  | "note"
  | "send"
  | "download"
  | "upload"
  | "plus"
  | "user"
  | "store"
  | "cpu"
  | "activity";

/** Crisp thin-stroke geometric SVG glyphs aligned with the Arche editorial line weight. */
export function Glyph({
  name,
  size = 16,
  className = "",
}: {
  name: GlyphName;
  size?: number;
  className?: string;
}) {
  const props = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.5,
    strokeLinecap: "square" as const,
    strokeLinejoin: "miter" as const,
    "aria-hidden": true,
    className: `shrink-0 ${className}`,
  };

  switch (name) {
    case "dashboard":
      return (
        <svg {...props}>
          <rect x="3" y="3" width="8" height="8" />
          <rect x="13" y="3" width="8" height="5" />
          <rect x="13" y="10" width="8" height="11" />
          <rect x="3" y="13" width="8" height="8" />
        </svg>
      );
    case "wallet":
      return (
        <svg {...props}>
          <path d="M3 6h16v3h2v6h-2v3H3V6z" />
          <path d="M15 12h6" />
          <circle cx="16.5" cy="12" r="0.7" fill="currentColor" stroke="none" />
        </svg>
      );
    case "shield":
      return (
        <svg {...props}>
          <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      );
    case "key":
      return (
        <svg {...props}>
          <circle cx="8" cy="12" r="4" />
          <path d="M12 12h9M17 12v3M20 12v2" />
        </svg>
      );
    case "unlink":
      return (
        <svg {...props}>
          <path d="M9 15l-2 2a3.5 3.5 0 0 1-5-5l2-2" />
          <path d="M15 9l2-2a3.5 3.5 0 0 1 5 5l-2 2" />
          <path d="M8 3v3M3 8h3M16 21v-3M21 16h-3" />
          <path d="M4 20L20 4" strokeDasharray="2 2" />
        </svg>
      );
    case "bolt":
      return (
        <svg {...props}>
          <path d="M13 2L4 14h7l-1 8 9-12h-7l1-8z" />
        </svg>
      );
    case "card":
      return (
        <svg {...props}>
          <rect x="2.5" y="5" width="19" height="14" />
          <path d="M2.5 10h19M6.5 15h4" />
        </svg>
      );
    case "pool":
      return (
        <svg {...props}>
          <path d="M3 9c2.5-2 5.5 2 9 0s6.5 2 9 0" />
          <path d="M3 14c2.5-2 5.5 2 9 0s6.5 2 9 0" />
          <path d="M3 19c2.5-2 5.5 2 9 0s6.5 2 9 0" />
          <path d="M12 3v3" />
        </svg>
      );
    case "lock":
      return (
        <svg {...props}>
          <rect x="5" y="11" width="14" height="10" />
          <path d="M8 11V7a4 4 0 0 1 8 0v4" />
        </svg>
      );
    case "unlock":
      return (
        <svg {...props}>
          <rect x="5" y="11" width="14" height="10" />
          <path d="M8 11V7a4 4 0 0 1 7.6-1.6" />
        </svg>
      );
    case "check":
      return (
        <svg {...props}>
          <path d="M4 12l5 5L20 6" />
        </svg>
      );
    case "clock":
      return (
        <svg {...props}>
          <circle cx="12" cy="12" r="9" />
          <path d="M12 7v5l3.5 2" />
        </svg>
      );
    case "alert":
      return (
        <svg {...props}>
          <path d="M12 3l9.5 17h-19L12 3z" />
          <path d="M12 9v5M12 17h.01" />
        </svg>
      );
    case "arrow":
      return (
        <svg {...props}>
          <path d="M4 12h16M14 6l6 6-6 6" />
        </svg>
      );
    case "arrowDown":
      return (
        <svg {...props}>
          <path d="M12 4v16M6 14l6 6 6-6" />
        </svg>
      );
    case "layers":
      return (
        <svg {...props}>
          <path d="M12 3l9 5-9 5-9-5 9-5z" />
          <path d="M3 13l9 5 9-5" />
          <path d="M3 17.5l9 4.5 9-4.5" />
        </svg>
      );
    case "coins":
      return (
        <svg {...props}>
          <ellipse cx="9.5" cy="7.5" rx="6" ry="2.5" />
          <path d="M3.5 7.5v5c0 1.4 2.7 2.5 6 2.5s6-1.1 6-2.5v-5" />
          <path d="M15.5 12c2.8.4 5 1.3 5 2.5v4c0 1.4-2.7 2.5-6 2.5-2.6 0-4.8-.7-5.6-1.7" />
        </svg>
      );
    case "sliders":
      return (
        <svg {...props}>
          <path d="M4 7h10M18 7h2M4 12h4M12 12h8M4 17h12" />
          <rect x="14" y="5" width="4" height="4" />
          <rect x="8" y="10" width="4" height="4" />
          <rect x="16" y="15" width="4" height="4" />
        </svg>
      );
    case "eyeOff":
      return (
        <svg {...props}>
          <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M4 4l16 16" />
        </svg>
      );
    case "refresh":
      return (
        <svg {...props}>
          <path d="M20 6v5h-5" />
          <path d="M4 18v-5h5" />
          <path d="M18.5 11A7 7 0 0 0 6 7.5L4 10M5.5 13A7 7 0 0 0 18 16.5L20 14" />
        </svg>
      );
    case "note":
      return (
        <svg {...props}>
          <rect x="3" y="6" width="18" height="12" />
          <circle cx="12" cy="12" r="2.5" />
          <path d="M6.5 9.5v5M17.5 9.5v5" />
        </svg>
      );
    case "send":
      return (
        <svg {...props}>
          <path d="M21 3L3 10.5l7.5 3L13.5 21 21 3z" />
          <path d="M10.5 13.5L21 3" />
        </svg>
      );
    case "download":
      return (
        <svg {...props}>
          <path d="M12 3v12M7 10l5 5 5-5M4 19h16" />
        </svg>
      );
    case "upload":
      return (
        <svg {...props}>
          <path d="M12 15V3M7 8l5-5 5 5M4 19h16" />
        </svg>
      );
    case "plus":
      return (
        <svg {...props}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "user":
      return (
        <svg {...props}>
          <circle cx="12" cy="8" r="3.5" />
          <path d="M5 20c0-3.8 3.2-6.5 7-6.5s7 2.7 7 6.5" />
        </svg>
      );
    case "store":
      return (
        <svg {...props}>
          <path d="M3 9l1.5-5h15L21 9v2a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0V9z" />
          <path d="M5 13.5V20h14v-6.5" />
        </svg>
      );
    case "cpu":
      return (
        <svg {...props}>
          <rect x="6" y="6" width="12" height="12" />
          <rect x="10" y="10" width="4" height="4" />
          <path d="M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4" />
        </svg>
      );
    case "activity":
      return (
        <svg {...props}>
          <path d="M2 12h4l3-7 4 14 3-7h6" />
        </svg>
      );
  }
}

/** Pure SVG editorial circular gauge matching the cobalt / dashed Arche look. */
export function RingGauge({
  value,
  max = 100,
  size = 112,
  stroke = 7,
  center,
  label,
  sub,
  tone = "accent",
}: {
  value: number;
  max?: number;
  size?: number;
  stroke?: number;
  center: ReactNode;
  label?: ReactNode;
  sub?: ReactNode;
  tone?: "accent" | "ink" | "expired" | "alert";
}) {
  const safeMax = max > 0 ? max : 1;
  const pct = Math.max(0, Math.min(1, value / safeMax));
  const r = (size - stroke) / 2 - 4;
  const c = 2 * Math.PI * r;
  const dashOffset = c * (1 - pct);
  const strokeColor =
    tone === "accent"
      ? "#0700ff"
      : tone === "alert"
        ? "#d4141f"
        : tone === "expired"
          ? "#ff5b1f"
          : "#111111";

  return (
    <div className="flex flex-col items-center gap-[8px]">
      <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r + 4}
            fill="none"
            stroke="rgb(7 0 255 / 0.22)"
            strokeWidth={1}
            strokeDasharray="2 3"
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke="rgb(0 0 0 / 0.08)"
            strokeWidth={stroke}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={strokeColor}
            strokeWidth={stroke}
            strokeDasharray={c}
            strokeDashoffset={dashOffset}
            strokeLinecap="butt"
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
            style={{ transition: "stroke-dashoffset 600ms cubic-bezier(0.16, 1, 0.3, 1)" }}
          />
        </svg>
        <div className="arche-mono app-num absolute inset-0 flex flex-col items-center justify-center text-center">
          <span className="text-[18px] leading-none font-semibold text-black">{center}</span>
        </div>
      </div>
      {(label || sub) && (
        <div className="text-center">
          {label && (
            <div className="arche-mono text-[11px] leading-[14px] font-medium uppercase tracking-[0.06em] text-black">
              {label}
            </div>
          )}
          {sub && <div className="arche-mono mt-[2px] text-[11px] leading-[14px] text-app-faint">{sub}</div>}
        </div>
      )}
    </div>
  );
}

/** Horizontal visual node flow diagram (e.g. ME ID -> ZK Proof -X- Noctis). */
export interface FlowNode {
  label: string;
  sub?: string;
  icon: GlyphName;
  active?: boolean;
  tone?: "default" | "accent" | "alert" | "ink";
}

export function FlowRail({
  nodes,
  unlinkAfterIndex,
  compact = false,
  className = "",
}: {
  nodes: FlowNode[];
  /** Renders a cobalt/black broken-link divider after this index to signify zero-knowledge unlinkability. */
  unlinkAfterIndex?: number;
  compact?: boolean;
  className?: string;
}) {
  return (
    <div
      className={`flex w-full items-stretch justify-between gap-[8px] phone:flex-col phone:items-stretch phone:gap-[10px] ${className}`}
    >
      {nodes.map((node, idx) => {
        const isAccent = node.tone === "accent" || node.active;
        const isInk = node.tone === "ink";
        const isAlert = node.tone === "alert";
        return (
          <div key={`${node.label}-${idx}`} className="flex min-w-0 flex-1 items-center gap-[8px] phone:flex-col">
            <div
              className={`relative flex w-full min-w-0 flex-1 items-center gap-[10px] ${
                compact ? "px-[12px] py-[10px]" : "px-[14px] py-[14px]"
              } ${
                isAccent
                  ? "bg-arche-accent text-white"
                  : isInk
                    ? "bg-black text-white"
                    : isAlert
                      ? "bg-app-alert/10 text-app-alert"
                      : "bg-white text-black"
              }`}
            >
              <Square tone={isAccent || isInk ? "white" : "accent"} />
              <span
                className={`relative inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center border border-dashed ${
                  isAccent || isInk ? "border-white/50 text-white" : "border-arche-line text-arche-accent"
                }`}
              >
                <Glyph name={node.icon} size={16} />
              </span>
              <div className="relative flex min-w-0 flex-col gap-[1px]">
                <span className="arche-mono truncate text-[12px] leading-[15px] font-semibold uppercase tracking-[0.04em]">
                  {node.label}
                </span>
                {node.sub && (
                  <span
                    className={`arche-mono truncate text-[11px] leading-[14px] ${
                      isAccent || isInk ? "text-white/75" : "text-app-muted"
                    }`}
                  >
                    {node.sub}
                  </span>
                )}
              </div>
            </div>

            {idx < nodes.length - 1 && (
              <div className="flex shrink-0 items-center justify-center px-[2px] phone:rotate-90 phone:py-[2px]">
                {unlinkAfterIndex === idx ? (
                  <span
                    title="Unlinkable on-chain via ZK proof"
                    className="inline-flex h-[24px] items-center gap-[4px] border border-dashed border-arche-accent bg-arche-bg px-[6px] text-arche-accent"
                  >
                    <Glyph name="eyeOff" size={12} />
                    <span className="arche-mono text-[9px] font-semibold tracking-[0.06em] uppercase phone:-rotate-90">
                      UNLINK
                    </span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-[2px] text-arche-accent">
                    <span className="inline-block h-px w-[12px] border-t border-dashed border-arche-accent" />
                    <Glyph name="arrow" size={13} />
                  </span>
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Visual 4-node horizontal progress rail for onboarding & multi-step flows. */
export interface StepRailItem {
  id: string;
  label: string;
  sub?: string;
  status: "done" | "active" | "pending" | "blocked";
  icon: GlyphName;
}

export function StepRail({
  steps,
  onSelect,
  className = "",
}: {
  steps: StepRailItem[];
  onSelect?: (id: string) => void;
  className?: string;
}) {
  return (
    <div className={`grid grid-cols-4 gap-[8px] tablet:grid-cols-2 phone:grid-cols-2 ${className}`}>
      {steps.map((s, i) => {
        const isDone = s.status === "done";
        const isActive = s.status === "active";
        const isBlocked = s.status === "blocked";
        const Wrapper = onSelect ? "button" : "div";
        return (
          <Wrapper
            key={s.id}
            {...(onSelect ? { type: "button" as const, onClick: () => onSelect(s.id) } : {})}
            className={`relative flex min-w-0 items-center gap-[10px] px-[12px] py-[11px] text-left transition-colors ${
              onSelect ? "cursor-pointer app-focus" : ""
            } ${
              isDone
                ? "bg-arche-accent text-white"
                : isActive
                  ? "bg-black text-white"
                  : isBlocked
                    ? "bg-app-alert/10 text-app-alert"
                    : "bg-white text-black/65 hover:text-black"
            }`}
          >
            <Square tone={isDone || isActive ? "white" : "accent"} />
            <span
              className={`relative inline-flex h-[28px] w-[28px] shrink-0 items-center justify-center border border-dashed ${
                isDone || isActive ? "border-white/50" : "border-arche-line text-arche-accent"
              }`}
            >
              <Glyph name={isDone ? "check" : s.icon} size={14} />
            </span>
            <div className="relative min-w-0">
              <div className="arche-mono text-[10px] leading-[12px] uppercase tracking-[0.06em] opacity-70">
                0{i + 1}
              </div>
              <div className="arche-mono truncate text-[12px] leading-[15px] font-semibold">
                {s.label}
              </div>
              {s.sub && (
                <div className="arche-mono truncate text-[10px] leading-[13px] opacity-75">{s.sub}</div>
              )}
            </div>
          </Wrapper>
        );
      })}
    </div>
  );
}

/** Visual 3-tier staircase (25 -> 50 -> 100 tUSDT) with on-time payment pips. */
export function TierLadder({
  activeTier = 0,
  onTime = 0,
  limits = ["25", "50", "100"],
  compact = false,
}: {
  activeTier?: number;
  onTime?: number;
  limits?: [string, string, string] | string[];
  compact?: boolean;
}) {
  const stepWidths = ["h-[46px]", "h-[66px]", "h-[86px]"];
  const heightsCompact = ["h-[34px]", "h-[46px]", "h-[58px]"];
  const heights = compact ? heightsCompact : stepWidths;
  const pipsFilled = activeTier >= 2 ? 3 : onTime % 3;

  return (
    <div className="flex w-full items-end gap-[10px]">
      {[0, 1, 2].map((tier) => {
        const limit = limits[tier] ?? (tier === 0 ? "25" : tier === 1 ? "50" : "100");
        const isCurrent = tier === activeTier;
        const isUnlocked = tier < activeTier;
        return (
          <div key={tier} className="flex min-w-0 flex-1 flex-col items-stretch gap-[6px]">
            <div className="flex items-center justify-between">
              <span
                className={`arche-mono text-[10px] uppercase tracking-[0.06em] ${
                  isCurrent ? "font-semibold text-arche-accent" : "text-app-faint"
                }`}
              >
                T{tier}
              </span>
              {isCurrent && tier < 2 && (
                <span className="inline-flex items-center gap-[3px]" aria-label={`${pipsFilled}/3 on-time`}>
                  {[0, 1, 2].map((pip) => (
                    <span
                      key={pip}
                      className={`inline-block h-[6px] w-[6px] border border-arche-accent ${
                        pip < pipsFilled ? "bg-arche-accent" : "bg-transparent"
                      }`}
                    />
                  ))}
                </span>
              )}
              {isUnlocked && <Glyph name="check" size={11} className="text-arche-accent" />}
            </div>
            <div
              className={`relative flex ${heights[tier]} flex-col justify-end p-[10px] ${
                isCurrent
                  ? "bg-arche-accent text-white"
                  : isUnlocked
                    ? "bg-black text-white"
                    : "bg-white text-black"
              }`}
            >
              <Square tone={isCurrent || isUnlocked ? "white" : "accent"} />
              <div className="arche-mono app-num relative text-[16px] leading-none font-semibold phone:text-[14px]">
                {limit}
              </div>
              <div
                className={`arche-mono relative mt-[2px] text-[9px] uppercase tracking-[0.05em] ${
                  isCurrent || isUnlocked ? "text-white/75" : "text-app-faint"
                }`}
              >
                tUSDT
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** Visual miniature bearer-note card for 1 / 10 / 100 tUSDT denominations. */
export function DenomChip({
  denomLabel,
  amount,
  count,
  minSet = 2,
  localCount,
  selected = false,
  onClick,
}: {
  denomLabel: string;
  amount: string;
  count: number;
  minSet?: number;
  localCount?: number;
  selected?: boolean;
  onClick?: () => void;
}) {
  const ready = count >= minSet;
  const fillPct = Math.min(100, (count / Math.max(minSet * 3, 6)) * 100);
  const Wrapper = onClick ? "button" : "div";

  return (
    <Wrapper
      {...(onClick ? { type: "button" as const, onClick } : {})}
      className={`relative flex min-w-0 flex-col justify-between gap-[12px] p-[16px] text-left transition-colors ${
        onClick ? "cursor-pointer app-focus" : ""
      } ${selected ? "bg-arche-accent text-white" : "bg-white text-black hover:bg-arche-accent/[0.04]"}`}
    >
      <Square tone={selected ? "white" : "accent"} />
      <div className="relative flex items-start justify-between gap-[8px]">
        <span
          className={`inline-flex h-[28px] w-[28px] items-center justify-center border border-dashed ${
            selected ? "border-white/50 text-white" : "border-arche-line text-arche-accent"
          }`}
        >
          <Glyph name="note" size={14} />
        </span>
        <span
          className={`arche-mono inline-flex h-[20px] items-center gap-[5px] px-[6px] text-[10px] font-medium uppercase tracking-[0.05em] ${
            selected
              ? "bg-white/15 text-white"
              : ready
                ? "bg-arche-accent/10 text-arche-accent"
                : "bg-app-expired/15 text-app-expired-ink"
          }`}
        >
          <span
            className={`inline-block h-[5px] w-[5px] rounded-full ${
              selected ? "bg-white" : ready ? "bg-arche-accent" : "bg-app-expired"
            }`}
          />
          {ready ? "LIVE" : `${count}/${minSet}`}
        </span>
      </div>

      <div className="relative">
        <div className="arche-mono app-num text-[28px] leading-none font-semibold tracking-[-0.04em]">
          {amount}
        </div>
        <div
          className={`arche-mono mt-[4px] text-[10px] uppercase tracking-[0.06em] ${
            selected ? "text-white/75" : "text-app-faint"
          }`}
        >
          {denomLabel}
        </div>
      </div>

      <div className="relative flex flex-col gap-[5px]">
        <div className={`h-[4px] w-full overflow-hidden ${selected ? "bg-white/25" : "bg-black/8"}`}>
          <div
            className={`h-full ${selected ? "bg-white" : ready ? "bg-arche-accent" : "bg-app-expired"}`}
            style={{ width: `${count > 0 ? Math.max(12, fillPct) : 0}%` }}
          />
        </div>
        <div
          className={`arche-mono flex items-center justify-between text-[10px] uppercase tracking-[0.04em] ${
            selected ? "text-white/80" : "text-app-muted"
          }`}
        >
          <span>{count} notes</span>
          {localCount !== undefined && <span>{localCount} yours</span>}
        </div>
      </div>
    </Wrapper>
  );
}

/** 1-click visual shortcut card for rapid dApp navigation. */
export function QuickTile({
  href,
  icon,
  title,
  metric,
  tag,
  accent = false,
}: {
  href: string;
  icon: GlyphName;
  title: string;
  metric?: ReactNode;
  tag?: string;
  accent?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`arche-hover app-focus group relative flex min-w-0 flex-col justify-between gap-[16px] p-[18px] transition-colors ${
        accent ? "bg-arche-accent text-white" : "bg-white text-black hover:bg-arche-accent hover:text-white"
      }`}
    >
      <Square tone={accent ? "white" : "accent"} />
      <div className="relative flex items-center justify-between gap-[8px]">
        <span
          className={`inline-flex h-[34px] w-[34px] items-center justify-center border border-dashed ${
            accent
              ? "border-white/50 text-white"
              : "border-arche-line text-arche-accent group-hover:border-white/50 group-hover:text-white"
          }`}
        >
          <Glyph name={icon} size={17} />
        </span>
        <span className="inline-flex items-center gap-[4px] opacity-70 transition-transform group-hover:translate-x-[3px] group-hover:opacity-100">
          {tag && (
            <span className="arche-mono text-[10px] uppercase tracking-[0.06em]">{tag}</span>
          )}
          <Glyph name="arrow" size={14} />
        </span>
      </div>
      <div className="relative flex flex-col gap-[2px]">
        <span className="font-serif text-[26px] leading-[26px] tracking-[-0.4px]">{title}</span>
        {metric && (
          <span
            className={`arche-mono app-num text-[12px] leading-[16px] ${
              accent ? "text-white/80" : "text-app-muted group-hover:text-white/80"
            }`}
          >
            {metric}
          </span>
        )}
      </div>
    </Link>
  );
}

/** Compact square metric card with icon and optional progress strip. */
export function MetricTile({
  icon,
  label,
  value,
  unit,
  tone = "default",
  barPct,
}: {
  icon: GlyphName;
  label: string;
  value: ReactNode;
  unit?: string;
  tone?: "default" | "accent" | "alert" | "expired";
  barPct?: number;
}) {
  const valueTone =
    tone === "accent"
      ? "text-arche-accent"
      : tone === "alert"
        ? "text-app-alert"
        : tone === "expired"
          ? "text-app-expired-ink"
          : "text-black";

  return (
    <div className="relative flex min-w-0 flex-col justify-between gap-[10px] bg-white p-[16px]">
      <Square />
      <div className="relative flex items-center justify-between gap-[8px]">
        <span className="arche-mono truncate text-[11px] uppercase tracking-[0.05em] text-app-faint">
          {label}
        </span>
        <Glyph name={icon} size={14} className="text-arche-accent/70" />
      </div>
      <div className={`arche-mono app-num relative flex items-baseline gap-[6px] font-medium ${valueTone}`}>
        <span className="text-[26px] leading-none phone:text-[22px]">{value}</span>
        {unit && <span className="text-[11px] text-app-faint">{unit}</span>}
      </div>
      {barPct !== undefined && (
        <div className="relative h-[3px] w-full overflow-hidden bg-black/8">
          <div
            className="h-full bg-arche-accent"
            style={{ width: `${Math.max(0, Math.min(100, barPct))}%` }}
          />
        </div>
      )}
    </div>
  );
}
