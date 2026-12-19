"use client";

import { fromUtf8, toUtf8 } from "@cosmjs/encoding";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  ActionButton,
  AddressName,
  Badge,
  EmptyState,
  Glyph,
  Loading,
  Panel,
  Skeleton,
  TxStep,
  type TxStepState,
} from "@/components/app/ui";
import { getReadClient, parseContractError } from "@/lib/chain";
import { DEPLOYMENT } from "@/lib/deployment";
import {
  useAddMerchant,
  useMerchants,
  useProtocolConfig,
  useRemoveMerchant,
  useSetPaused,
} from "@/lib/hooks/useNoctis";
import { useNoctisWallet } from "@/lib/wallet";
import { isMeAddress } from "./format";

const PAUSED_QUERY_KEY = ["noctis", "paused"] as const;

/**
 * Reads the contract's `PAUSED: Item<bool>` storage key directly via raw storage query,
 * because `QueryMsg::Config` returns the immutable `Config` struct without `paused`.
 */
async function queryProtocolPaused(): Promise<boolean> {
  const client = await getReadClient();
  const raw = await client.queryContractRaw(
    DEPLOYMENT.contracts.noctis,
    toUtf8("paused"),
  );
  if (!raw || raw.length === 0) return false;
  return JSON.parse(fromUtf8(raw)) === true;
}

function useProtocolPaused() {
  return useQuery({
    queryKey: PAUSED_QUERY_KEY,
    queryFn: queryProtocolPaused,
    staleTime: 10_000,
  });
}

function TrashIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden
      className="shrink-0"
    >
      <path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5" />
    </svg>
  );
}

