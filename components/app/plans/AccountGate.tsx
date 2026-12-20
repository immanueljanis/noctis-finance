"use client";

import Link from "next/link";
import { ActionButton, Glyph, type GlyphName } from "@/components/app/ui";
import { Square } from "@/components/arche/primitives/Square";
import type { AccountStatus } from "@/lib/account-status";
import { useNoctisWallet } from "@/lib/wallet";

export type GateStatus = Exclude<AccountStatus, "ready">;

const MESSAGE: Record<GateStatus, string> = {
  "no-keplr": "Noctis needs the Keplr wallet extension. Install it, then reload this page.",
  disconnected: "Connect your ME ID wallet in Keplr to continue.",
  checking: "Checking your private account on ME Testnet…",
  new: "You need a private account first. It keeps what you buy apart from your ME ID.",
  locked: "Your private account is locked in this browser. Sign once in Keplr to unlock it.",
  unopened: "Your private account is not open yet. Finish the setup to continue.",
};

const ICON: Record<GateStatus, GlyphName> = {
  "no-keplr": "wallet",
  disconnected: "wallet",
  checking: "clock",
  new: "key",
  locked: "lock",
  unopened: "key",
};

/** Wallet errors belong next to the step that caused them: connect or unlock. */
const SHOWS_WALLET_ERROR: ReadonlySet<GateStatus> = new Set(["no-keplr", "disconnected", "locked"]);

function GateAction({ status, unlockLabel, onRetry }: { status: GateStatus; unlockLabel: string; onRetry?: () => void }) {
  const { connectKeplr, connecting, deriveIdentity, deriving, clearError } = useNoctisWallet();
  switch (status) {
    case "checking":
      return onRetry ? (
        <ActionButton label="Try again" tone="secondary" size="small" onClick={onRetry} />
      ) : (
        <ActionButton label="Checking…" tone="secondary" size="small" disabled />
      );
    case "no-keplr":
      return (
        <a href="https://www.keplr.app/get" target="_blank" rel="noreferrer" className="relative inline-flex">
          <ActionButton label="Install Keplr" hoverLabel="keplr.app ↗" tone="primary" size="small" />
        </a>
      );
    case "disconnected":
      return (
        <ActionButton
          label={connecting ? "Connecting…" : "Connect wallet"}
          hoverLabel={connecting ? "Check Keplr" : "Keplr · ME ID"}
          tone="primary"
          size="small"
          disabled={connecting}
          onClick={() => {
            clearError();
            void connectKeplr();
          }}
        />
      );
    case "locked":
      return (
        <ActionButton
          label={deriving ? "Confirm in Keplr…" : unlockLabel}
          hoverLabel={deriving ? "Check Keplr" : "One signature"}
          tone="accent"
          size="small"
          disabled={deriving}
          onClick={() => {
            clearError();
            void deriveIdentity();
          }}
        />
      );
    case "new":
    case "unopened":
      return (
        <Link href="/account" className="relative inline-flex">
          <ActionButton label="Set up your private account" hoverLabel="Go to Account →" tone="primary" size="small" />
        </Link>
      );
  }
}

/**
 * One card with the single next step for a person whose private account is not ready yet. `onRetry` marks a failed
 * account check: the card then says so and offers a retry instead of loading forever.
 */
export function AccountGate({
  status,
  unlockLabel = "Unlock",
  onRetry,
}: {
  status: GateStatus;
  unlockLabel?: string;
  onRetry?: () => void;
}) {
  const { error } = useNoctisWallet();
  return (
    <div aria-live="polite" className="relative flex flex-col gap-[10px] bg-arche-bg px-[18px] py-[14px]">
      <Square tone="accent" className="pointer-events-none" />
      <div className="relative flex flex-wrap items-center justify-between gap-[12px]">
        <p className="arche-mono flex min-w-0 max-w-[60ch] items-start gap-[10px] text-[12px] leading-[18px] text-black">
          <Glyph name={ICON[status]} size={16} className="mt-[1px] text-arche-accent" />
          <span>{status === "checking" && onRetry ? "ME testnet did not answer. Your funds are safe." : MESSAGE[status]}</span>
        </p>
        <GateAction status={status} unlockLabel={unlockLabel} onRetry={onRetry} />
      </div>
      {error && SHOWS_WALLET_ERROR.has(status) && (
        <p role="alert" className="arche-mono relative text-[12px] leading-[18px] text-app-alert">
          {error}
        </p>
      )}
    </div>
  );
}
