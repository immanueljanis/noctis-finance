"use client";

import {
  AddressName,
  Badge,
  EmptyState,
  Glyph,
  Loading,
  Panel,
  type GlyphName,
} from "@/components/app/ui";
import { Square } from "@/components/arche/primitives/Square";
import { parseContractError } from "@/lib/chain";
import { DEPLOYMENT } from "@/lib/deployment";
import { useProtocolConfig } from "@/lib/hooks/useNoctis";
import { formatTusdt } from "@/lib/noctis";
import { formatBps, formatDuration, formatLimitCompact } from "./format";

function shortCycle(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  if (seconds % 86_400 === 0) return `${seconds / 86_400}d`;
  if (seconds % 3_600 === 0) return `${seconds / 3_600}h`;
  if (seconds % 60 === 0) return `${seconds / 60}m`;
  return formatDuration(seconds).split(" ")[0];
}

function SpecTile({
  icon,
  label,
  value,
  sub,
  accent = false,
}: {
  icon: GlyphName;
  label: string;
  value: string;
  sub?: string;
  accent?: boolean;
}) {
  return (
    <div className="relative flex min-w-0 flex-col justify-between gap-[10px] bg-white p-[15px]">
      <Square />
      <div className="relative flex items-center justify-between gap-[6px]">
        <span className="arche-mono truncate text-[10px] uppercase tracking-[0.06em] text-app-faint">
          {label}
        </span>
        <Glyph name={icon} size={14} className="text-arche-accent/75" />
      </div>
      <div className="relative">
        <div
          className={`arche-mono app-num text-[22px] leading-[24px] font-semibold phone:text-[18px] ${
            accent ? "text-arche-accent" : "text-black"
          }`}
        >
          {value}
        </div>
        {sub && (
          <div className="arche-mono mt-[3px] truncate text-[10px] uppercase tracking-[0.04em] text-app-muted">
            {sub}
          </div>
        )}
      </div>
    </div>
  );
}

export function ProtocolParamsPanel() {
  const configQuery = useProtocolConfig();
  const cfg = configQuery.data;

  const sortedFees = cfg
    ? [...cfg.paylater_fees].sort((a, b) => a.tenor - b.tenor)
    : [];

  return (
    <Panel
      eyebrow="IMMUTABLE CONFIG"
      title="Protocol Specs"
      aside={
        <div className="flex flex-wrap items-center gap-[6px]">
          <Badge tone="neutral">Noctis #{DEPLOYMENT.codeIds.noctis}</Badge>
          <Badge tone="neutral">tUSDT #{DEPLOYMENT.codeIds.tusdt}</Badge>
        </div>
      }
    >
      {configQuery.isLoading ? (
        <Loading label="Reading config…" className="min-h-[120px]" />
      ) : configQuery.isError || !cfg ? (
        <EmptyState tone="alert" title="Config query failed" className="min-h-[120px]">
          {parseContractError(configQuery.error)}
        </EmptyState>
      ) : (
        <div className="flex flex-col gap-[16px]">
          {/* Visual Spec Tiles Grid */}
          <div className="grid grid-cols-4 gap-[12px] tablet:grid-cols-2 phone:grid-cols-2">
            <SpecTile
              icon="shield"
              label="KYC Gate"
              value={`L${cfg.min_kyc_level}+`}
              sub="ME ID"
              accent
            />
            <SpecTile
              icon="clock"
              label="Cycle"
              value={`${shortCycle(cfg.month_seconds)} / mo`}
              sub={`${cfg.month_seconds}s`}
            />
            <SpecTile
              icon="alert"
              label="Grace"
              value={`${shortCycle(cfg.grace_seconds)} grace`}
              sub={`${cfg.grace_seconds}s`}
            />
            <SpecTile
              icon="layers"
              label="Limits"
              value={cfg.limits.map(formatLimitCompact).join("/")}
              sub="tUSDT"
              accent
            />
            <SpecTile
              icon="card"
              label="PayLater"
              value={sortedFees.map((f) => formatBps(f.bps_per_month)).join(" / ")}
              sub={sortedFees.map((f) => `${f.tenor}m`).join(" · ")}
            />
            <SpecTile
              icon="store"
              label="Merchant"
              value={`${formatBps(cfg.merchant_fee_bps)} merch`}
              sub="Checkout fee"
            />
            <SpecTile
              icon="pool"
              label="Lender"
              value={`${formatBps(cfg.lender_share_bps)} lender`}
              sub={`${100 - cfg.lender_share_bps / 100}% treasury`}
              accent
            />
            <SpecTile
              icon="key"
              label="Tree"
              value="d=20"
              sub={`min ${cfg.min_member_set}/${cfg.min_note_set}`}
            />
            <SpecTile
              icon="bolt"
              label="Cash Fee"
              value={`${formatBps(cfg.cash_fee_bps_per_month)}/mo`}
              sub={`Cap ${formatBps(cfg.cash_limit_bps)}`}
            />
            <SpecTile
              icon="note"
              label="Min Pay"
              value={`$${formatTusdt(cfg.min_installment)}`}
              sub="Installment"
            />
            <SpecTile
              icon="activity"
              label="Root Hist"
              value={`${cfg.root_history}`}
              sub="Merkle roots"
            />
            <SpecTile
              icon="coins"
              label="Chain"
              value="ME Test"
              sub={DEPLOYMENT.chainId}
            />
          </div>

          {/* Compact Contract Address Footer Bar */}
          <div className="arche-mono flex flex-wrap items-center justify-between gap-x-[18px] gap-y-[8px] border-t border-dashed border-arche-line pt-[14px] text-[11px]">
            <span className="inline-flex items-center gap-[6px]">
              <span className="uppercase text-app-faint">Admin</span>
              <AddressName address={cfg.admin} head={7} tail={5} />
            </span>
            <span className="inline-flex items-center gap-[6px]">
              <span className="uppercase text-app-faint">Treasury</span>
              <AddressName address={cfg.treasury} head={7} tail={5} />
            </span>
            <span className="inline-flex items-center gap-[6px]">
              <span className="uppercase text-app-faint">tUSDT</span>
              <AddressName address={cfg.tusdt} head={7} tail={5} />
            </span>
            <span className="inline-flex items-center gap-[6px]">
              <span className="uppercase text-app-faint">Noctis</span>
              <AddressName address={DEPLOYMENT.contracts.noctis} head={7} tail={5} />
            </span>
          </div>
        </div>
      )}
    </Panel>
  );
}
