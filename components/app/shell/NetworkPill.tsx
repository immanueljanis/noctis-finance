"use client";

import Link from "next/link";
import { useProtocolStats, useRelayerHealth } from "@/lib/hooks/useNoctis";

export function NetworkPill() {
  const health = useRelayerHealth();
  const stats = useProtocolStats();

  const status = health.isError
    ? "offline"
    : health.data
      ? health.data.ok
        ? "online"
        : "offline"
      : "syncing";

  const dot =
    status === "online"
      ? "app-live bg-arche-accent"
      : status === "offline"
        ? "bg-app-alert"
        : "bg-black/30";

  const statusTone =
    status === "online"
      ? "text-arche-accent"
      : status === "offline"
        ? "text-app-alert"
        : "text-app-faint";

  const indexer = health.data?.loops?.indexer;
  const height = indexer && typeof indexer === "object" ? indexer.height : undefined;
  const members = stats.data?.members;
  const accounts = stats.data?.accounts;

  const titleParts = [
    "ME Testnet (mechain_400-1)",
    `Relayer ${status}`,
    height !== undefined ? `height ${height.toLocaleString()}` : null,
    members !== undefined && accounts !== undefined ? `${members} members · ${accounts} accounts` : null,
  ].filter(Boolean);

  return (
    <Link
      href="/dashboard"
      className="app-focus relative flex h-[36px] shrink-0 items-center border border-dashed border-arche-line px-[10px] transition-colors hover:border-arche-accent"
      title={titleParts.join(" · ")}
    >
      <span className="arche-mono app-num flex items-center gap-[8px] text-[12px] leading-none font-medium tracking-normal whitespace-nowrap">
        <span aria-hidden className={`size-[6px] shrink-0 rounded-full ${dot}`} />
        <span className="text-black">ME TESTNET</span>
        <span aria-hidden className="opacity-30 phone:hidden">/</span>
        <span className={`uppercase phone:hidden ${statusTone}`}>
          {status === "online" ? "Relayer Live" : status === "offline" ? "Relayer Offline" : "Syncing"}
        </span>
        <span className="sr-only">ME Testnet, relayer {status}</span>
      </span>
    </Link>
  );
}

export function NetworkPillFallback() {
  return (
    <div className="relative flex h-[36px] shrink-0 items-center border border-dashed border-arche-line px-[10px]">
      <span className="arche-mono app-num flex items-center gap-[8px] text-[12px] leading-none font-medium tracking-normal whitespace-nowrap">
        <span aria-hidden className="size-[6px] shrink-0 rounded-full bg-black/30" />
        <span className="text-black">ME TESTNET</span>
      </span>
    </div>
  );
}
