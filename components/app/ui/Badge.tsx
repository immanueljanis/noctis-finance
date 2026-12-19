import type { ReactNode } from "react";

export type BadgeTone = "neutral" | "accent" | "solid" | "alert" | "expired" | "live";

const TONES: Record<BadgeTone, string> = {
  neutral: "border-dashed border-arche-line text-black/70",
  accent: "border-arche-accent text-arche-accent",
  solid: "border-arche-accent bg-arche-accent text-white",
  alert: "border-app-alert bg-app-alert/8 text-app-alert",
  expired: "border-app-expired bg-app-expired/10 text-app-expired-ink",
  live: "border-arche-accent bg-arche-accent/8 text-arche-accent",
};

export function Badge({ tone = "neutral", children, className = "" }: { tone?: BadgeTone; children: ReactNode; className?: string }) {
  return (
    <span
      className={`arche-mono inline-flex h-[22px] shrink-0 items-center gap-[6px] border px-[7px] text-[11px] leading-none font-medium tracking-[0.04em] whitespace-nowrap uppercase ${TONES[tone]} ${className}`}
    >
      {tone === "live" && <span aria-hidden className="app-live size-[6px] rounded-full bg-arche-accent" />}
      {children}
    </span>
  );
}

export function PlanStatusBadge({ status }: { status: "open" | "paid" | "default" }) {
  if (status === "paid") return <Badge tone="accent">Paid</Badge>;
  if (status === "default") return <Badge tone="alert">Default</Badge>;
  return <Badge tone="live">Open</Badge>;
}
