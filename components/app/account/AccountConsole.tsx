"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import {
  ActionButton,
  AddressName,
  Badge,
  FlowRail,
  Glyph,
  Loading,
  MetricTile,
  PageHead,
  Panel,
  RingGauge,
  StepRail,
  TierLadder,
  TxLink,
  TxStep,
  shortAddress,
  type FlowNode,
  type StepRailItem,
  type TxStepState,
} from "@/components/app/ui";
import { DEPLOYMENT, RELAYER_URL } from "@/lib/deployment";
import {
  useAccount,
  useFaucet,
  useIsRegistered,
  useMecBalance,
  useMemberTree,
  useOpenAnonymousAccount,
  useProtocolConfig,
  useRegisterMeId,
  useRelayerHealth,
  useRequestFeeGrant,
  useSetAutodebit,
  useTopUpAccount,
  useTusdtBalance,
  type OpenAccountStep,
} from "@/lib/hooks/useNoctis";
import { IDENTITY_TEXT, formatTusdt, parseTusdt } from "@/lib/noctis";
import { useNoctisWallet } from "@/lib/wallet";

function formatMec(umec: string | undefined): string {
  if (!umec) return "0.00";
  try {
    return formatTusdt(umec, 3);
  } catch {
    return "0.00";
  }
}

function toNum(raw: string | undefined): number {
  if (!raw) return 0;
  try {
    return Number(BigInt(raw)) / 1_000_000;
  } catch {
    return 0;
  }
}

function CopyableCode({ value, label }: { value: string; label: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(t);
  }, [copied]);

  const truncated = value.length > 20 ? `${value.slice(0, 8)}…${value.slice(-6)}` : value;

  const onCopy = () => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(value).then(() => setCopied(true));
  };

  return (
    <button
      type="button"
      onClick={onCopy}
      aria-label={copied ? `${label} copied` : `Copy ${label}`}
      title={value}
      className="app-focus arche-mono inline-flex h-[24px] cursor-pointer items-center gap-[6px] border border-dashed border-arche-line bg-white px-[8px] text-[11px] text-black transition-colors hover:border-arche-accent hover:text-arche-accent"
    >
      <Glyph name={copied ? "check" : "key"} size={11} className="text-arche-accent" />
      <span className="app-num">{truncated}</span>
      <span className="text-[10px] uppercase tracking-[0.04em] text-app-faint">{copied ? "ok" : "copy"}</span>
    </button>
  );
}

export function AccountConsole() {
  const { meAddress, noctisAddress } = useNoctisWallet();
  return <AccountConsoleBody key={`${meAddress ?? ""}|${noctisAddress ?? ""}`} />;
}

