"use client";

import Link from "next/link";
import { useMemo } from "react";
import {
  AddressName,
  Badge,
  Countdown,
  DenomChip,
  FlowRail,
  Glyph,
  Loading,
  MetricTile,
  PageHead,
  Panel,
  PlanStatusBadge,
  QuickTile,
  RingGauge,
  Skeleton,
  SplitBar,
  Stat,
  Table,
  TxLink,
  useNow,
  type BadgeTone,
  type FlowNode,
  type GlyphName,
  type SplitSegment,
} from "@/components/app/ui";
import { DEPLOYMENT, RELAYER_URL } from "@/lib/deployment";
import {
  useAccount,
  useMemberTree,
  useMerchants,
  useNoteTrees,
  useOpenPlans,
  usePool,
  useProtocolConfig,
  useProtocolStats,
  useRelayerEvents,
  useRelayerHealth,
} from "@/lib/hooks/useNoctis";
import { formatTusdt, nextUnpaid } from "@/lib/noctis";
import { useNoctisWallet } from "@/lib/wallet";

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

function formatAgo(isoTime: string, nowMs: number | null): string {
  const ts = Date.parse(isoTime);
  if (!Number.isFinite(ts)) return isoTime;
  if (nowMs === null) return isoTime.slice(11, 19) + " UTC";
  const diffSec = Math.max(0, Math.floor((nowMs - ts) / 1_000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

function actionTone(action: string): BadgeTone {
  const a = action.toLowerCase();
  if (a.includes("default")) return "alert";
  if (a.includes("open_account") || a.includes("register")) return "live";
  if (a.includes("pay") || a.includes("pool") || a.includes("top_up")) return "accent";
  if (a.includes("shield")) return "solid";
  return "neutral";
}

function actionIcon(action: string): GlyphName {
  const a = action.toLowerCase();
  if (a.includes("default")) return "alert";
  if (a.includes("open_account")) return "key";
  if (a.includes("register")) return "user";
  if (a.includes("shield") || a.includes("note")) return "shield";
  if (a.includes("pool") || a.includes("deposit") || a.includes("withdraw")) return "pool";
  if (a.includes("pay") || a.includes("checkout") || a.includes("borrow")) return "card";
  if (a.includes("top_up")) return "coins";
  return "activity";
}

function summarizeEventAttrs(attrs: Record<string, string>): string {
  const parts: string[] = [];
  if (attrs.plan_id) parts.push(`#${attrs.plan_id}`);
  if (attrs.order_id) parts.push(attrs.order_id);
  if (attrs.tenor) parts.push(`${attrs.tenor}m`);
  if (attrs.price) parts.push(`${formatTusdt(attrs.price)} tUSDT`);
  else if (attrs.amount) parts.push(`${formatTusdt(attrs.amount)} tUSDT`);
  else if (attrs.denom) parts.push(`${formatTusdt(attrs.denom)} note`);
  if (attrs.account) parts.push(`${attrs.account.slice(0, 7)}…${attrs.account.slice(-4)}`);
  return parts.length > 0 ? parts.join(" · ") : "tx";
}

const NOTE_DENOM_ROWS = [
  { key: "1000000" as const, amount: "$1", denomLabel: "tUSDT note" },
  { key: "10000000" as const, amount: "$10", denomLabel: "tUSDT note" },
  { key: "100000000" as const, amount: "$100", denomLabel: "tUSDT note" },
];

export function DashboardView() {
  const { noctisAddress } = useNoctisWallet();
  const account = useAccount(noctisAddress);
  const stats = useProtocolStats();
  const config = useProtocolConfig();
  const pool = usePool();
  const memberTree = useMemberTree();
  const noteTrees = useNoteTrees();
  const openPlans = useOpenPlans();
  const merchants = useMerchants();
  const relayerHealth = useRelayerHealth();
  const events = useRelayerEvents({ limit: 12 });
  const nowMs = useNow();

  const merchantMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of merchants.data ?? []) {
      map.set(m.address, m.name);
    }
    return map;
  }, [merchants.data]);

  const minMemberSet = config.data?.min_member_set ?? DEPLOYMENT.params.minMemberSet;
  const minNoteSet = config.data?.min_note_set ?? DEPLOYMENT.params.minNoteSet;
  const graceSeconds = config.data?.grace_seconds ?? DEPLOYMENT.params.graceSeconds;

  const poolValueNum = toTusdtNumber(pool.data?.value);
  const poolCashNum = toTusdtNumber(pool.data?.cash);
  const poolOutstandingNum = toTusdtNumber(pool.data?.outstanding);
  const utilPct = poolValueNum > 0 ? Math.min(100, (poolOutstandingNum / poolValueNum) * 100) : 0;
  const liquidPct = poolValueNum > 0 ? Math.min(100, (poolCashNum / poolValueNum) * 100) : 0;

  const totalShieldedNotes = useMemo(() => {
    if (!noteTrees.data) return 0;
    return NOTE_DENOM_ROWS.reduce((sum, row) => sum + (noteTrees.data?.[row.key]?.size ?? 0), 0);
  }, [noteTrees.data]);

  const memberSize = memberTree.data?.size ?? 0;
  const memberReady = memberSize >= minMemberSet;
  const memberPct = minMemberSet > 0 ? Math.min(100, (memberSize / minMemberSet) * 100) : 0;

  const poolSegments: SplitSegment[] = useMemo(() => {
    const p = pool.data;
    if (!p) return [];
    return [
      {
        key: "cash",
        label: "Cash",
        value: toTusdtNumber(p.cash),
        displayValue: `${formatTusdt(p.cash)}`,
        tone: "accent",
      },
      {
        key: "outstanding",
        label: "Loaned",
        value: toTusdtNumber(p.outstanding),
        displayValue: `${formatTusdt(p.outstanding)}`,
        tone: "ink",
      },
      {
        key: "written_off",
        label: "Written-Off",
        value: toTusdtNumber(p.written_off),
        displayValue: `${formatTusdt(p.written_off)}`,
        tone: "hatch",
      },
    ];
  }, [pool.data]);

  const protocolFlow: FlowNode[] = [
    {
      label: "ME ID",
      sub: `${stats.data?.members ?? 0} members`,
      icon: "user",
    },
    {
      label: "ZK Proof",
      sub: `${memberSize}/${minMemberSet} tree`,
      icon: "cpu",
      tone: memberReady ? "accent" : "default",
    },
    {
      label: "BNPL",
      sub: `${stats.data?.accounts ?? 0} accts · ${stats.data?.plans ?? 0} plans`,
      icon: "card",
      tone: "ink",
    },
    {
      label: "Pool",
      sub: `${merchants.data?.length ?? 0} merchants`,
      icon: "pool",
    },
  ];

  const hasAccount = Boolean(account.data);
  const rpcError = pool.error || stats.error;

  const refreshAll = () => {
    void stats.refetch();
    void pool.refetch();
    void memberTree.refetch();
    void noteTrees.refetch();
    void openPlans.refetch();
    void events.refetch();
  };

  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead
        eyebrow="ME TESTNET · LIVE"
        title="Noctis Overview"
        aside={
          <div className="flex flex-wrap items-center gap-[8px]">
            <Badge tone="live">{DEPLOYMENT.chainId}</Badge>
            <Badge tone={relayerHealth.data ? "accent" : "neutral"}>
              {relayerHealth.data ? "Relayer ON" : "RPC Direct"}
            </Badge>
            <AddressName address={DEPLOYMENT.contracts.noctis} head={6} tail={4} className="text-[11px] text-app-muted" />
            <button
              type="button"
              onClick={refreshAll}
              aria-label="Refresh protocol state"
              className="app-focus inline-flex h-[26px] w-[26px] cursor-pointer items-center justify-center border border-dashed border-arche-line bg-white text-black transition-colors hover:border-arche-accent hover:text-arche-accent"
            >
              <Glyph name="refresh" size={13} />
            </button>
          </div>
        }
      />

      {rpcError && (
        <div
          role="alert"
          className="arche-mono flex flex-wrap items-center justify-between gap-[10px] border border-dashed border-app-alert/50 bg-app-alert/5 px-[14px] py-[10px] text-[12px] text-app-alert"
        >
          <span className="inline-flex items-center gap-[8px]">
            <Glyph name="alert" size={14} />
            <span>RPC error: {rpcError instanceof Error ? rpcError.message : "Chain unreachable"}</span>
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

      {/* 4-Tile Quick Action Dock */}
      <section
        aria-label="Quick actions"
        className="grid grid-cols-4 gap-[12px] tablet:grid-cols-2 phone:grid-cols-2"
      >
        <QuickTile
          href="/account"
          icon="key"
          title="Account"
          accent={!hasAccount}
          tag={hasAccount ? "READY" : "OPEN"}
          metric={
            hasAccount
              ? `Tier ${account.data?.tier ?? 0} · ${formatTusdt(account.data?.free_limit ?? "0", 0)} free`
              : "Start ZK"
          }
        />
        <QuickTile
          href="/checkout"
          icon="card"
          title="Pay Later"
          tag="BNPL"
          metric={openPlans.isLoading ? "…" : `${openPlans.data?.length ?? 0} open plans`}
        />
        <QuickTile
          href="/pool"
          icon="pool"
          title="Lender Pool"
          tag="YIELD"
          metric={pool.isLoading ? "…" : `${formatTusdt(pool.data?.value ?? "0")} TVL`}
        />
        <QuickTile
          href="/shield"
          icon="shield"
          title="Shield"
          tag="NOTES"
          metric={noteTrees.isLoading ? "…" : `${totalShieldedNotes} notes`}
        />
      </section>

      {/* Hero Telemetry Row: Share Value + 4 MetricTiles + 2 RingGauges */}
      <Panel
        eyebrow="Telemetry"
        title="Pool & credit"
        aside={
          <div className="flex items-center gap-[8px]">
            <span className="arche-mono app-num inline-flex items-center gap-[5px] border border-dashed border-arche-line bg-white px-[8px] py-[3px] text-[11px] text-app-muted">
              <Glyph name="user" size={12} className="text-arche-accent" />
              {stats.data?.members ?? 0}
            </span>
            <span className="arche-mono app-num inline-flex items-center gap-[5px] border border-dashed border-arche-line bg-white px-[8px] py-[3px] text-[11px] text-app-muted">
              <Glyph name="key" size={12} className="text-arche-accent" />
              {stats.data?.accounts ?? 0}
            </span>
            <span className="arche-mono app-num inline-flex items-center gap-[5px] border border-dashed border-arche-line bg-white px-[8px] py-[3px] text-[11px] text-app-muted">
              <Glyph name="card" size={12} className="text-arche-accent" />
              {stats.data?.plans ?? 0}
            </span>
          </div>
        }
      >
        <div className="grid grid-cols-1 gap-[20px] lg:grid-cols-12">
          <div className="flex flex-col justify-between gap-[18px] lg:col-span-7">
            <Stat
              label="Share Value"
              value={pool.isLoading ? <Skeleton className="h-[68px] w-[220px]" /> : formatShareValue(pool.data?.share_value)}
              unit="tUSDT / share"
              tone="accent"
              size="xl"
              sub={
                pool.data ? (
                  <span className="app-num inline-flex flex-wrap items-center gap-[10px]">
                    <span>Shares: {formatTusdt(pool.data.total_shares)}</span>
                    <span className="text-arche-line">·</span>
                    <span>NAV: {formatTusdt(pool.data.value)} tUSDT</span>
                  </span>
                ) : (
                  "Syncing pool…"
                )
              }
            />

            <div className="grid grid-cols-4 gap-[10px] tablet:grid-cols-2 phone:grid-cols-2">
              <MetricTile
                icon="layers"
                label="Pool TVL"
                value={pool.isLoading ? "…" : formatTusdt(pool.data?.value ?? "0", 0)}
                unit="tUSDT"
              />
              <MetricTile
                icon="coins"
                label="Cash"
                value={pool.isLoading ? "…" : formatTusdt(pool.data?.cash ?? "0", 0)}
                unit="tUSDT"
                tone="accent"
                barPct={liquidPct}
              />
              <MetricTile
                icon="activity"
                label="Outstanding"
                value={pool.isLoading ? "…" : formatTusdt(pool.data?.outstanding ?? "0", 0)}
                unit="tUSDT"
                barPct={utilPct}
              />
              <MetricTile
                icon="alert"
                label="Defaults"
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
                  label="Pool Utilization"
                  sub={`${formatTusdt(pool.data?.outstanding ?? "0", 0)} / ${formatTusdt(pool.data?.value ?? "0", 0)}`}
                  tone={utilPct > 85 ? "expired" : "accent"}
                />
                <RingGauge
                  value={liquidPct}
                  max={100}
                  size={132}
                  stroke={9}
                  center={`${Math.round(liquidPct)}%`}
                  label="Liquid Ratio"
                  sub={`${formatTusdt(pool.data?.cash ?? "0", 0)} ready`}
                  tone="ink"
                />
              </>
            )}
          </div>
        </div>
      </Panel>

      {/* Protocol Visual Flow Strip */}
      <FlowRail nodes={protocolFlow} unlinkAfterIndex={1} compact />

      {/* 2-Column Pool Split + Shielded Pools */}
      <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
        <Panel
          className="lg:col-span-6"
          eyebrow="Pool Split"
          title="Liquidity & yield"
          aside={
            <Link href="/pool" className="arche-mono app-link inline-flex items-center gap-[4px] text-[12px]">
              <span>Pool</span>
              <Glyph name="arrow" size={12} />
            </Link>
          }
        >
          {pool.isLoading ? (
            <Loading label="Loading pool split…" />
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-[16px]">
              <SplitBar
                segments={poolSegments}
                height={28}
                showLegend
                ariaLabel="Pool cash, outstanding credit, and written-off principal"
              />

              <div className="grid grid-cols-3 gap-[10px] phone:grid-cols-1">
                <div className="border border-dashed border-arche-line bg-white p-[12px]">
                  <div className="arche-mono flex items-center justify-between text-[10px] uppercase tracking-[0.06em] text-app-faint">
                    <span>Fees (80%)</span>
                    <Glyph name="coins" size={12} className="text-arche-accent" />
                  </div>
                  <div className="arche-mono app-num mt-[6px] text-[18px] leading-none font-semibold text-arche-accent">
                    {formatTusdt(pool.data?.fees_to_lenders ?? "0")}
                  </div>
                </div>
                <div className="border border-dashed border-arche-line bg-white p-[12px]">
                  <div className="arche-mono flex items-center justify-between text-[10px] uppercase tracking-[0.06em] text-app-faint">
                    <span>Protocol (20%)</span>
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
          eyebrow="Semaphore v4"
          title="Shielded pools"
          aside={
            <Link href="/shield" className="arche-mono app-link inline-flex items-center gap-[4px] text-[12px]">
              <span>Shield</span>
              <Glyph name="arrow" size={12} />
            </Link>
          }
        >
          {memberTree.isLoading || noteTrees.isLoading ? (
            <Loading label="Reading Merkle trees…" />
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-[14px]">
              <div className="grid grid-cols-3 gap-[10px] phone:grid-cols-1">
                {NOTE_DENOM_ROWS.map((row) => (
                  <Link key={row.key} href="/shield" className="app-focus block transition-opacity hover:opacity-90">
                    <DenomChip
                      amount={row.amount}
                      denomLabel={row.denomLabel}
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
                    Member Tree
                  </span>
                  <div className="flex items-center gap-[8px]">
                    <span className="arche-mono app-num text-[11px] text-app-muted">
                      d{memberTree.data?.depth ?? 0}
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
                      {memberSize} / {minMemberSet} min
                    </span>
                    <span className="truncate" title={memberTree.data.root}>
                      {memberTree.data.root.slice(0, 10)}…{memberTree.data.root.slice(-6)}
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </Panel>
      </div>

      {/* Open Plans & Recent Events */}
      <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
        <Panel
          className="lg:col-span-7"
          eyebrow="Active Book"
          title="Open plans"
          aside={
            <div className="flex items-center gap-[10px]">
              <Badge tone="neutral">{openPlans.data?.length ?? 0}</Badge>
              <Link href="/checkout" className="arche-mono app-link inline-flex items-center gap-[4px] text-[12px]">
                <span>Checkout</span>
                <Glyph name="arrow" size={12} />
              </Link>
            </div>
          }
        >
          {openPlans.isLoading ? (
            <Loading label="Querying open plans…" />
          ) : !openPlans.data || openPlans.data.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-[12px] border border-dashed border-arche-line bg-white px-[16px] py-[14px]">
              <span className="arche-mono inline-flex items-center gap-[8px] text-[12px] text-app-muted">
                <Glyph name="card" size={14} className="text-arche-accent" />
                No open plans
              </span>
              <Link
                href="/checkout"
                className="app-focus arche-mono inline-flex items-center gap-[5px] border border-dashed border-arche-accent px-[10px] py-[5px] text-[11px] uppercase tracking-[0.04em] text-arche-accent hover:bg-arche-accent hover:text-white"
              >
                <span>Pay Later</span>
                <Glyph name="arrow" size={12} />
              </Link>
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Plan</th>
                  <th>Account</th>
                  <th>Type</th>
                  <th className="text-right">Amount</th>
                  <th>Status</th>
                  <th className="text-right">Due</th>
                  <th className="text-right">Go</th>
                </tr>
              </thead>
              <tbody>
                {openPlans.data.map((plan) => {
                  const unpaid = nextUnpaid(plan);
                  const nowSec = nowMs !== null ? Math.floor(nowMs / 1_000) : null;
                  const pastGrace = unpaid && nowSec !== null ? nowSec > unpaid.due + graceSeconds : false;
                  const merchantLabel = plan.merchant ? merchantMap.get(plan.merchant) : undefined;
                  return (
                    <tr key={plan.id}>
                      <td className="font-medium text-black">
                        <span className="inline-flex items-center gap-[6px]">
                          <Glyph
                            name={plan.kind === "paylater" ? "card" : "coins"}
                            size={12}
                            className="text-arche-accent"
                          />
                          <span>#{plan.id}</span>
                        </span>
                        {merchantLabel && (
                          <span className="ml-[6px] text-[11px] font-normal text-app-faint">{merchantLabel}</span>
                        )}
                      </td>
                      <td>
                        <AddressName address={plan.account} head={6} tail={4} className="text-black" />
                      </td>
                      <td>
                        <Badge tone={plan.kind === "paylater" ? "accent" : "neutral"}>
                          {plan.kind === "paylater" ? "BNPL" : "CASH"}
                        </Badge>
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <span className="text-black">{formatTusdt(plan.principal)}</span>
                        <span className="text-app-faint"> +{formatTusdt(plan.fee)}</span>
                      </td>
                      <td>
                        <PlanStatusBadge status={plan.status} />
                      </td>
                      <td className="text-right whitespace-nowrap">
                        {unpaid ? (
                          <Countdown
                            targetSeconds={unpaid.due}
                            warnAt={30}
                            doneLabel={pastGrace ? "Past grace" : "In grace"}
                            className={pastGrace ? "text-app-alert!" : ""}
                          />
                        ) : (
                          <span className="text-app-faint">Paid</span>
                        )}
                      </td>
                      <td className="text-right">
                        <Link
                          href="/checkout"
                          aria-label={`Manage plan ${plan.id}`}
                          className="app-focus inline-flex items-center text-arche-accent hover:opacity-75"
                        >
                          <Glyph name="arrow" size={14} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </Table>
          )}
        </Panel>

        <Panel
          className="lg:col-span-5"
          eyebrow="Indexer"
          title="Live events"
          aside={
            relayerHealth.data?.indexer?.lastHeight ? (
              <span className="arche-mono app-num inline-flex items-center gap-[5px] text-[11px] text-app-muted">
                <Glyph name="activity" size={12} className="text-arche-accent" />
                #{relayerHealth.data.indexer.lastHeight.toLocaleString()}
              </span>
            ) : null
          }
        >
          {events.isLoading ? (
            <Loading label="Checking indexer…" />
          ) : events.data?.offline || events.isError ? (
            <div
              title={RELAYER_URL}
              className="arche-mono flex items-center justify-between gap-[10px] border border-dashed border-arche-line bg-white px-[14px] py-[14px] text-[12px] text-app-muted"
            >
              <span className="inline-flex items-center gap-[8px]">
                <Glyph name="alert" size={14} className="text-app-expired" />
                <span>Relayer offline · RPC live</span>
              </span>
              <Badge tone="neutral">Direct</Badge>
            </div>
          ) : !events.data || events.data.events.length === 0 ? (
            <div className="arche-mono flex items-center gap-[8px] border border-dashed border-arche-line bg-white px-[14px] py-[14px] text-[12px] text-app-muted">
              <Glyph name="clock" size={14} className="text-arche-accent" />
              <span>No indexed events yet</span>
            </div>
          ) : (
            <Table>
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Info</th>
                  <th className="text-right">Tx</th>
                  <th className="text-right">Age</th>
                </tr>
              </thead>
              <tbody>
                {events.data.events.map((ev) => (
                  <tr key={ev.id}>
                    <td>
                      <span className="inline-flex items-center gap-[6px]">
                        <Glyph name={actionIcon(ev.action)} size={12} className="text-arche-accent" />
                        <Badge tone={actionTone(ev.action)}>{ev.action}</Badge>
                      </span>
                    </td>
                    <td className="max-w-[160px] truncate text-black" title={summarizeEventAttrs(ev.attrs)}>
                      {summarizeEventAttrs(ev.attrs)}
                    </td>
                    <td className="text-right">
                      <TxLink hash={ev.tx} />
                    </td>
                    <td className="text-right whitespace-nowrap text-app-muted">{formatAgo(ev.time, nowMs)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          )}
        </Panel>
      </div>
    </div>
  );
}
