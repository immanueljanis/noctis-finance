"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  Badge,
  DenomChip,
  FlowRail,
  Glyph,
  Loading,
  MetricTile,
  Panel,
  RingGauge,
  Skeleton,
  SplitBar,
  Stat,
  type FlowNode,
  type GlyphName,
  type SplitSegment,
} from "@/components/app/ui";
import { DEPLOYMENT } from "@/lib/deployment";
import {
  useMemberTree,
  useMerchants,
  useNoteTrees,
  usePool,
  useProtocolConfig,
  useProtocolStats,
} from "@/lib/hooks/useNoctis";
import { formatTusdt } from "@/lib/noctis";

const PRIVATE_TRANSFER_HREF = "/account#private-transfer";

function formatShareValue(raw: string | undefined): string {
  if (!raw) return "1.0000";
  const num = Number(raw);
  if (!Number.isFinite(num)) return raw;
  return num.toFixed(4);
}

function toTusdtNumber(raw: string | undefined): number {
  if (!raw) return 0;
  try {
    return Number(BigInt(raw)) / 1_000_000;
  } catch {
    return 0;
  }
}

const NOTE_DENOM_ROWS = [
  { key: "1000000" as const, amount: "1" },
  { key: "10000000" as const, amount: "10" },
  { key: "100000000" as const, amount: "100" },
];

const CHIP =
  "arche-mono app-num inline-flex items-center gap-[5px] border border-dashed border-arche-line bg-white px-[8px] py-[3px] text-[11px] text-app-muted";

function CountChip({ icon, count, label }: { icon: GlyphName; count: number; label: string }) {
  return (
    <span className={CHIP}>
      <Glyph name={icon} size={12} className="text-arche-accent" />
      {count} {label}
    </span>
  );
}

