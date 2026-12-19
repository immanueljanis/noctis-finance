"use client";

import { useEffect, useState } from "react";
import { queryPool, queryStats } from "@/lib/chain";
import { DEPLOYMENT } from "@/lib/deployment";
import { formatTusdt } from "@/lib/noctis";
import type { PoolResponse, StatsResponse } from "@/lib/types";
import { Square } from "./primitives/Square";

const POLL_MS = 30_000;

interface LiveSnapshot {
  pool: PoolResponse;
  stats: StatsResponse;
}

function formatShareValue(raw: string): string {
  const n = Number(raw);
  return Number.isFinite(n) ? n.toFixed(4) : "1.0000";
}

function formatTvl(raw: string): string {
  const formatted = formatTusdt(raw, 2);
  const [whole, frac] = formatted.split(".");
  const withCommas = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return frac !== undefined ? `${withCommas}.${frac}` : withCommas;
}

function useLiveProtocol(): LiveSnapshot | null {
  const [data, setData] = useState<LiveSnapshot | null>(null);

  useEffect(() => {
    let active = true;
    const load = () => {
      Promise.all([queryPool(), queryStats()]).then(
        ([pool, stats]) => {
          if (active) setData({ pool, stats });
        },
        () => undefined,
      );
    };
    load();
    const timer = window.setInterval(load, POLL_MS);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return data;
}

export function LiveMetricSkeleton({ variant = "strip" }: { variant?: "strip" | "eyebrow" }) {
  if (variant === "eyebrow") {
    return <span className="app-skel h-[16px] w-[260px] align-middle" aria-hidden />;
  }
  return (
    <div
      data-arche="Live Metric"
      className="relative flex w-full items-center justify-between gap-[20px] bg-arche-bg/85 px-[24px] py-[14px] arche-tablet:flex-wrap phone:flex-col phone:items-start phone:gap-[10px] phone:px-[14px] phone:py-[12px]"
    >
      <Square />
      <span className="arche-eyebrow flex items-center gap-[8px] text-black uppercase">
        <span className="app-live inline-block h-[6px] w-[6px] rounded-full bg-arche-accent" aria-hidden />
        LIVE · {DEPLOYMENT.chainId}
      </span>
      <div className="flex flex-wrap items-center gap-[28px] phone:gap-[14px]">
        <span className="app-skel h-[18px] w-[140px]" aria-hidden />
        <span className="app-skel h-[18px] w-[130px]" aria-hidden />
        <span className="app-skel h-[18px] w-[120px]" aria-hidden />
      </div>
    </div>
  );
}

export function LiveMetric({
  variant = "strip",
  fallback = `LIVE ON ME TESTNET · ${DEPLOYMENT.chainId.toUpperCase()}`,
  className = "",
}: {
  variant?: "strip" | "eyebrow";
  fallback?: string;
  className?: string;
}) {
  const data = useLiveProtocol();

  if (variant === "eyebrow") {
    if (!data) return <p className={className}>{fallback}</p>;
    const share = formatShareValue(data.pool.share_value);
    const tvl = formatTvl(data.pool.value);
    return (
      <p className={className} aria-live="polite">
        LIVE · SHARE {share} tUSDT · TVL {tvl} tUSDT · {data.stats.accounts} ACCOUNTS
      </p>
    );
  }

  return (
    <div
      data-arche="Live Metric"
      aria-live="polite"
      className={`relative flex w-full items-center justify-between gap-[20px] bg-arche-bg/85 px-[24px] py-[14px] arche-tablet:flex-wrap phone:flex-col phone:items-start phone:gap-[10px] phone:px-[14px] phone:py-[12px] ${className}`}
    >
      <Square />
      <div className="relative flex items-center gap-[10px]">
        <span className="app-live inline-block h-[6px] w-[6px] shrink-0 rounded-full bg-arche-accent" aria-hidden />
        <span className="arche-eyebrow text-black uppercase">
          LIVE · {DEPLOYMENT.chainId}
        </span>
      </div>
      <div className="relative flex flex-wrap items-center gap-x-[32px] gap-y-[8px] phone:gap-x-[18px]">
        <div className="flex items-baseline gap-[8px]">
          <span className="arche-mono text-[12px] leading-[16px] text-black/60 uppercase">Share value</span>
          {data ? (
            <span className="arche-mono app-num text-[14px] leading-[20px] font-semibold text-black">
              {formatShareValue(data.pool.share_value)} tUSDT
            </span>
          ) : (
            <span className="app-skel h-[16px] w-[96px]" aria-hidden />
          )}
        </div>
        <div className="flex items-baseline gap-[8px]">
          <span className="arche-mono text-[12px] leading-[16px] text-black/60 uppercase">Pool TVL</span>
          {data ? (
            <span className="arche-mono app-num text-[14px] leading-[20px] font-semibold text-black">
              {formatTvl(data.pool.value)} tUSDT
            </span>
          ) : (
            <span className="app-skel h-[16px] w-[104px]" aria-hidden />
          )}
        </div>
        <div className="flex items-baseline gap-[8px]">
          <span className="arche-mono text-[12px] leading-[16px] text-black/60 uppercase">Active accounts</span>
          {data ? (
            <span className="arche-mono app-num text-[14px] leading-[20px] font-semibold text-arche-accent">
              {data.stats.accounts}
            </span>
          ) : (
            <span className="app-skel h-[16px] w-[42px]" aria-hidden />
          )}
        </div>
      </div>
    </div>
  );
}
