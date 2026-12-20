"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { ActionButton } from "@/components/app/ui/ActionButton";
import { Badge } from "@/components/app/ui/Badge";
import { shortAddress } from "@/components/app/ui/TxLink";
import { explorerAddressUrl } from "@/lib/explorer";
import { useAccountStatus } from "@/lib/hooks/useAccountStatus";
import { useNoctisWallet } from "@/lib/wallet";

const MENU_ITEM =
  "arche-eyebrow arche-dim flex w-full cursor-pointer items-center justify-between gap-[10px] whitespace-nowrap px-[14px] py-[8px] text-left text-[13px]! text-black disabled:cursor-not-allowed disabled:opacity-45";

const PILL =
  "arche-mono app-focus inline-flex h-[36px] shrink-0 cursor-pointer items-center border border-arche-accent bg-arche-accent/8 px-[10px] text-[12px] font-medium whitespace-nowrap text-arche-accent transition-colors hover:bg-arche-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-45 phone:hidden";

/** Header wallet control. Its label follows the shared account status, so it always names the next step. */
export function ConnectWalletButton({ className = "" }: { className?: string }) {
  const { connecting, keplrAvailable, connectKeplr, disconnect, deriving, deriveIdentity, error, clearError } =
    useNoctisWallet();
  const { status, meAddress, noctisAddress } = useAccountStatus();

  const [open, setOpen] = useState(false);
  const [copiedKey, setCopiedKey] = useState<"me" | "noctis" | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current && event.target instanceof Node && !rootRef.current.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!copiedKey) return;
    const timer = window.setTimeout(() => setCopiedKey(null), 1500);
    return () => window.clearTimeout(timer);
  }, [copiedKey]);

  const copyText = (text: string, which: "me" | "noctis") => {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(text).then(() => setCopiedKey(which));
  };

  const handlePrimaryConnect = () => {
    clearError();
    if (!keplrAvailable) {
      setOpen((value) => !value);
      return;
    }
    void connectKeplr();
  };

  const unlock = () => {
    clearError();
    void deriveIdentity();
  };

  const needsSetup = status === "new" || status === "unopened";

  return (
    <div ref={rootRef} className={`relative flex flex-col items-end ${className}`}>
      {meAddress ? (
        <div className="flex items-center gap-[8px]">
          {status === "locked" && (
            <button type="button" disabled={deriving} onClick={unlock} className={PILL}>
              {deriving ? "Check Keplr…" : "Unlock"}
            </button>
          )}
          {needsSetup && (
            <Link href="/account" className={PILL}>
              Set up account
            </Link>
          )}
          <ActionButton
            tone="secondary"
            label={shortAddress(meAddress, 7, 4)}
            hoverLabel="Wallet menu"
            aria-label={`ME ID wallet ${shortAddress(meAddress, 7, 4)}: open the wallet menu`}
            aria-expanded={open}
            aria-controls={menuId}
            className="h-[36px]! px-[14px]! pt-[7px]!"
            onClick={() => setOpen((value) => !value)}
          />
        </div>
      ) : (
        <ActionButton
          label={connecting ? "Connecting…" : "Connect wallet"}
          hoverLabel={connecting ? "Check Keplr…" : keplrAvailable ? "Opens Keplr" : "Get Keplr"}
          disabled={connecting}
          aria-expanded={!keplrAvailable ? open : undefined}
          aria-controls={!keplrAvailable ? menuId : undefined}
          className="h-[36px]! px-[16px]! pt-[7px]!"
          onClick={handlePrimaryConnect}
        />
      )}

      {open && (
        <div
          id={menuId}
          className="arche-shadow-process absolute top-[calc(100%+8px)] right-0 z-30 min-w-[270px] bg-arche-bg py-[8px]"
        >
          <span aria-hidden className="arche-sq pointer-events-none" />
          {meAddress ? (
            <div className="relative flex flex-col">
              <div className="px-[14px] pt-[4px] pb-[8px]">
                <div className="flex items-center justify-between gap-[8px]">
                  <span className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-muted">ME ID wallet</span>
                  <Badge tone="neutral">ME testnet</Badge>
                </div>
                <p className="arche-mono mt-[4px] text-[12px] leading-[18px] text-black" title={meAddress}>
                  {shortAddress(meAddress, 11, 6)}
                </p>
              </div>

              <button type="button" className={MENU_ITEM} onClick={() => copyText(meAddress, "me")}>
                <span>Copy address</span>
                {copiedKey === "me" && <span className="text-[11px] text-arche-accent uppercase">copied</span>}
              </button>

              <a className={MENU_ITEM} href={explorerAddressUrl(meAddress)} target="_blank" rel="noreferrer">
                <span>View on ME Explorer ↗</span>
              </a>

              <div className="my-[6px] border-t border-dashed border-arche-line" />

              <div className="px-[14px] py-[4px]">
                <div className="flex items-center justify-between gap-[8px]">
                  <span className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-muted">Private account</span>
                  {status === "ready" ? (
                    <Badge tone="live">Ready</Badge>
                  ) : status === "locked" ? (
                    <Badge tone="neutral">Locked</Badge>
                  ) : needsSetup ? (
                    <Badge tone="neutral">Not set up</Badge>
                  ) : null}
                </div>
                {status === "ready" && noctisAddress ? (
                  <p className="arche-mono mt-[4px] text-[12px] leading-[18px] text-black" title={noctisAddress}>
                    {shortAddress(noctisAddress, 11, 6)}
                  </p>
                ) : (
                  <p className="arche-mono mt-[4px] max-w-[240px] text-[11px] leading-[16px] whitespace-normal text-app-muted">
                    {status === "locked"
                      ? "Your keys stay only in this browser tab. Sign in Keplr to unlock it."
                      : needsSetup
                        ? "Create it once from this wallet. Stores see only the private account."
                        : "Checking…"}
                  </p>
                )}
              </div>

              {status === "ready" && noctisAddress && (
                <button type="button" className={MENU_ITEM} onClick={() => copyText(noctisAddress, "noctis")}>
                  <span>Copy private account address</span>
                  {copiedKey === "noctis" && <span className="text-[11px] text-arche-accent uppercase">copied</span>}
                </button>
              )}
              {status === "locked" && (
                <button type="button" disabled={deriving} className={`${MENU_ITEM} text-arche-accent!`} onClick={unlock}>
                  <span>{deriving ? "Check Keplr…" : "Unlock"}</span>
                </button>
              )}
              {needsSetup && (
                <Link href="/account" className={`${MENU_ITEM} text-arche-accent!`} onClick={() => setOpen(false)}>
                  <span>Set up account</span>
                </Link>
              )}

              <div className="my-[6px] border-t border-dashed border-arche-line" />

              <button
                type="button"
                className={`${MENU_ITEM} text-app-alert!`}
                onClick={() => {
                  setOpen(false);
                  disconnect();
                }}
              >
                <span>Disconnect</span>
              </button>
            </div>
          ) : (
            <div className="relative flex flex-col">
              <p className="arche-mono px-[14px] pt-[4px] pb-[6px] text-[12px] leading-[18px] text-app-muted">
                Keplr is not installed in this browser. Noctis needs it for your ME ID wallet.
              </p>
              <a className={`${MENU_ITEM} text-arche-accent!`} href="https://www.keplr.app/get" target="_blank" rel="noreferrer">
                <span>Install Keplr ↗</span>
              </a>
              <button
                type="button"
                className={MENU_ITEM}
                onClick={() => {
                  setOpen(false);
                  void connectKeplr();
                }}
              >
                <span>Try again</span>
              </button>
            </div>
          )}
        </div>
      )}

      {error && !open && (
        <button
          type="button"
          role="status"
          onClick={clearError}
          title="Click to dismiss"
          className="arche-mono absolute top-[calc(100%+6px)] right-0 z-20 max-w-[300px] cursor-pointer border border-dashed border-app-alert/50 bg-arche-bg px-[10px] py-[6px] text-right text-[11px] leading-[16px] text-app-alert"
        >
          {error}
        </button>
      )}
    </div>
  );
}
