"use client";

import { useEffect, useState } from "react";
import {
  AddressName,
  Badge,
  Glyph,
  Panel,
  Skeleton,
  TxLink,
  type GlyphName,
} from "@/components/app/ui";
import { Square } from "@/components/arche/primitives/Square";
import { DEPLOYMENT, RELAYER_URL } from "@/lib/deployment";
import { useRelayerHealth } from "@/lib/hooks/useNoctis";
import { UMEC, formatMec } from "@/lib/noctis";
import { formatUtcTime } from "./format";

const STARTUP_CMD = `pnpm --filter noctis-relayer start`;

/** The backend keeps 0.5 MEC for the keeper and stops new fee grants below it. */
const LOW_MEC_UMEC = UMEC / 2n;

function isLowMec(umec: string | null | undefined): boolean {
  if (!umec) return false;
  try {
    return BigInt(umec) < LOW_MEC_UMEC;
  } catch {
    return false;
  }
}

function mecOrDash(umec: string | null | undefined): string {
  return umec ? formatMec(umec, 4) : "—";
}

function StatusDot({ state }: { state: "live" | "warn" | "off" | "loading" }) {
  const color =
    state === "live"
      ? "bg-arche-accent app-live"
      : state === "warn"
        ? "bg-app-expired"
        : state === "off"
          ? "bg-app-alert"
          : "bg-black/25";
  return <span aria-hidden className={`inline-block size-[7px] shrink-0 rounded-full ${color}`} />;
}

function ServiceNodeCard({
  name,
  icon,
  state,
  statusLabel,
  metric,
  unit,
  sub,
  tone = "default",
}: {
  name: string;
  icon: GlyphName;
  state: "live" | "warn" | "off" | "loading";
  statusLabel: string;
  metric: React.ReactNode;
  unit?: string;
  sub?: React.ReactNode;
  tone?: "default" | "accent" | "alert" | "expired";
}) {
  const metricColor =
    tone === "accent"
      ? "text-arche-accent"
      : tone === "alert"
        ? "text-app-alert"
        : tone === "expired"
          ? "text-app-expired-ink"
          : "text-black";

  return (
    <div className="relative flex min-w-0 flex-col justify-between gap-[14px] bg-white p-[18px]">
      <Square />
      <div className="relative flex items-center justify-between gap-[8px]">
        <div className="flex items-center gap-[8px]">
          <span className="inline-flex h-[30px] w-[30px] shrink-0 items-center justify-center border border-dashed border-arche-line text-arche-accent">
            <Glyph name={icon} size={15} />
          </span>
          <span className="arche-mono text-[12px] font-semibold uppercase tracking-[0.05em] text-black">
            {name}
          </span>
        </div>
        <span className="arche-mono inline-flex items-center gap-[5px] text-[10px] font-medium uppercase tracking-[0.06em] text-app-muted">
          <StatusDot state={state} />
          {statusLabel}
        </span>
      </div>

      <div className={`arche-mono app-num relative flex items-baseline gap-[6px] font-medium ${metricColor}`}>
        <span className="text-[30px] leading-none phone:text-[24px]">{metric}</span>
        {unit && <span className="text-[11px] uppercase text-app-faint">{unit}</span>}
      </div>

      {sub && (
        <div className="arche-mono relative flex flex-wrap items-center justify-between gap-[6px] border-t border-dashed border-arche-line pt-[10px] text-[11px] text-app-muted">
          {sub}
        </div>
      )}
    </div>
  );
}