/** The live pool, credit and private transfer numbers of the protocol, read from the chain. */
export function LiveProtocol() {
  const stats = useProtocolStats();
  const config = useProtocolConfig();
  const pool = usePool();
  const memberTree = useMemberTree();
  const noteTrees = useNoteTrees();
  const merchants = useMerchants();

  const minMemberSet = config.data?.min_member_set ?? DEPLOYMENT.params.minMemberSet;
  const minNoteSet = config.data?.min_note_set ?? DEPLOYMENT.params.minNoteSet;

  const poolValueNum = toTusdtNumber(pool.data?.value);
  const poolCashNum = toTusdtNumber(pool.data?.cash);
  const poolOutstandingNum = toTusdtNumber(pool.data?.outstanding);
  const utilPct = poolValueNum > 0 ? Math.min(100, (poolOutstandingNum / poolValueNum) * 100) : 0;
  const liquidPct = poolValueNum > 0 ? Math.min(100, (poolCashNum / poolValueNum) * 100) : 0;

  const memberSize = memberTree.data?.size ?? 0;
  const memberReady = memberSize >= minMemberSet;
  const memberPct = minMemberSet > 0 ? Math.min(100, (memberSize / minMemberSet) * 100) : 0;

  const poolSegments: SplitSegment[] = useMemo(() => {
    const p = pool.data;
    if (!p) return [];
    return [
      {
        key: "cash",
        label: "Free cash",
        value: toTusdtNumber(p.cash),
        displayValue: `${formatTusdt(p.cash)}`,
        tone: "accent",
      },
      {
        key: "outstanding",
        label: "Lent out",
        value: toTusdtNumber(p.outstanding),
        displayValue: `${formatTusdt(p.outstanding)}`,
        tone: "ink",
      },
      {
        key: "written_off",
        label: "Written off",
        value: toTusdtNumber(p.written_off),
        displayValue: `${formatTusdt(p.written_off)}`,
        tone: "hatch",
      },
    ];
  }, [pool.data]);

  const protocolFlow: FlowNode[] = [
    {
      label: "ME ID",
      sub: `${stats.data?.members ?? 0} verified`,
      icon: "user",
    },
    {
      label: "Private proof",
      sub: `${memberSize}/${minMemberSet} members`,
      icon: "cpu",
      tone: memberReady ? "accent" : "default",
    },
    {
      label: "Pay later",
      sub: `${stats.data?.accounts ?? 0} accounts · ${stats.data?.plans ?? 0} plans`,
      icon: "card",
      tone: "ink",
    },
    {
      label: "Lend pool",
      sub: `${merchants.data?.length ?? 0} stores`,
      icon: "pool",
    },
  ];

  const rpcError = pool.error || stats.error;

  const refreshAll = () => {
    void stats.refetch();
    void pool.refetch();
    void memberTree.refetch();
    void noteTrees.refetch();
  };

  return (
    <div className="flex flex-col gap-[16px]">
      {rpcError && (
        <div
          role="alert"
          className="arche-mono flex flex-wrap items-center justify-between gap-[10px] border border-dashed border-app-alert/50 bg-app-alert/5 px-[14px] py-[10px] text-[12px] text-app-alert"
        >
          <span className="inline-flex items-center gap-[8px]">
            <Glyph name="alert" size={14} />
            <span>Chain read failed: {rpcError instanceof Error ? rpcError.message : "Chain unreachable"}</span>
          </span>
          <button
            type="button"
            onClick={refreshAll}
            className="app-focus cursor-pointer border border-dashed border-app-alert px-[10px] py-[3px] text-[11px] uppercase tracking-[0.04em] hover:bg-app-alert hover:text-white"
          >
            Retry
          </button>
        </div>
      )}

      <Panel
        eyebrow="Live protocol"
        title="Pool and credit"
        aside={
          <div className="flex flex-wrap items-center gap-[8px]">
            <CountChip icon="user" count={stats.data?.members ?? 0} label="members" />
            <CountChip icon="key" count={stats.data?.accounts ?? 0} label="accounts" />
            <CountChip icon="card" count={stats.data?.plans ?? 0} label="plans" />
            <button
              type="button"
              onClick={refreshAll}
              aria-label="Refresh live numbers"
              className="app-focus inline-flex h-[26px] w-[26px] cursor-pointer items-center justify-center border border-dashed border-arche-line bg-white text-black transition-colors hover:border-arche-accent hover:text-arche-accent"
            >
              <Glyph name="refresh" size={13} />
            </button>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-[20px] lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-[18px] lg:col-span-7">
            <Stat
              label="Value of 1 share"
              value={pool.isLoading ? <Skeleton className="h-[68px] w-[220px]" /> : formatShareValue(pool.data?.share_value)}
              unit="tUSDT"
              tone="accent"
              size="xl"
              sub={
                pool.data ? (
                  <span className="app-num inline-flex flex-wrap items-center gap-[10px]">
                    <span>Shares: {formatTusdt(pool.data.total_shares)}</span>
                    <span className="text-arche-line">·</span>
                    <span>Pool value: {formatTusdt(pool.data.value)} tUSDT</span>
                  </span>
                ) : (
                  "Reading the pool…"
                )
              }
            />

            <div className="grid grid-cols-4 gap-[10px] tablet:grid-cols-2 phone:grid-cols-2">
              <MetricTile
                icon="layers"
                label="Pool value"
                value={pool.isLoading ? "…" : formatTusdt(pool.data?.value ?? "0", 0)}
                unit="tUSDT"
              />
              <MetricTile
                icon="coins"
                label="Free cash"
                value={pool.isLoading ? "…" : formatTusdt(pool.data?.cash ?? "0", 0)}
                unit="tUSDT"
                tone="accent"
                barPct={liquidPct}
              />
              <MetricTile
                icon="activity"
                label="Lent out"
                value={pool.isLoading ? "…" : formatTusdt(pool.data?.outstanding ?? "0", 0)}
                unit="tUSDT"
                barPct={utilPct}
              />
              <MetricTile
                icon="alert"
                label="Missed payments"
                value={stats.isLoading ? "…" : (stats.data?.defaults ?? 0)}
                tone={(stats.data?.defaults ?? 0) > 0 ? "alert" : "default"}
              />
            </div>
          </div>

          <div className="flex items-center justify-around gap-[16px] border border-dashed border-arche-line bg-white p-[20px] lg:col-span-5">
            {pool.isLoading ? (
              <Loading label="Reading pool ratios…" />
            ) : (
              <>
                <RingGauge
                  value={utilPct}
                  max={100}
                  size={132}
                  stroke={9}
                  center={`${Math.round(utilPct)}%`}
                  label="Pool lent out"
                  sub={`${formatTusdt(pool.data?.outstanding ?? "0", 0)} / ${formatTusdt(pool.data?.value ?? "0", 0)}`}
                  tone={utilPct > 85 ? "expired" : "accent"}
                />
                <RingGauge
                  value={liquidPct}
                  max={100}
                  size={132}
                  stroke={9}
                  center={`${Math.round(liquidPct)}%`}
                  label="Pool free"
                  sub={`${formatTusdt(pool.data?.cash ?? "0", 0)} ready`}
                  tone="ink"
                />
              </>
            )}
          </div>
        </div>
      </Panel>

      <FlowRail nodes={protocolFlow} unlinkAfterIndex={1} compact />

      <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
        <Panel
          className="lg:col-span-6"
          eyebrow="Live protocol"
          title="Where the pool money is"
          aside={
            <Link href="/pool" className="arche-mono app-link inline-flex items-center gap-[4px] text-[12px]">
              <span>Lend</span>
              <Glyph name="arrow" size={12} />
            </Link>
          }
        >
          {pool.isLoading ? (
            <Loading label="Reading the pool split…" />
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-[16px]">
              <SplitBar
                segments={poolSegments}
                height={28}
                showLegend
                ariaLabel="Pool free cash, money lent out, and written-off principal"
              />

              <div className="grid grid-cols-3 gap-[10px] phone:grid-cols-1">
                <div className="border border-dashed border-arche-line bg-white p-[12px]">
                  <div className="arche-mono flex items-center justify-between text-[10px] uppercase tracking-[0.06em] text-app-faint">
                    <span>Lender fees (80%)</span>
                    <Glyph name="coins" size={12} className="text-arche-accent" />
                  </div>
                  <div className="arche-mono app-num mt-[6px] text-[18px] leading-none font-semibold text-arche-accent">
                    {formatTusdt(pool.data?.fees_to_lenders ?? "0")}
                  </div>
                </div>
                <div className="border border-dashed border-arche-line bg-white p-[12px]">
                  <div className="arche-mono flex items-center justify-between text-[10px] uppercase tracking-[0.06em] text-app-faint">
                    <span>Protocol fees (20%)</span>
                    <Glyph name="layers" size={12} className="text-black/60" />
                  </div>
                  <div className="arche-mono app-num mt-[6px] text-[18px] leading-none font-semibold text-black">
                    {formatTusdt(pool.data?.protocol_fees ?? "0")}
                  </div>
                </div>
                <div className="border border-dashed border-arche-line bg-white p-[12px]">
                  <div className="arche-mono flex items-center justify-between text-[10px] uppercase tracking-[0.06em] text-app-faint">
                    <span>Recovered</span>
                    <Glyph name="refresh" size={12} className="text-black/60" />
                  </div>
                  <div className="arche-mono app-num mt-[6px] text-[18px] leading-none font-semibold text-black">
                    {formatTusdt(pool.data?.recovered ?? "0")}
                  </div>
                </div>
              </div>
            </div>
          )}
        </Panel>

        <Panel
          className="lg:col-span-6"
          eyebrow="Live protocol"
          title="Private transfer pool"
          aside={
            <Link href={PRIVATE_TRANSFER_HREF} className="arche-mono app-link inline-flex items-center gap-[4px] text-[12px]">
              <span>Private transfer</span>
              <Glyph name="arrow" size={12} />
            </Link>
          }
        >
          {memberTree.isLoading || noteTrees.isLoading ? (
            <Loading label="Reading the member and note sets…" />
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-[14px]">
              <div className="grid grid-cols-3 gap-[10px] phone:grid-cols-1">
                {NOTE_DENOM_ROWS.map((row) => (
                  <Link key={row.key} href={PRIVATE_TRANSFER_HREF} className="app-focus block transition-opacity hover:opacity-90">
                    <DenomChip
                      amount={row.amount}
                      denomLabel="tUSDT note"
                      count={noteTrees.data?.[row.key]?.size ?? 0}
                      minSet={minNoteSet}
                    />
                  </Link>
                ))}
              </div>

              <div className="border border-dashed border-arche-line bg-white px-[14px] py-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-[8px]">
                  <span className="arche-mono inline-flex items-center gap-[6px] text-[11px] font-medium uppercase tracking-[0.06em] text-black">
                    <Glyph name="cpu" size={13} className="text-arche-accent" />
                    Verified members
                  </span>
                  <div className="flex items-center gap-[8px]">
                    <span className="arche-mono app-num text-[11px] text-app-muted">
                      Tree depth {memberTree.data?.depth ?? 0}
                    </span>
                    <Badge tone={memberReady ? "accent" : "expired"}>
                      {memberReady ? "LIVE" : `${memberSize}/${minMemberSet}`}
                    </Badge>
                  </div>
                </div>
                <div className="mt-[8px] h-[4px] w-full overflow-hidden bg-black/8">
                  <div
                    className={`h-full transition-[width] duration-300 ${memberReady ? "bg-arche-accent" : "bg-app-expired"}`}
                    style={{ width: `${memberSize > 0 ? Math.max(10, memberPct) : 0}%` }}
                  />
                </div>
                {memberTree.data?.root && (
                  <div className="arche-mono mt-[6px] flex items-center justify-between text-[10px] text-app-faint">
                    <span>
                      {memberSize} members · {minMemberSet} needed
                    </span>
                    <span className="truncate" title={memberTree.data.root}>
                      Root {memberTree.data.root.slice(0, 10)}…{memberTree.data.root.slice(-6)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
