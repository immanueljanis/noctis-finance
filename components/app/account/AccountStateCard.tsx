"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { ActionButton, Glyph, Loading, Panel, TxStep, type TxStepState } from "@/components/app/ui";
import { queryAccount } from "@/lib/chain";
import { DEPLOYMENT } from "@/lib/deployment";
import type { AccountStatus } from "@/lib/account-status";
import type { AccountStatusView } from "@/lib/hooks/useAccountStatus";
import {
  useIsRegistered,
  useMemberTree,
  useOpenAnonymousAccount,
  useProtocolConfig,
  useRegisterMeId,
  useRelayerHealth,
  type OpenAccountStep,
} from "@/lib/hooks/useNoctis";
import { useNoctisWallet } from "@/lib/wallet";
import { AccountSummary } from "./AccountSummary";

const KEPLR_URL = "https://www.keplr.app/get";

/**
 * The one card at the top of /account: the next action for the person's status, or the account summary when ready.
 * Once setup starts it stays on screen until the account is ready, because the status moves from `new` to
 * `unopened` in the middle of the run.
 */
export function AccountStateCard({ view }: { view: AccountStatusView }) {
  const [setupStarted, setSetupStarted] = useState(false);
  const { status } = view;

  if (status === "ready" && view.account && view.noctisAddress) {
    return <AccountSummary account={view.account} noctisAddress={view.noctisAddress} />;
  }
  if (status === "new" || status === "unopened" || (setupStarted && status !== "locked" && view.meAddress)) {
    return <SetupFlow status={status} onStart={() => setSetupStarted(true)} />;
  }
  if (status === "no-keplr") return <NoKeplrCard />;
  if (status === "disconnected") return <ConnectCard />;
  if (status === "locked") return <UnlockCard />;
  if (view.failed) {
    return (
      <Panel eyebrow="Account" title="ME testnet did not answer" description="Your account could not be read. Your funds are safe.">
        <ActionButton size="large" tone="secondary" label="Try again" onClick={view.retry} className="self-start" />
      </Panel>
    );
  }
  return (
    <Panel eyebrow="Account" title="Checking your account">
      <Loading label="Reading your account on ME testnet…" />
    </Panel>
  );
}

function NoKeplrCard() {
  return (
    <Panel
      eyebrow="Start"
      title="Install Keplr to start"
      description="Noctis uses the Keplr browser extension to hold your ME ID wallet. Install it, then reload this page."
    >
      <div className="flex flex-wrap items-center gap-[12px]">
        <a href={KEPLR_URL} target="_blank" rel="noreferrer" className="inline-flex">
          <ActionButton tabIndex={-1} size="large" tone="accent" label="Install Keplr" hoverLabel="Opens keplr.app" />
        </a>
        <ActionButton size="large" tone="secondary" label="Reload page" onClick={() => window.location.reload()} />
      </div>
    </Panel>
  );
}

function ConnectCard() {
  const { connecting, connectKeplr } = useNoctisWallet();
  return (
    <Panel
      eyebrow="Start"
      title="Connect your ME ID wallet"
      description="Your ME ID wallet proves you are a verified person. Stores never see it: they only see your private account."
    >
      <ActionButton
        size="large"
        tone="accent"
        label={connecting ? "Connecting…" : "Connect ME ID wallet"}
        hoverLabel={connecting ? "Check Keplr" : "Opens Keplr"}
        disabled={connecting}
        onClick={() => void connectKeplr()}
        className="self-start"
      />
    </Panel>
  );
}

function UnlockCard() {
  const { deriving, deriveIdentity } = useNoctisWallet();
  return (
    <Panel
      eyebrow="Welcome back"
      title="Unlock your account"
      description="Your keys stay only in this browser tab, so a new tab asks you to sign again. It costs no gas."
    >
      <ActionButton
        size="large"
        tone="accent"
        label={deriving ? "Check Keplr…" : "Unlock your account"}
        hoverLabel="Sign in Keplr, no gas"
        disabled={deriving}
        onClick={() => void deriveIdentity()}
        className="self-start"
      />
    </Panel>
  );
}

type StepKey = "keys" | "register" | "open";

const STEPS: readonly { key: StepKey; label: string; detail: string }[] = [
  {
    key: "keys",
    label: "Sign a message in Keplr",
    detail: "Creates your private keys. Keplr asks twice to check that your wallet signs the same way. No gas, nothing sent.",
  },
  {
    key: "register",
    label: "Approve one transaction in Keplr",
    detail: "Proves your ME ID wallet belongs to a verified person. Your ME ID wallet pays a little MEC gas.",
  },
  { key: "open", label: "Your browser builds a privacy proof", detail: "Takes about 10 to 20 seconds. Noctis pays the gas." },
];

const IDLE: TxStepState = { status: "idle" };

/** Waits up to 5 seconds for a committed render that holds `address`, so the open-account hook reads the keys this run derived. */
async function untilRendered(ref: RefObject<string | null>, address: string): Promise<void> {
  for (let i = 0; i < 100 && ref.current !== address; i++) await new Promise((resolve) => setTimeout(resolve, 50));
}

/**
 * Create private account: derive the keys, register the ME ID wallet, then open the account through the relayer.
 * Each run reads the chain first and skips a step that is already done, so a retry resumes at the failed step.
 */