function AccountConsoleBody() {
  const {
    meAddress,
    connecting,
    keplrAvailable,
    connectKeplr,
    disconnect,
    noctisAddress,
    identityCommitment,
    deriving,
    deriveIdentity,
    error: walletError,
    clearError,
  } = useNoctisWallet();

  const onboardingRef = useRef<HTMLDivElement>(null);

  const isRegistered = useIsRegistered(meAddress);
  const account = useAccount(noctisAddress);
  const meTusdt = useTusdtBalance(meAddress);
  const meMec = useMecBalance(meAddress);
  const noctisTusdt = useTusdtBalance(noctisAddress);
  const memberTree = useMemberTree();
  const config = useProtocolConfig();
  const relayerHealth = useRelayerHealth();

  const meFaucet = useFaucet();
  const noctisFaucet = useFaucet();
  const registerMeId = useRegisterMeId();
  const openAccount = useOpenAnonymousAccount();
  const requestFeeGrant = useRequestFeeGrant();
  const topUp = useTopUpAccount();
  const setAutodebit = useSetAutodebit();

  const [registerState, setRegisterState] = useState<TxStepState>({ status: "idle" });
  const [openState, setOpenState] = useState<TxStepState>({ status: "idle" });
  const [openStepDetail, setOpenStepDetail] = useState<string | undefined>(undefined);
  const [showOnboarding, setShowOnboarding] = useState(false);

  const [topUpAmount, setTopUpAmount] = useState("");
  const [topUpState, setTopUpState] = useState<TxStepState>({ status: "idle" });
  const [autodebitState, setAutodebitState] = useState<TxStepState>({ status: "idle" });

  const hasAccount = Boolean(account.data);
  const accData = account.data;
  const minMemberSet = config.data?.min_member_set ?? DEPLOYMENT.params.minMemberSet;
  const relayerOnline = Boolean(relayerHealth.data);
  const memberSize = memberTree.data?.size ?? 0;

  const handleRegister = async () => {
    setRegisterState({ status: "signing" });
    try {
      const res = await registerMeId.mutateAsync();
      setRegisterState({ status: "done", hash: res.txHash });
    } catch (err) {
      setRegisterState({
        status: "failed",
        message: err instanceof Error ? err.message : "Registration failed.",
      });
    }
  };

  const handleOpenAccount = async () => {
    setOpenState({ status: "proving" });
    setOpenStepDetail("Reading member tree…");
    try {
      const onStep = (step: OpenAccountStep) => {
        if (step === "tree") {
          setOpenState({ status: "proving" });
          setOpenStepDetail("Building LeanIMT…");
        } else if (step === "prove") {
          setOpenState({ status: "proving" });
          setOpenStepDetail("Generating Groth16 proof…");
        } else if (step === "relay") {
          setOpenState({ status: "relaying" });
          setOpenStepDetail("Relaying OpenAccount + fee grant…");
        } else if (step === "done") {
          setOpenStepDetail("Account live · gas grant active");
        }
      };
      const res = await openAccount.mutateAsync({ onStep });
      setOpenState({ status: "done", hash: res.txHash });
    } catch (err) {
      setOpenStepDetail(undefined);
      setOpenState({
        status: "failed",
        message: err instanceof Error ? err.message : "Failed to open anonymous account.",
      });
    }
  };

  const parsedTopUp = parseTusdt(topUpAmount);
  const noctisWalletBalanceBigInt = (() => {
    try {
      return BigInt(noctisTusdt.data ?? "0");
    } catch {
      return 0n;
    }
  })();
  const topUpInsufficient =
    parsedTopUp !== null && parsedTopUp > 0n && parsedTopUp > noctisWalletBalanceBigInt;

  const handleTopUp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedTopUp || parsedTopUp <= 0n || topUpInsufficient) return;
    setTopUpState({ status: "mining" });
    try {
      const res = await topUp.mutateAsync({ amount: parsedTopUp });
      setTopUpState({ status: "done", hash: res.txHash });
      setTopUpAmount("");
    } catch (err) {
      setTopUpState({
        status: "failed",
        message: err instanceof Error ? err.message : "Top up failed.",
      });
    }
  };

  const handleToggleAutodebit = async () => {
    if (!accData) return;
    const next = !accData.account.autodebit;
    setAutodebitState({ status: "mining" });
    try {
      const res = await setAutodebit.mutateAsync({ on: next });
      setAutodebitState({ status: "done", hash: res.txHash });
    } catch (err) {
      setAutodebitState({
        status: "failed",
        message: err instanceof Error ? err.message : "Failed to update autodebit.",
      });
    }
  };

  // Step states for the 4-step ZK Onboarding Flow
  const step1State: TxStepState = meAddress
    ? { status: "done" }
    : connecting
      ? { status: "signing" }
      : { status: "idle" };

  const step2State: TxStepState = noctisAddress
    ? { status: "done" }
    : deriving
      ? { status: "signing" }
      : { status: "idle" };

  const step3State: TxStepState =
    registerState.status !== "idle"
      ? registerState
      : isRegistered.data
        ? { status: "done" }
        : { status: "idle" };

  const step4State: TxStepState =
    openState.status !== "idle"
      ? openState
      : hasAccount
        ? { status: "done" }
        : { status: "idle" };

  const onTimeCount = accData?.account.on_time ?? 0;
  const currentTier = accData?.tier ?? 0;

  const stepRailItems: StepRailItem[] = [
    {
      id: "wallet",
      label: "Wallet",
      sub: meAddress ? shortAddress(meAddress, 5, 4) : keplrAvailable ? "Keplr" : "Missing",
      status: meAddress ? "done" : "active",
      icon: "wallet",
    },
    {
      id: "derive",
      label: "Derive",
      sub: noctisAddress ? shortAddress(noctisAddress, 5, 4) : "Off-chain",
      status: noctisAddress ? "done" : meAddress ? "active" : "pending",
      icon: "key",
    },
    {
      id: "register",
      label: "Register",
      sub: isRegistered.data ? "In tree" : "ME ID",
      status: isRegistered.data || registerState.status === "done" ? "done" : meAddress && noctisAddress ? "active" : "pending",
      icon: "user",
    },
    {
      id: "open",
      label: "ZK Open",
      sub: hasAccount ? `Tier ${currentTier}` : !relayerOnline ? "No relayer" : "Gasless",
      status:
        hasAccount || openState.status === "done"
          ? "done"
          : meAddress && noctisAddress && isRegistered.data
            ? !relayerOnline || (memberTree.data !== undefined && memberSize < minMemberSet)
              ? "blocked"
              : "active"
            : "pending",
      icon: "shield",
    },
  ];

  const identityBridge: FlowNode[] = [
    {
      label: "ME ID",
      sub: meAddress ? shortAddress(meAddress, 6, 4) : "Disconnected",
      icon: "wallet",
      tone: meAddress ? "ink" : "default",
    },
    {
      label: "Semaphore ZK",
      sub: isRegistered.data ? "Tree verified" : `${memberSize}/${minMemberSet} leaves`,
      icon: "cpu",
      tone: hasAccount || isRegistered.data ? "accent" : "default",
    },
    {
      label: "Noctis",
      sub: noctisAddress ? shortAddress(noctisAddress, 6, 4) : "Unlinked",
      icon: "shield",
      tone: hasAccount ? "accent" : noctisAddress ? "ink" : "default",
    },
  ];

  const scrollToOnboarding = () => {
    if (hasAccount) setShowOnboarding(true);
    window.requestAnimationFrame(() => {
      onboardingRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    });
  };

  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead
        eyebrow="ME ID · GROTH16"
        title="Anonymous Account"
        aside={
          <div className="flex flex-wrap items-center gap-[8px]">
            <Badge tone={relayerOnline ? "live" : "expired"}>
              {relayerOnline ? "Relayer ON" : "Relayer OFF"}
            </Badge>
            {hasAccount && (
              <Link href="/checkout" className="inline-flex">
                <ActionButton label="Pay Later" hoverLabel="Open checkout →" tone="accent" size="small" />
              </Link>
            )}
          </div>
        }
      />

      {walletError && (
        <div
          role="alert"
          className="arche-mono flex flex-wrap items-center justify-between gap-[10px] border border-dashed border-app-alert/50 bg-app-alert/5 px-[14px] py-[10px] text-[12px] text-app-alert"
        >
          <span className="inline-flex items-center gap-[8px]">
            <Glyph name="alert" size={14} />
            <span>{walletError}</span>
          </span>
          <button
            type="button"
            onClick={clearError}
            className="app-focus cursor-pointer border border-dashed border-app-alert px-[10px] py-[3px] text-[11px] uppercase tracking-[0.04em] hover:bg-app-alert hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Top Live StepRail */}
      <StepRail steps={stepRailItems} onSelect={scrollToOnboarding} />

      {/* Live Identity Bridge FlowRail */}
      <FlowRail nodes={identityBridge} unlinkAfterIndex={1} compact />

      {/* Dual Identity Cards */}
      <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-2">
        {/* Left: Public ME ID */}
        <Panel
          eyebrow="01 · Public"
          title="ME ID Wallet"
          aside={
            meAddress ? (
              isRegistered.isLoading ? (
                <Badge tone="neutral">Sync…</Badge>
              ) : isRegistered.data ? (
                <Badge tone="accent">KYC · Verified</Badge>
              ) : (
                <Badge tone="neutral">Unregistered</Badge>
              )
            ) : (
              <Badge tone="neutral">Offline</Badge>
            )
          }
        >
          {!meAddress ? (
            <div className="flex flex-1 flex-wrap items-center justify-between gap-[12px] border border-dashed border-arche-line bg-white px-[16px] py-[16px]">
              <span className="arche-mono inline-flex items-center gap-[8px] text-[12px] text-app-muted">
                <Glyph name="wallet" size={15} className="text-arche-accent" />
                {keplrAvailable ? "Keplr · mechain_400-1" : "Keplr missing"}
              </span>
              <ActionButton
                label={connecting ? "Connecting…" : "Connect Keplr"}
                hoverLabel="Connect wallet"
                tone="primary"
                size="small"
                disabled={connecting}
                onClick={() => void connectKeplr()}
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-[14px]">
              <div className="flex flex-wrap items-center justify-between gap-[8px] border-b border-dashed border-arche-line pb-[12px]">
                <AddressName address={meAddress} head={10} tail={6} className="text-[12px] text-black" />
                <button
                  type="button"
                  onClick={disconnect}
                  className="app-focus arche-mono inline-flex cursor-pointer items-center gap-[5px] border border-dashed border-arche-line bg-white px-[9px] py-[4px] text-[10px] uppercase tracking-[0.04em] text-app-muted hover:border-app-alert hover:text-app-alert"
                >
                  <Glyph name="unlink" size={11} />
                  <span>Disconnect</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-[10px]">
                <MetricTile
                  icon="bolt"
                  label="MEC Gas"
                  value={meMec.isLoading ? "…" : formatMec(meMec.data)}
                  unit="MEC"
                />
                <MetricTile
                  icon="coins"
                  label="tUSDT"
                  value={meTusdt.isLoading ? "…" : formatTusdt(meTusdt.data ?? "0")}
                  unit="tUSDT"
                  tone="accent"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-[10px]">
                <ActionButton
                  label={meFaucet.isPending ? "Claiming…" : "1,000 tUSDT Faucet"}
                  hoverLabel="Mint testnet tUSDT"
                  tone="secondary"
                  size="small"
                  disabled={meFaucet.isPending}
                  onClick={() => meFaucet.mutate({ target: "me" })}
                />
                {meFaucet.data && <TxLink hash={meFaucet.data.txHash} label="Faucet tx" />}
              </div>
              {meFaucet.isError && (
                <p className="arche-mono text-[11px] text-app-alert">{meFaucet.error.message}</p>
              )}
            </div>
          )}
        </Panel>

        {/* Right: Anonymous Noctis */}
        <Panel
          eyebrow="02 · Unlinked"
          title="Noctis Account"
          aside={
            noctisAddress ? (
              account.isLoading ? (
                <Badge tone="neutral">Sync…</Badge>
              ) : accData?.account.blocked ? (
                <Badge tone="alert">Blocked</Badge>
              ) : hasAccount ? (
                <Badge tone="live">Active</Badge>
              ) : (
                <Badge tone="neutral">Not Open</Badge>
              )
            ) : (
              <Badge tone="neutral">Not Derived</Badge>
            )
          }
        >
          {!noctisAddress ? (
            <div className="flex flex-1 flex-wrap items-center justify-between gap-[12px] border border-dashed border-arche-line bg-white px-[16px] py-[16px]">
              <span className="arche-mono inline-flex items-center gap-[8px] text-[12px] text-app-muted">
                <Glyph name="key" size={15} className="text-arche-accent" />
                <span>&ldquo;{IDENTITY_TEXT}&rdquo;</span>
              </span>
              <ActionButton
                label={deriving ? "Signing…" : "Derive ID"}
                hoverLabel="Sign off-chain"
                tone="accent"
                size="small"
                disabled={deriving}
                onClick={() => void deriveIdentity()}
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col justify-between gap-[14px]">
              <div className="flex flex-wrap items-center justify-between gap-[8px] border-b border-dashed border-arche-line pb-[12px]">
                <AddressName address={noctisAddress} head={10} tail={6} className="text-[12px] text-black" />
                {identityCommitment && (
                  <CopyableCode value={identityCommitment} label="Semaphore commitment" />
                )}
              </div>

              <div className="grid grid-cols-2 gap-[10px]">
                <MetricTile
                  icon="wallet"
                  label="tUSDT Wallet"
                  value={noctisTusdt.isLoading ? "…" : formatTusdt(noctisTusdt.data ?? "0")}
                  unit="tUSDT"
                />
                <MetricTile
                  icon="layers"
                  label="Prepaid"
                  value={account.isLoading ? "…" : formatTusdt(accData?.account.balance ?? "0")}
                  unit="tUSDT"
                  tone="accent"
                />
              </div>

              <div className="flex flex-wrap items-center gap-[8px]">
                <ActionButton
                  label={noctisFaucet.isPending ? "Claiming…" : "Test Faucet"}
                  hoverLabel="Gasless +1,000"
                  tone="secondary"
                  size="small"
                  disabled={noctisFaucet.isPending || !hasAccount}
                  onClick={() => noctisFaucet.mutate({ target: "noctis" })}
                />
                <ActionButton
                  label={requestFeeGrant.isPending ? "Granting…" : "Fee Grant"}
                  hoverLabel="Repair gas grant"
                  tone="secondary"
                  size="small"
                  disabled={requestFeeGrant.isPending || !hasAccount || !relayerOnline}
                  onClick={() => requestFeeGrant.mutate({ account: noctisAddress })}
                />
                {noctisFaucet.data && <TxLink hash={noctisFaucet.data.txHash} label="Faucet" />}
                {requestFeeGrant.data && <TxLink hash={requestFeeGrant.data.txHash} label="Grant" />}
              </div>
              {noctisFaucet.isError && (
                <p className="arche-mono text-[11px] text-app-alert">{noctisFaucet.error.message}</p>
              )}
              {requestFeeGrant.isError && (
                <p className="arche-mono text-[11px] text-app-alert">{requestFeeGrant.error.message}</p>
              )}
            </div>
          )}
        </Panel>
      </div>

      {/* Active Step Action Panel / Toggleable Drawer */}
      <div ref={onboardingRef}>
        <Panel
          eyebrow="ZK Onboarding"
          title={hasAccount ? "Identity verified" : "Next step"}
          aside={
            hasAccount ? (
              <button
                type="button"
                onClick={() => setShowOnboarding((v) => !v)}
                className="app-focus arche-mono inline-flex cursor-pointer items-center gap-[6px] border border-dashed border-arche-line bg-white px-[10px] py-[5px] text-[11px] uppercase tracking-[0.04em] text-black hover:border-arche-accent hover:text-arche-accent"
              >
                <Glyph name={showOnboarding ? "check" : "sliders"} size={12} />
                <span>{showOnboarding ? "Hide steps" : "Steps (4/4)"}</span>
              </button>
            ) : (
              <Badge tone="live">
                {memberSize}/{minMemberSet} tree
              </Badge>
            )
          }
        >
          {!hasAccount || showOnboarding ? (
            <div className="flex flex-col gap-[14px]">
              {!hasAccount && (
                <div className="flex flex-wrap items-center justify-between gap-[12px] border border-dashed border-arche-line bg-white p-[14px]">
                  <div className="flex items-center gap-[10px]">
                    <span className="inline-flex h-[32px] w-[32px] items-center justify-center border border-dashed border-arche-accent text-arche-accent">
                      <Glyph
                        name={
                          !meAddress
                            ? "wallet"
                            : !noctisAddress
                              ? "key"
                              : !isRegistered.data
                                ? "user"
                                : "shield"
                        }
                        size={16}
                      />
                    </span>
                    <span className="arche-mono text-[12px] text-black">
                      {!meAddress
                        ? "01 · Connect Keplr wallet"
                        : !noctisAddress
                          ? `02 · Sign "${IDENTITY_TEXT}" off-chain`
                          : !isRegistered.data
                            ? "03 · Register commitment on-chain"
                            : "04 · Prove & open gaslessly"}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-[10px]">
                    {!meAddress && (
                      <ActionButton
                        label={connecting ? "Connecting…" : "Connect Keplr"}
                        tone="primary"
                        size="large"
                        disabled={connecting}
                        onClick={() => void connectKeplr()}
                      />
                    )}
                    {meAddress && !noctisAddress && (
                      <ActionButton
                        label={deriving ? "Signing…" : "Derive Identity"}
                        tone="accent"
                        size="large"
                        disabled={deriving}
                        onClick={() => void deriveIdentity()}
                      />
                    )}
                    {meAddress && noctisAddress && !isRegistered.data && (
                      <ActionButton
                        label={registerMeId.isPending ? "Registering…" : "Register ME ID"}
                        hoverLabel="Register commitment"
                        tone="primary"
                        size="large"
                        disabled={registerMeId.isPending || isRegistered.isLoading}
                        onClick={() => void handleRegister()}
                      />
                    )}
                    {meAddress && noctisAddress && isRegistered.data && (
                      <ActionButton
                        label={openAccount.isPending ? "Proving…" : "Open Account Gaslessly"}
                        hoverLabel="Groth16 proof"
                        tone="accent"
                        size="large"
                        disabled={
                          openAccount.isPending ||
                          !relayerOnline ||
                          (memberTree.data !== undefined && memberSize < minMemberSet)
                        }
                        onClick={() => void handleOpenAccount()}
                      />
                    )}
                  </div>
                </div>
              )}

              {!relayerOnline && !hasAccount && (
                <div
                  role="alert"
                  className="arche-mono flex items-center gap-[8px] border border-dashed border-app-expired bg-app-expired/10 px-[12px] py-[8px] text-[12px] text-app-expired-ink"
                >
                  <Glyph name="alert" size={13} />
                  <span>Relayer offline ({RELAYER_URL}) · Step 4 paused</span>
                </div>
              )}

              {meAddress && noctisAddress && isRegistered.data && !hasAccount && memberTree.data && memberSize < minMemberSet && (
                <div className="arche-mono flex items-center gap-[8px] border border-dashed border-app-expired bg-app-expired/10 px-[12px] py-[8px] text-[12px] text-app-expired-ink">
                  <Glyph name="clock" size={13} />
                  <span>Need {minMemberSet} members in tree ({memberSize} now)</span>
                </div>
              )}

              <ol className="flex flex-col">
                <TxStep
                  index={1}
                  label="Connect ME ID Keplr"
                  state={step1State}
                  detail={meAddress ? shortAddress(meAddress, 10, 6) : DEPLOYMENT.chainId}
                />
                <TxStep
                  index={2}
                  label={`Derive identity ("${IDENTITY_TEXT}")`}
                  state={step2State}
                  detail={noctisAddress ? shortAddress(noctisAddress, 10, 6) : "Off-chain signature · 0 gas"}
                />
                <TxStep
                  index={3}
                  label="Register ME ID commitment"
                  state={step3State}
                  skipped={isRegistered.data && registerState.status === "idle" ? "Already in tree" : undefined}
                  detail={`${memberSize}/${minMemberSet} leaves in tree`}
                />
                <TxStep
                  index={4}
                  label="ZK OpenAccount + Fee Grant"
                  state={step4State}
                  detail={
                    openStepDetail ??
                    (hasAccount ? `Tier ${currentTier} active` : "Browser Groth16 · relayer gas grant")
                  }
                />
              </ol>
            </div>
          ) : (
            <div className="arche-mono flex flex-wrap items-center justify-between gap-[10px] text-[12px] text-app-muted">
              <span className="inline-flex items-center gap-[8px]">
                <Glyph name="check" size={14} className="text-arche-accent" />
                <span>4 / 4 complete · Groth16 verified &amp; gas grant active</span>
              </span>
              {openState.status === "done" && openState.hash && (
                <TxLink hash={openState.hash} label="OpenAccount tx" />
              )}
            </div>
          )}
        </Panel>
      </div>

      {/* Credit Standing Visual Dashboard (once account exists) */}
      {account.isLoading && noctisAddress && <Loading label="Syncing credit standing…" />}

      {accData && (
        <div className="flex flex-col gap-[16px]">
          {accData.account.blocked && (
            <div
              role="alert"
              className="arche-mono flex flex-wrap items-center justify-between gap-[10px] border border-dashed border-app-alert bg-app-alert/8 px-[14px] py-[10px] text-[12px] text-app-alert"
            >
              <span className="inline-flex items-center gap-[8px]">
                <Glyph name="lock" size={14} />
                <span>Blocked · {accData.account.default_plans_open} defaulted plan(s) open</span>
              </span>
              <Link href="/checkout" className="app-link inline-flex items-center gap-[4px] font-semibold text-app-alert">
                <span>Repay now</span>
                <Glyph name="arrow" size={12} />
              </Link>
            </div>
          )}

          <div className="grid grid-cols-1 gap-[16px] lg:grid-cols-12">
            {/* Left: TierLadder */}
            <Panel
              className="lg:col-span-4"
              eyebrow="Standing"
              title={`Tier ${accData.tier} Line`}
              aside={
                <Badge tone={accData.account.blocked ? "alert" : "accent"}>
                  {accData.account.blocked ? "Blocked" : `T${accData.tier} / 2`}
                </Badge>
              }
            >
              <div className="flex flex-1 flex-col justify-between gap-[16px]">
                <TierLadder activeTier={accData.tier} onTime={onTimeCount} limits={["25", "50", "100"]} />

                <div className="grid grid-cols-2 gap-[10px]">
                  <div className="border border-dashed border-arche-line bg-white px-[12px] py-[10px]">
                    <div className="arche-mono text-[10px] uppercase tracking-[0.06em] text-app-faint">On-time</div>
                    <div className="arche-mono app-num mt-[4px] text-[20px] leading-none font-semibold text-arche-accent">
                      {onTimeCount}
                    </div>
                  </div>
                  <div className="border border-dashed border-arche-line bg-white px-[12px] py-[10px]">
                    <div className="arche-mono text-[10px] uppercase tracking-[0.06em] text-app-faint">Defaults</div>
                    <div
                      className={`arche-mono app-num mt-[4px] text-[20px] leading-none font-semibold ${
                        accData.account.defaults > 0 ? "text-app-alert" : "text-black"
                      }`}
                    >
                      {accData.account.defaults}
                    </div>
                  </div>
                </div>
              </div>
            </Panel>

            {/* Middle: RingGauges (Credit & Cash Available) */}
            <Panel
              className="lg:col-span-4"
              eyebrow="Limits"
              title="Available"
              aside={
                <span className="arche-mono text-[11px] text-app-muted">
                  Open: {formatTusdt(accData.account.open_principal, 0)}
                </span>
              }
            >
              <div className="flex flex-1 flex-col justify-between gap-[16px]">
                <div className="flex items-center justify-around gap-[12px] border border-dashed border-arche-line bg-white px-[12px] py-[16px]">
                  <RingGauge
                    value={toNum(accData.free_limit)}
                    max={Math.max(1, toNum(accData.limit))}
                    size={112}
                    stroke={8}
                    center={formatTusdt(accData.free_limit, 0)}
                    label="Credit Free"
                    sub={`/ ${formatTusdt(accData.limit, 0)} tUSDT`}
                    tone="accent"
                  />
                  <RingGauge
                    value={toNum(accData.free_cash_limit)}
                    max={Math.max(1, toNum(accData.cash_limit))}
                    size={112}
                    stroke={8}
                    center={formatTusdt(accData.free_cash_limit, 0)}
                    label="Cash Free"
                    sub={accData.tier === 0 ? "Tier 1+" : `/ ${formatTusdt(accData.cash_limit, 0)} tUSDT`}
                    tone={accData.tier === 0 ? "ink" : "accent"}
                  />
                </div>

                <div className="arche-mono flex items-center justify-between border border-dashed border-arche-line bg-white px-[12px] py-[9px] text-[11px]">
                  <span className="text-app-muted">Prepaid Balance</span>
                  <span className="app-num font-semibold text-arche-accent">
                    {formatTusdt(accData.account.balance)} tUSDT
                  </span>
                </div>
              </div>
            </Panel>

            {/* Right: Prepaid Top-Up + Sleek Autodebit Toggle Switch */}
            <Panel
              className="lg:col-span-4"
              eyebrow="Controls"
              title="Top up & Auto"
              aside={
                <Link
                  href="/shield"
                  className="arche-mono inline-flex items-center gap-[4px] border border-dashed border-arche-accent bg-white px-[8px] py-[3px] text-[10px] uppercase tracking-[0.04em] text-arche-accent hover:bg-arche-accent hover:text-white"
                >
                  <Glyph name="shield" size={11} />
                  <span>/shield</span>
                </Link>
              }
            >
              <div className="flex flex-1 flex-col justify-between gap-[16px]">
                <form onSubmit={(e) => void handleTopUp(e)} className="flex flex-col gap-[10px]">
                  <div className="flex items-center justify-between gap-[8px]">
                    <label htmlFor="topup-amount" className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-muted">
                      Prepaid Top-Up
                    </label>
                    <button
                      type="button"
                      onClick={() => setTopUpAmount(formatTusdt(noctisTusdt.data ?? "0", 6).replace(/\.?0+$/, "") || "0")}
                      className="app-focus arche-mono cursor-pointer text-[11px] uppercase text-arche-accent underline decoration-dashed underline-offset-4"
                    >
                      MAX {formatTusdt(noctisTusdt.data ?? "0")}
                    </button>
                  </div>
                  <div className="flex items-center gap-[8px]">
                    <input
                      id="topup-amount"
                      type="text"
                      inputMode="decimal"
                      value={topUpAmount}
                      onChange={(e) => setTopUpAmount(e.target.value)}
                      placeholder="25.00"
                      className="wl-field h-[42px] min-w-0 flex-1 px-[12px] text-[13px]"
                    />
                    <ActionButton
                      type="submit"
                      label={topUp.isPending ? "…" : "Top Up"}
                      hoverLabel="Send"
                      tone="primary"
                      size="small"
                      className="h-[42px]! px-[16px]! pt-[10px]!"
                      disabled={
                        topUp.isPending ||
                        !parsedTopUp ||
                        parsedTopUp <= 0n ||
                        topUpInsufficient
                      }
                    />
                  </div>
                  {topUpInsufficient && (
                    <p className="arche-mono text-[11px] text-app-alert">
                      Exceeds wallet ({formatTusdt(noctisTusdt.data ?? "0")} tUSDT)
                    </p>
                  )}
                  {topUpState.status !== "idle" && (
                    <ol>
                      <TxStep index={1} label="TopUp balance" state={topUpState} />
                    </ol>
                  )}
                </form>

                <div className="flex flex-col gap-[10px] border-t border-dashed border-arche-line pt-[14px]">
                  <div className="flex items-center justify-between gap-[12px] border border-dashed border-arche-line bg-white px-[14px] py-[12px]">
                    <div className="flex items-center gap-[8px]">
                      <Glyph
                        name={accData.account.autodebit ? "bolt" : "clock"}
                        size={15}
                        className={accData.account.autodebit ? "text-arche-accent" : "text-app-faint"}
                      />
                      <div>
                        <div className="arche-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-black">
                          Autodebit
                        </div>
                        <div className="arche-mono text-[10px] text-app-faint">
                          {accData.account.autodebit ? "Keeper ON" : "Manual pay"}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={accData.account.autodebit}
                      aria-label="Toggle autodebit"
                      disabled={setAutodebit.isPending}
                      onClick={() => void handleToggleAutodebit()}
                      className={`app-focus arche-mono inline-flex h-[30px] w-[74px] cursor-pointer items-center border p-[3px] transition-colors disabled:opacity-60 ${
                        accData.account.autodebit
                          ? "justify-end border-arche-accent bg-arche-accent text-white"
                          : "justify-start border-arche-line bg-arche-bg text-app-muted"
                      }`}
                    >
                      <span className="inline-flex h-[22px] items-center bg-white px-[6px] text-[10px] font-semibold uppercase tracking-[0.04em] text-black">
                        {setAutodebit.isPending ? "…" : accData.account.autodebit ? "ON" : "OFF"}
                      </span>
                    </button>
                  </div>

                  {autodebitState.status !== "idle" && (
                    <ol>
                      <TxStep index={1} label="Autodebit" state={autodebitState} />
                    </ol>
                  )}
                </div>
              </div>
            </Panel>
          </div>
        </div>
      )}
    </div>
  );
}