export function AdminControlsGrid() {
  const qc = useQueryClient();
  const { meAddress, connecting, connectKeplr } = useNoctisWallet();
  const configQuery = useProtocolConfig();
  const pausedQuery = useProtocolPaused();
  const merchantsQuery = useMerchants();

  const setPaused = useSetPaused();
  const addMerchant = useAddMerchant();
  const removeMerchant = useRemoveMerchant();

  const [pauseTx, setPauseTx] = useState<TxStepState>({ status: "idle" });
  const [addTx, setAddTx] = useState<TxStepState>({ status: "idle" });
  const [removeTx, setRemoveTx] = useState<TxStepState>({ status: "idle" });
  const [removingAddr, setRemovingAddr] = useState<string | null>(null);

  const [merchantAddress, setMerchantAddress] = useState("");
  const [merchantName, setMerchantName] = useState("");

  const adminAddress = configQuery.data?.admin;
  const isAdmin = Boolean(meAddress && adminAddress && meAddress === adminAddress);
  const paused = pausedQuery.data;

  const trimmedAddr = merchantAddress.trim();
  const trimmedName = merchantName.trim();
  const addrInvalid = trimmedAddr.length > 0 && !isMeAddress(trimmedAddr);
  const alreadyListed = Boolean(
    trimmedAddr && merchantsQuery.data?.some((m) => m.address === trimmedAddr),
  );
  const canAddMerchant =
    isAdmin &&
    isMeAddress(trimmedAddr) &&
    trimmedName.length > 0 &&
    !addMerchant.isPending;

  async function handleTogglePause() {
    if (!isAdmin || paused === undefined) return;
    const nextPaused = !paused;
    setPauseTx({ status: "signing" });
    try {
      const res = await setPaused.mutateAsync({ paused: nextPaused });
      setPauseTx({ status: "done", hash: res.txHash });
      await qc.invalidateQueries({ queryKey: PAUSED_QUERY_KEY });
    } catch (err) {
      setPauseTx({ status: "failed", message: parseContractError(err) });
    }
  }

  async function handleAddMerchant(event: React.FormEvent) {
    event.preventDefault();
    if (!canAddMerchant) return;
    setAddTx({ status: "signing" });
    try {
      const res = await addMerchant.mutateAsync({
        address: trimmedAddr,
        name: trimmedName,
      });
      setAddTx({ status: "done", hash: res.txHash });
      setMerchantAddress("");
      setMerchantName("");
    } catch (err) {
      setAddTx({ status: "failed", message: parseContractError(err) });
    }
  }

  async function handleRemoveMerchant(address: string) {
    if (!isAdmin || removeMerchant.isPending) return;
    setRemovingAddr(address);
    setRemoveTx({ status: "signing" });
    try {
      const res = await removeMerchant.mutateAsync({ address });
      setRemoveTx({ status: "done", hash: res.txHash });
    } catch (err) {
      setRemoveTx({ status: "failed", message: parseContractError(err) });
    } finally {
      setRemovingAddr(null);
    }
  }

  return (
    <div className="grid grid-cols-12 gap-[20px]">
      {/* Protocol Pause Switch */}
      <Panel
        eyebrow="CIRCUIT BREAKER"
        title="Protocol Pause"
        aside={
          isAdmin ? (
            <Badge tone="accent">ADMIN</Badge>
          ) : (
            <Badge tone="neutral">READ-ONLY</Badge>
          )
        }
        className="col-span-5 tablet:col-span-12 phone:col-span-12"
      >
        <div className="flex flex-1 flex-col justify-between gap-[16px]">
          {/* Giant Visual Lock/Unlock Status Indicator */}
          <div
            className={`flex flex-col items-center justify-center gap-[10px] border border-dashed px-[20px] py-[26px] ${
              pausedQuery.isLoading
                ? "border-arche-line bg-white text-app-faint"
                : paused
                  ? "border-app-alert bg-app-alert/8 text-app-alert"
                  : "border-arche-accent bg-arche-accent/6 text-arche-accent"
            }`}
          >
            <span
              className={`inline-flex h-[58px] w-[58px] items-center justify-center border border-dashed ${
                pausedQuery.isLoading
                  ? "border-arche-line bg-app-wash"
                  : paused
                    ? "border-app-alert bg-white"
                    : "border-arche-accent bg-white"
              }`}
            >
              <Glyph name={paused ? "lock" : "unlock"} size={28} />
            </span>
            <span className="arche-mono text-[24px] leading-none font-semibold tracking-[0.06em] uppercase">
              {pausedQuery.isLoading ? "…" : paused ? "PAUSED" : "ACTIVE"}
            </span>
            <span className="arche-mono text-[10px] uppercase tracking-[0.06em] text-app-muted">
              {paused ? "New credit halted" : "Withdrawals & credit open"}
            </span>
          </div>

          {/* Compact Signer Strip */}
          <dl className="arche-mono flex flex-col gap-[6px] border border-dashed border-arche-line bg-white px-[12px] py-[10px] text-[11px]">
            <div className="flex items-center justify-between gap-[8px]">
              <dt className="text-app-faint">Admin</dt>
              <dd className="text-black">
                {adminAddress ? (
                  <AddressName address={adminAddress} head={8} tail={5} />
                ) : (
                  <Skeleton className="h-[12px] w-[100px]" />
                )}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-[8px]">
              <dt className="text-app-faint">Wallet</dt>
              <dd className="text-black">
                {meAddress ? (
                  <AddressName address={meAddress} head={8} tail={5} />
                ) : (
                  <button
                    type="button"
                    disabled={connecting}
                    onClick={() => void connectKeplr()}
                    className="app-link cursor-pointer text-arche-accent"
                  >
                    {connecting ? "Connecting…" : "Connect Keplr"}
                  </button>
                )}
              </dd>
            </div>
          </dl>

          {pausedQuery.isError && (
            <span role="alert" className="arche-mono text-[11px] text-app-alert">
              {parseContractError(pausedQuery.error)}
            </span>
          )}

          {pauseTx.status !== "idle" && (
            <ol>
              <TxStep
                index={1}
                label={paused ? "set_paused(false)" : "set_paused(true)"}
                state={pauseTx}
              />
            </ol>
          )}

          <ActionButton
            size="large"
            tone={paused ? "accent" : "primary"}
            label={
              setPaused.isPending
                ? "Signing…"
                : paused
                  ? "Resume protocol"
                  : "Pause new credit"
            }
            hoverLabel={
              setPaused.isPending
                ? "Check Keplr"
                : paused
                  ? "set_paused(false)"
                  : "set_paused(true)"
            }
            disabled={!isAdmin || paused === undefined || setPaused.isPending}
            onClick={() => void handleTogglePause()}
            className="self-start"
          />
        </div>
      </Panel>

      {/* Merchant Allowlist Management */}
      <Panel
        eyebrow="ALLOWLIST"
        title="Merchants"
        aside={
          <Badge tone="neutral">
            {merchantsQuery.data ? `${merchantsQuery.data.length} LISTED` : "…"}
          </Badge>
        }
        className="col-span-7 tablet:col-span-12 phone:col-span-12"
      >
        <div className="flex flex-1 flex-col gap-[16px]">
          {merchantsQuery.isLoading ? (
            <Loading label="Loading merchants…" className="min-h-[120px]" />
          ) : merchantsQuery.isError ? (
            <EmptyState tone="alert" title="Merchant query failed" className="min-h-[120px]">
              {parseContractError(merchantsQuery.error)}
            </EmptyState>
          ) : !merchantsQuery.data || merchantsQuery.data.length === 0 ? (
            <EmptyState title="No merchants listed" className="min-h-[100px]" />
          ) : (
            <ul className="flex flex-col gap-[8px]">
              {merchantsQuery.data.map((m) => {
                const busyThis = removingAddr === m.address && removeMerchant.isPending;
                return (
                  <li
                    key={m.address}
                    className="flex flex-wrap items-center justify-between gap-[10px] border border-dashed border-arche-line bg-white px-[14px] py-[10px]"
                  >
                    <div className="flex min-w-0 items-center gap-[10px]">
                      <span className="inline-flex h-[32px] w-[32px] shrink-0 items-center justify-center border border-dashed border-arche-line text-arche-accent">
                        <Glyph name="store" size={15} />
                      </span>
                      <div className="flex min-w-0 flex-col gap-[1px]">
                        <span className="arche-mono truncate text-[13px] font-semibold text-black">
                          {m.name}
                        </span>
                        <AddressName address={m.address} head={10} tail={6} />
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={!isAdmin || removeMerchant.isPending}
                      onClick={() => void handleRemoveMerchant(m.address)}
                      aria-label={`Remove ${m.name}`}
                      title={isAdmin ? `Remove ${m.name}` : "Admin only"}
                      className="wl-btn app-focus arche-mono inline-flex h-[32px] shrink-0 cursor-pointer items-center gap-[5px] border border-dashed border-app-alert/50 bg-white px-[10px] text-[10px] font-semibold uppercase tracking-[0.04em] text-app-alert transition-colors hover:border-app-alert hover:bg-app-alert hover:text-white"
                    >
                      <TrashIcon size={13} />
                      {busyThis ? "…" : "Del"}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {removeTx.status !== "idle" && (
            <ol>
              <TxStep index={1} label="remove_merchant" state={removeTx} />
            </ol>
          )}

          {/* Streamlined Inline Add Form */}
          <form
            onSubmit={(e) => void handleAddMerchant(e)}
            className="mt-auto flex flex-col gap-[10px] border-t border-dashed border-arche-line pt-[16px]"
          >
            <div className="grid grid-cols-12 items-end gap-[10px]">
              <label className="col-span-6 flex flex-col gap-[4px] phone:col-span-12">
                <span className="arche-mono text-[10px] uppercase tracking-[0.06em] text-app-muted">
                  Address (me1…)
                </span>
                <input
                  type="text"
                  value={merchantAddress}
                  placeholder="me1…"
                  onChange={(e) => setMerchantAddress(e.target.value)}
                  disabled={addMerchant.isPending}
                  spellCheck={false}
                  className="wl-field h-[44px] bg-white px-[12px] text-[12px]"
                />
              </label>

              <label className="col-span-4 flex flex-col gap-[4px] phone:col-span-8">
                <span className="arche-mono text-[10px] uppercase tracking-[0.06em] text-app-muted">
                  Name
                </span>
                <input
                  type="text"
                  value={merchantName}
                  placeholder="Store name"
                  onChange={(e) => setMerchantName(e.target.value)}
                  disabled={addMerchant.isPending}
                  maxLength={64}
                  className="wl-field h-[44px] bg-white px-[12px] text-[12px]"
                />
              </label>

              <div className="col-span-2 phone:col-span-4">
                <ActionButton
                  type="submit"
                  size="small"
                  tone="primary"
                  label={addMerchant.isPending ? "…" : "Add"}
                  hoverLabel="Save"
                  disabled={!canAddMerchant}
                  className="h-[44px] w-full px-[12px]"
                />
              </div>
            </div>

            {(addrInvalid || alreadyListed) && (
              <span
                className={`arche-mono text-[11px] ${
                  addrInvalid ? "text-app-alert" : "text-arche-accent"
                }`}
              >
                {addrInvalid ? "Invalid bech32 me1 address" : "Updates existing merchant name"}
              </span>
            )}

            {addTx.status !== "idle" && (
              <ol>
                <TxStep index={1} label="add_merchant" state={addTx} />
              </ol>
            )}
          </form>
        </div>
      </Panel>
    </div>
  );
}