export function RelayerHealthPanel() {
  const healthQuery = useRelayerHealth();
  const [copiedCmd, setCopiedCmd] = useState(false);

  useEffect(() => {
    if (!copiedCmd) return;
    const t = window.setTimeout(() => setCopiedCmd(false), 1600);
    return () => window.clearTimeout(t);
  }, [copiedCmd]);

  const health = healthQuery.data;
  const isChecking = healthQuery.isLoading;
  const isOnline = Boolean(health?.ok);

  const keeperLoop = health?.loops?.keeper;
  const indexerLoop = health?.loops?.indexer;

  const keeperObj = keeperLoop && typeof keeperLoop === "object" ? keeperLoop : null;
  const indexerObj = indexerLoop && typeof indexerLoop === "object" ? indexerLoop : null;

  const syncedHeight = indexerObj?.height ?? health?.indexer?.lastHeight;
  const indexerAt = indexerObj?.at ?? health?.indexer?.at;
  const indexerAdded = indexerObj?.added ?? health?.indexer?.added;
  const indexerError = indexerObj?.error ?? health?.indexer?.error;

  const keeperResults = keeperObj?.results ?? [];
  const autodebitCount = keeperResults.filter((r) => r.action === "autodebit").length;
  const defaultCount = keeperResults.filter((r) => r.action === "mark_default").length;

  const copyCommand = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(STARTUP_CMD).then(() => setCopiedCmd(true));
  };

  return (
    <Panel
      eyebrow="INFRASTRUCTURE · LIVE"
      title="Service Nodes"
      aside={
        <div className="flex flex-wrap items-center gap-[8px]">
          {isChecking ? (
            <Badge tone="neutral">Polling</Badge>
          ) : isOnline ? (
            <Badge tone="live">Online</Badge>
          ) : (
            <Badge tone="alert">Offline</Badge>
          )}
          <button
            type="button"
            disabled={healthQuery.isFetching}
            onClick={() => void healthQuery.refetch()}
            aria-label="Refresh service health"
            title="GET /health"
            className="wl-btn app-focus arche-mono inline-flex h-[32px] cursor-pointer items-center gap-[6px] border border-dashed border-arche-line bg-white px-[10px] text-[11px] font-semibold uppercase tracking-[0.04em] text-black transition-colors hover:border-arche-accent hover:text-arche-accent"
          >
            <Glyph
              name="refresh"
              size={13}
              className={healthQuery.isFetching ? "animate-spin" : ""}
            />
            Poll
          </button>
        </div>
      }
    >
      {isChecking ? (
        <div className="grid grid-cols-3 gap-[14px] tablet:grid-cols-1 phone:grid-cols-1">
          <ServiceNodeCard
            name="Relayer HD0"
            icon="cpu"
            state="loading"
            statusLabel="…"
            metric={<Skeleton className="h-[26px] w-[110px]" />}
          />
          <ServiceNodeCard
            name="Keeper HD1"
            icon="refresh"
            state="loading"
            statusLabel="…"
            metric={<Skeleton className="h-[26px] w-[110px]" />}
          />
          <ServiceNodeCard
            name="Indexer DB"
            icon="layers"
            state="loading"
            statusLabel="…"
            metric={<Skeleton className="h-[26px] w-[110px]" />}
          />
        </div>
      ) : isOnline && health ? (
        <div className="flex flex-col gap-[14px]">
          <div className="grid grid-cols-3 gap-[14px] tablet:grid-cols-1 phone:grid-cols-1">
            <ServiceNodeCard
              name="Relayer HD0"
              icon="cpu"
              state={isLowMec(health.balances?.relayer) ? "warn" : "live"}
              statusLabel={isLowMec(health.balances?.relayer) ? "LOW GAS" : "LIVE"}
              metric={mecOrDash(health.balances?.relayer)}
              unit="MEC"
              tone={isLowMec(health.balances?.relayer) ? "alert" : "default"}
              sub={
                <>
                  <AddressName address={health.relayer} head={8} tail={5} />
                  {isLowMec(health.balances?.relayer) && (
                    <span className="text-app-alert">&lt; 0.5 MEC</span>
                  )}
                </>
              }
            />

            <ServiceNodeCard
              name="Keeper HD1"
              icon="refresh"
              state={
                keeperLoop === "off" ? "warn" : keeperObj?.error ? "off" : "live"
              }
              statusLabel={
                keeperLoop === "off"
                  ? "OFF"
                  : keeperObj?.error
                    ? "ERR"
                    : keeperObj?.at
                      ? "ACTIVE"
                      : "INIT"
              }
              metric={mecOrDash(health.balances?.keeper)}
              unit="MEC"
              tone={
                keeperObj?.error || isLowMec(health.balances?.keeper)
                  ? "alert"
                  : keeperLoop === "off"
                    ? "expired"
                    : "accent"
              }
              sub={
                <>
                  <AddressName address={health.keeper} head={8} tail={5} />
                  <span>
                    {keeperLoop === "off"
                      ? "paused"
                      : keeperResults.length > 0
                        ? `${autodebitCount} debit · ${defaultCount} dflt`
                        : formatUtcTime(keeperObj?.at).split(" ")[1] ?? "idle"}
                  </span>
                </>
              }
            />

            <ServiceNodeCard
              name="Indexer DB"
              icon="layers"
              state={
                indexerLoop === "off" ? "warn" : indexerError ? "off" : "live"
              }
              statusLabel={
                indexerLoop === "off"
                  ? "OFF"
                  : indexerError
                    ? "ERR"
                    : `DB ${(health.database ?? "off").toUpperCase()}`
              }
              metric={
                indexerLoop === "off"
                  ? "OFF"
                  : syncedHeight !== undefined
                    ? syncedHeight.toLocaleString("en-US")
                    : "SYNC"
              }
              unit={indexerLoop !== "off" && syncedHeight !== undefined ? "BLK" : undefined}
              tone={
                indexerLoop === "off"
                  ? "expired"
                  : indexerError
                    ? "alert"
                    : "default"
              }
              sub={
                <>
                  <span>{indexerError ? "Indexer error" : `+${indexerAdded ?? 0} last pass`}</span>
                  <span>{indexerAt ? formatUtcTime(indexerAt).split(" ")[1] ?? "" : "—"}</span>
                </>
              }
            />
          </div>

          <div className="flex flex-wrap items-center gap-x-[18px] gap-y-[6px] border-t border-dashed border-arche-line pt-[12px] arche-mono text-[11px] text-app-muted">
            <span>{RELAYER_URL}</span>
            <span className="text-black">{health.chainId}</span>
            <AddressName address={health.noctis} head={8} tail={5} />
          </div>

          {keeperResults.length > 0 && (
            <div className="flex flex-wrap gap-[8px] border-t border-dashed border-arche-line pt-[12px]">
              {keeperResults.slice(0, 6).map((item, idx) => (
                <div
                  key={`${item.action}-${item.account}-${item.plan ?? idx}`}
                  className="arche-mono inline-flex flex-wrap items-center gap-[8px] border border-dashed border-arche-line bg-white px-[10px] py-[6px] text-[11px]"
                >
                  <Badge tone={item.action === "mark_default" ? "alert" : "accent"}>
                    {item.action}
                  </Badge>
                  <AddressName address={item.account} head={6} tail={4} />
                  {item.plan !== undefined && (
                    <span className="text-app-faint">#{item.plan}</span>
                  )}
                  {item.tx && <TxLink hash={item.tx} />}
                  {item.error && <span className="text-app-alert">{item.error}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex flex-col gap-[14px]">
          <div className="grid grid-cols-3 gap-[14px] tablet:grid-cols-1 phone:grid-cols-1">
            <ServiceNodeCard
              name="Relayer HD0"
              icon="cpu"
              state="off"
              statusLabel="OFFLINE"
              metric="—"
              unit="MEC"
              tone="alert"
              sub={<span>{RELAYER_URL}</span>}
            />
            <ServiceNodeCard
              name="Keeper HD1"
              icon="refresh"
              state="off"
              statusLabel="OFFLINE"
              metric="—"
              unit="MEC"
              tone="alert"
              sub={<span>Autodebit / defaults</span>}
            />
            <ServiceNodeCard
              name="Indexer DB"
              icon="layers"
              state="off"
              statusLabel="OFFLINE"
              metric="—"
              unit="BLK"
              tone="alert"
              sub={<span>Direct RPC · {DEPLOYMENT.chainId}</span>}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-[10px] border border-dashed border-arche-line bg-white px-[14px] py-[10px]">
            <div className="flex min-w-0 items-center gap-[10px]">
              <Badge tone="live">Direct RPC</Badge>
              <code className="arche-mono truncate text-[12px] font-medium text-black">
                {STARTUP_CMD}
              </code>
            </div>
            <button
              type="button"
              onClick={copyCommand}
              className="wl-btn app-focus arche-mono inline-flex h-[28px] shrink-0 cursor-pointer items-center gap-[5px] border border-dashed border-arche-line bg-arche-bg px-[10px] text-[10px] font-semibold uppercase tracking-[0.05em] text-arche-accent transition-colors hover:border-arche-accent hover:bg-arche-accent hover:text-white"
            >
              <Glyph name={copiedCmd ? "check" : "note"} size={12} />
              {copiedCmd ? "Copied" : "Copy"}
            </button>
          </div>
        </div>
      )}
    </Panel>
  );
}
