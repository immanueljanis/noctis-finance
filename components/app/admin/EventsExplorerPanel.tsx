"use client";

import { useMemo, useState } from "react";
import {
  ActionButton,
  AddressLink,
  Badge,
  EmptyState,
  Glyph,
  Loading,
  Panel,
  TxLink,
  type BadgeTone,
} from "@/components/app/ui";
import { useRelayerEvents } from "@/lib/hooks/useNoctis";
import { formatTusdt } from "@/lib/noctis";
import { getRelayerEvents, type RelayerEvent } from "@/lib/relayer";
import { formatUtcTime, isMeAddress } from "./format";

const PAGE_SIZE = 25;

const ACTION_OPTIONS = [
  "all",
  "register",
  "open_account",
  "checkout",
  "borrow",
  "pay_installment",
  "autodebit",
  "mark_default",
  "pool_deposit",
  "pool_withdraw",
  "top_up",
  "shield_deposit",
  "shield_to_balance",
  "balance_to_shield",
  "shield_withdraw",
  "add_merchant",
  "remove_merchant",
  "set_paused",
] as const;

type ActionFilter = (typeof ACTION_OPTIONS)[number];

const TUSDT_ATTR_KEYS = new Set([
  "amount",
  "price",
  "principal",
  "fee",
  "merchant_fee",
  "net",
  "payout",
  "denom",
  "written_off",
  "recovered",
]);

function actionBadgeTone(action: string): BadgeTone {
  switch (action) {
    case "mark_default":
    case "set_paused":
    case "remove_merchant":
      return "alert";
    case "pay_installment":
    case "autodebit":
    case "add_merchant":
      return "live";
    case "checkout":
    case "borrow":
    case "open_account":
    case "pool_deposit":
    case "pool_withdraw":
      return "accent";
    case "shield_deposit":
    case "shield_to_balance":
    case "balance_to_shield":
    case "shield_withdraw":
      return "solid";
    default:
      return "neutral";
  }
}

function renderAttrValue(key: string, value: string) {
  if (isMeAddress(value)) {
    return <AddressLink address={value} />;
  }
  if (TUSDT_ATTR_KEYS.has(key) && /^\d+$/.test(value)) {
    return <span title={`${value} utusdt`}>${formatTusdt(value)}</span>;
  }
  if (value.length > 20) {
    return (
      <span title={value}>
        {value.slice(0, 8)}…{value.slice(-5)}
      </span>
    );
  }
  return <span>{value}</span>;
}

