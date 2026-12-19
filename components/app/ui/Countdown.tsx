"use client";

import { useEffect, useState } from "react";

/** Client-only wall-clock ticker (`null` during SSR/prerender for Next.js `cacheComponents`). */
export function useNow(intervalMs = 1_000): number | null {
  const [now, setNow] = useState<number | null>(null);

  useEffect(() => {
    const sync = () => setNow(Date.now());
    const start = window.setTimeout(sync, 0);
    const id = window.setInterval(sync, intervalMs);
    return () => {
      window.clearTimeout(start);
      window.clearInterval(id);
    };
  }, [intervalMs]);

  return now;
}

export function formatCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const days = Math.floor(clamped / 86_400);
  const hours = Math.floor((clamped % 86_400) / 3_600);
  const minutes = Math.floor((clamped % 3_600) / 60);
  const seconds = clamped % 60;
  if (days > 0) return `${days}d ${String(hours).padStart(2, "0")}h`;
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

export type CountdownProps = {
  /** Unix timestamp in seconds when the window or installment expires. */
  targetSeconds: number | undefined;
  /** Highlight in warm expired tone when remaining seconds are at or below this threshold. */
  warnAt?: number;
  /** Label shown once the countdown reaches zero. */
  doneLabel?: string;
  className?: string;
};

export function Countdown({ targetSeconds, warnAt = 30, doneLabel = "Due", className = "" }: CountdownProps) {
  const now = useNow();
  if (targetSeconds === undefined || now === null) {
    return <span className={`arche-mono app-num ${className}`}>–:––</span>;
  }
  const left = Math.max(0, Math.floor(targetSeconds - now / 1_000));
  const warn = left <= warnAt;
  return (
    <span className={`arche-mono app-num ${warn ? "text-app-expired-ink" : ""} ${className}`}>
      {left === 0 ? doneLabel : formatCountdown(left)}
    </span>
  );
}

export type DrainBarProps = {
  /** Explicit remaining fraction in [0, 1]. */
  fraction?: number;
  /** Alternatively compute live remaining fraction from `targetSeconds` and `totalSeconds`. */
  targetSeconds?: number;
  totalSeconds?: number;
  className?: string;
};

export function DrainBar({ fraction, targetSeconds, totalSeconds, className = "" }: DrainBarProps) {
  const now = useNow();
  let ratio = fraction ?? 0;
  if (fraction === undefined && targetSeconds !== undefined && totalSeconds && totalSeconds > 0 && now !== null) {
    const left = Math.max(0, targetSeconds - now / 1_000);
    ratio = Math.min(1, Math.max(0, left / totalSeconds));
  }
  const clamped = Math.min(1, Math.max(0, ratio));

  return (
    <div role="presentation" className={`h-[2px] w-full bg-arche-accent/15 ${className}`}>
      <div
        className={`app-drain h-full origin-left ${clamped < 0.15 ? "bg-app-expired" : "bg-arche-accent"}`}
        style={{ transform: `scaleX(${clamped})` }}
      />
    </div>
  );
}