function SetupFlow({ status, onStart }: { status: AccountStatus; onStart: () => void }) {
  const { meAddress, noctisAddress, identityCommitment, deriveIdentity, error: walletError } = useNoctisWallet();
  const isRegistered = useIsRegistered(meAddress);
  const memberTree = useMemberTree();
  const config = useProtocolConfig();
  const relayer = useRelayerHealth();
  const registerMeId = useRegisterMeId();
  const openAccount = useOpenAnonymousAccount();
  const renderedNoctis = useRef(noctisAddress);
  useEffect(() => {
    renderedNoctis.current = noctisAddress;
  }, [noctisAddress]);

  const [firstStatus] = useState(status);
  const [local, setLocal] = useState<Record<StepKey, TxStepState>>({ keys: IDLE, register: IDLE, open: IDLE });
  const [running, setRunning] = useState(false);

  const minMembers = config.data?.min_member_set ?? DEPLOYMENT.params.minMemberSet;
  const members = memberTree.data?.size;
  const known: Record<StepKey, boolean> = { keys: Boolean(noctisAddress), register: isRegistered.data === true, open: false };
  const shown = (key: StepKey): TxStepState =>
    local[key].status !== "idle" ? local[key] : known[key] ? { status: "done" } : IDLE;
  const failedAt = STEPS.findIndex((s) => local[s.key].status === "failed");
  const set = (key: StepKey, state: TxStepState) => setLocal((prev) => ({ ...prev, [key]: state }));

  async function run() {
    if (!meAddress || running) return;
    onStart();
    setRunning(true);
    setLocal((prev) => ({
      keys: prev.keys.status === "failed" ? IDLE : prev.keys,
      register: prev.register.status === "failed" ? IDLE : prev.register,
      open: prev.open.status === "failed" ? IDLE : prev.open,
    }));
    let step: StepKey = "keys";
    try {
      let keys = noctisAddress && identityCommitment ? { noctisAddress, identityCommitment } : null;
      if (!keys) {
        set("keys", { status: "signing" });
        keys = await deriveIdentity();
        if (!keys) throw new Error("Keplr did not sign the message. Try again.");
        set("keys", { status: "done" });
      }

      step = "register";
      const registered = (await isRegistered.refetch({ throwOnError: true })).data;
      if (!registered) {
        set("register", { status: "signing" });
        const res = await registerMeId.mutateAsync({ commitment: keys.identityCommitment });
        set("register", { status: "done", hash: res.txHash });
      }

      step = "open";
      await untilRendered(renderedNoctis, keys.noctisAddress);
      if (await queryAccount(keys.noctisAddress)) {
        set("open", { status: "done" });
        return;
      }
      const size = (await memberTree.refetch({ throwOnError: true })).data?.size ?? 0;
      if (size < minMembers) {
        throw new Error(
          `Noctis needs ${minMembers} verified people before private accounts can open, and ${size} have joined so far. Try again later.`,
        );
      }
      if (relayer.isError) {
        throw new Error("The Noctis service is offline, so it cannot pay the gas now. Try again in a few minutes.");
      }
      set("open", { status: "proving" });
      const res = await openAccount.mutateAsync({
        onStep: (s: OpenAccountStep) => {
          if (s === "relay") set("open", { status: "mining" });
        },
      });
      set("open", { status: "done", hash: res.txHash });
    } catch (err) {
      set(step, { status: "failed", message: err instanceof Error ? err.message : "This step failed. Try again." });
    } finally {
      setRunning(false);
    }
  }

  const unopened = firstStatus === "unopened";
  return (
    <Panel
      eyebrow="Set up"
      title={unopened ? "Finish setting up" : "Create your private account"}
      description={
        unopened
          ? "One step is left. Your browser builds a privacy proof, and Noctis pays the gas."
          : "You do this once. Keplr asks you three times, then your browser does the rest. It takes about one minute."
      }
    >
      <div className="flex flex-col gap-[14px]">
        <ol className="flex flex-col">
          {STEPS.map((s, i) => (
            <TxStep key={s.key} index={i + 1} label={s.label} state={shown(s.key)} detail={s.detail} />
          ))}
        </ol>

        {local.keys.status === "failed" && walletError && (
          <p role="alert" className="arche-mono text-[12px] leading-[18px] text-app-alert">
            {walletError}
          </p>
        )}
        {relayer.isError && (
          <p className="arche-mono inline-flex items-start gap-[8px] text-[12px] leading-[18px] text-app-expired-ink">
            <Glyph name="alert" size={14} className="mt-[2px]" />
            The Noctis service is offline right now, so step 3 cannot finish. Steps 1 and 2 still work.
          </p>
        )}
        {members !== undefined && members < minMembers && (
          <p className="arche-mono inline-flex items-start gap-[8px] text-[12px] leading-[18px] text-app-expired-ink">
            <Glyph name="clock" size={14} className="mt-[2px]" />
            Private accounts open once {minMembers} verified people have joined. {members} have joined so far.
          </p>
        )}

        <ActionButton
          size="large"
          tone="accent"
          label={running ? "Working…" : failedAt >= 0 ? "Try again" : unopened ? "Finish setup" : "Create private account"}
          hoverLabel={running ? "Check Keplr" : failedAt >= 0 ? `Resume at step ${failedAt + 1}` : "About one minute"}
          disabled={running || !meAddress}
          onClick={() => void run()}
          className="self-start"
        />
      </div>
    </Panel>
  );
}