export function EventsExplorerPanel() {
  const [addressInput, setAddressInput] = useState("");
  const [actionFilter, setActionFilter] = useState<ActionFilter>("all");
  const [extraPages, setExtraPages] = useState<{
    filterKey: string;
    events: RelayerEvent[];
    next: number | null;
  }>({ filterKey: "", events: [], next: null });
  const [loadingMore, setLoadingMore] = useState(false);

  const trimmedAddress = addressInput.trim();
  const addressInvalid = trimmedAddress.length > 0 && !isMeAddress(trimmedAddress);
  const queryAddress = isMeAddress(trimmedAddress) ? trimmedAddress : undefined;
  const queryAction = actionFilter === "all" ? undefined : actionFilter;
  const filterKey = `${queryAddress ?? ""}|${queryAction ?? ""}`;

  const eventsQuery = useRelayerEvents({
    address: queryAddress,
    action: queryAction,
    limit: PAGE_SIZE,
  });

  const matchingExtra = extraPages.filterKey === filterKey ? extraPages : null;

  const events = useMemo(() => {
    const first = eventsQuery.data?.events ?? [];
    if (!matchingExtra || matchingExtra.events.length === 0) return first;
    const seen = new Set(first.map((e) => e.id));
    const merged = [...first];
    for (const ev of matchingExtra.events) {
      if (!seen.has(ev.id)) {
        seen.add(ev.id);
        merged.push(ev);
      }
    }
    return merged;
  }, [eventsQuery.data?.events, matchingExtra]);

  const nextCursor = matchingExtra
    ? matchingExtra.next
    : (eventsQuery.data?.next ?? null);

  const isOffline = Boolean(eventsQuery.data?.offline);
  const hasFilters = Boolean(queryAddress || queryAction);

  async function handleRefresh() {
    setExtraPages({ filterKey, events: [], next: null });
    await eventsQuery.refetch();
  }

  async function handleLoadMore() {
    if (nextCursor === null || loadingMore) return;
    setLoadingMore(true);
    try {
      const page = await getRelayerEvents({
        address: queryAddress,
        action: queryAction,
        before: nextCursor,
        limit: PAGE_SIZE,
      });
      if (!page.offline) {
        setExtraPages((prev) => {
          const base = prev.filterKey === filterKey ? prev.events : [];
          return {
            filterKey,
            events: [...base, ...page.events],
            next: page.next ?? null,
          };
        });
      }
    } finally {
      setLoadingMore(false);
    }
  }

  function clearFilters() {
    setAddressInput("");
    setActionFilter("all");
    setExtraPages({ filterKey: "|", events: [], next: null });
  }

  return (
    <Panel
      eyebrow="INDEXER STREAM"
      title="Contract Events"
      aside={
        isOffline ? (
          <Badge tone="alert">Offline</Badge>
        ) : (
          <Badge tone="neutral">{events.length} ROWS</Badge>
        )
      }
    >
      {/* Compact Filter Toolbar */}
      <div className="mb-[14px] flex flex-wrap items-center gap-[8px]">
        <div className="relative flex min-w-[220px] flex-1 items-center phone:w-full">
          <input
            type="text"
            value={addressInput}
            aria-label="Filter by me1 address"
            placeholder="me1… address"
            onChange={(e) => setAddressInput(e.target.value)}
            spellCheck={false}
            className="wl-field h-[38px] w-full bg-white px-[12px] text-[12px]"
          />
        </div>

        <select
          value={actionFilter}
          aria-label="Filter by contract action"
          onChange={(e) => setActionFilter(e.target.value as ActionFilter)}
          className="wl-field h-[38px] cursor-pointer bg-white px-[10px] text-[12px] phone:flex-1"
        >
          {ACTION_OPTIONS.map((act) => (
            <option key={act} value={act}>
              {act === "all" ? "all actions" : act}
            </option>
          ))}
        </select>

        {hasFilters && (
          <button
            type="button"
            onClick={clearFilters}
            className="wl-btn app-focus arche-mono inline-flex h-[38px] cursor-pointer items-center border border-dashed border-arche-line bg-white px-[10px] text-[11px] uppercase tracking-[0.04em] text-app-muted hover:border-black hover:text-black"
          >
            Clear
          </button>
        )}

        <button
          type="button"
          disabled={eventsQuery.isFetching}
          onClick={() => void handleRefresh()}
          aria-label="Refresh events"
          title="GET /events"
          className="wl-btn app-focus inline-flex h-[38px] w-[38px] shrink-0 cursor-pointer items-center justify-center border border-dashed border-arche-line bg-white text-arche-accent transition-colors hover:border-arche-accent hover:bg-arche-accent hover:text-white"
        >
          <Glyph
            name="refresh"
            size={15}
            className={eventsQuery.isFetching ? "animate-spin" : ""}
          />
        </button>
      </div>

      {addressInvalid && (
        <div className="mb-[12px] arche-mono text-[11px] text-app-alert">
          Valid bech32 me1 address required
        </div>
      )}

      {/* Sleek Scannable Event Rows */}
      {eventsQuery.isLoading ? (
        <Loading label="Loading events…" className="min-h-[100px]" />
      ) : isOffline ? (
        <div className="flex flex-wrap items-center justify-between gap-[10px] border border-dashed border-arche-line bg-white px-[14px] py-[12px]">
          <span className="arche-mono inline-flex items-center gap-[8px] text-[12px] text-app-muted">
            <Glyph name="alert" size={14} className="text-app-alert" />
            Relayer or Postgres offline
          </span>
          <ActionButton
            tone="secondary"
            size="small"
            label="Retry"
            hoverLabel="GET /events"
            onClick={() => void handleRefresh()}
          />
        </div>
      ) : events.length === 0 ? (
        <EmptyState
          className="min-h-[100px]"
          title={hasFilters ? "No matching events" : "No events indexed"}
          action={
            hasFilters ? (
              <ActionButton
                tone="secondary"
                size="small"
                label="Clear"
                onClick={clearFilters}
              />
            ) : undefined
          }
        />
      ) : (
        <div className="flex flex-col">
          <ul className="flex flex-col border-t border-dashed border-arche-line">
            {events.map((ev) => {
              const attrEntries = Object.entries(ev.attrs).filter(([k]) => k !== "action");
              const timeShort = formatUtcTime(ev.time).split(" ")[1] ?? "";
              return (
                <li
                  key={ev.id}
                  className="flex flex-wrap items-center justify-between gap-x-[14px] gap-y-[6px] border-b border-dashed border-arche-line bg-white px-[12px] py-[10px] arche-mono text-[12px]"
                >
                  <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-[12px] gap-y-[6px]">
                    <span className="app-num inline-flex items-baseline gap-[6px] shrink-0">
                      <span className="font-semibold text-black">
                        #{ev.height.toLocaleString("en-US")}
                      </span>
                      <span className="text-[10px] text-app-faint">{timeShort}</span>
                    </span>

                    <Badge tone={actionBadgeTone(ev.action)}>
                      {ev.action || "wasm"}
                    </Badge>

                    {attrEntries.length > 0 && (
                      <div className="flex flex-wrap items-center gap-x-[10px] gap-y-[3px] text-[11px]">
                        {attrEntries.map(([k, v]) => (
                          <span key={k} className="inline-flex items-baseline gap-[3px]">
                            <span className="text-app-faint">{k}=</span>
                            <span className="text-black">{renderAttrValue(k, v)}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="shrink-0">
                    <TxLink hash={ev.tx} />
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex flex-wrap items-center justify-between gap-[10px] pt-[14px]">
            <span className="arche-mono app-num text-[11px] uppercase tracking-[0.04em] text-app-faint">
              {events.length} shown{nextCursor !== null ? ` · #${nextCursor}` : ""}
            </span>
            {nextCursor !== null && (
              <ActionButton
                tone="secondary"
                size="small"
                label={loadingMore ? "Loading…" : "Load more"}
                hoverLabel={`before=${nextCursor}`}
                disabled={loadingMore}
                onClick={() => void handleLoadMore()}
              />
            )}
          </div>
        </div>
      )}
    </Panel>
  );
}
