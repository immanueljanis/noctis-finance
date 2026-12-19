"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ActionButton } from "@/components/app/ui/ActionButton";
import { Badge } from "@/components/app/ui/Badge";
import { shortAddress } from "@/components/app/ui/TxLink";
import { explorerAddressUrl } from "@/lib/explorer";
import { useNoctisWallet } from "@/lib/wallet";

const MENU_ITEM =
  "arche-eyebrow arche-dim flex w-full cursor-pointer items-center justify-between gap-[10px] whitespace-nowrap px-[14px] py-[8px] text-left text-[13px]! text-black disabled:cursor-not-allowed disabled:opacity-45";

export function ConnectWalletButton({ className = "" }: { className?: string }) {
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
    error,
    clearError,
  } = useNoctisWallet();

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

  return (
    <div ref={rootRef} className={`relative flex flex-col items-end ${className}`}>
      {meAddress ? (
        <div className="flex items-center gap-[8px]">
          {noctisAddress ? (
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="app-focus cursor-pointer phone:hidden"
              title={`Derived Noctis account: ${noctisAddress}`}
            >
              <Badge tone="live">ZK READY</Badge>
            </button>
          ) : (
            <button
              type="button"
              disabled={deriving}
              onClick={() => {
                clearError();
                void deriveIdentity();
              }}
              className="arche-mono app-focus inline-flex h-[36px] shrink-0 cursor-pointer items-center border border-arche-accent bg-arche-accent/8 px-[10px] text-[12px] font-medium whitespace-nowrap text-arche-accent transition-colors hover:bg-arche-accent hover:text-white disabled:cursor-not-allowed disabled:opacity-45 phone:hidden"
            >
              {deriving ? "Deriving…" : "Derive ID"}
            </button>
          )}

          <ActionButton
            tone="secondary"
            label={shortAddress(meAddress, 7, 4)}
            hoverLabel={noctisAddress ? "ZK menu" : "Wallet menu"}
            aria-expanded={open}
            aria-controls={menuId}
            className="h-[36px]! px-[14px]! pt-[7px]!"
            onClick={() => setOpen((value) => !value)}
          />
        </div>
      ) : (
        <ActionButton
          label={connecting ? "Connecting…" : "Connect Keplr"}
          hoverLabel={connecting ? "Check Keplr…" : keplrAvailable ? "ME Testnet" : "Get Keplr"}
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
                  <span className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-faint">ME ID Wallet</span>
                  <Badge tone="neutral">mechain_400-1</Badge>
                </div>
                <p className="arche-mono mt-[4px] text-[12px] leading-[18px] text-black" title={meAddress}>
                  {shortAddress(meAddress, 11, 6)}
                </p>
              </div>

              <button type="button" className={MENU_ITEM} onClick={() => copyText(meAddress, "me")}>
                <span>Copy ME ID</span>
                {copiedKey === "me" && <span className="text-[11px] text-arche-accent uppercase">copied</span>}
              </button>

              <a
                className={MENU_ITEM}
                href={explorerAddressUrl(meAddress)}
                target="_blank"
                rel="noreferrer"
              >
                <span>View on ME Explorer ↗</span>
              </a>

              <div className="my-[6px] border-t border-dashed border-arche-line" />

              <div className="px-[14px] py-[4px]">
                <div className="flex items-center justify-between gap-[8px]">
                  <span className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-faint">Noctis Account</span>
                  {noctisAddress ? <Badge tone="live">ZK READY</Badge> : <Badge tone="neutral">Not derived</Badge>}
                </div>
                {noctisAddress ? (
                  <>
                    <p className="arche-mono mt-[4px] text-[12px] leading-[18px] text-black" title={noctisAddress}>
                      {shortAddress(noctisAddress, 11, 6)}
                    </p>
                    {identityCommitment && (
                      <p
                        className="arche-mono mt-[2px] text-[11px] leading-[16px] text-app-faint"
                        title={identityCommitment}
                      >
                        Commitment {shortAddress(identityCommitment, 8, 6)}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="arche-mono mt-[4px] text-[11px] leading-[16px] text-app-muted">
                    Sign once in Keplr to derive your unlinked Noctis credit account.
                  </p>
                )}
              </div>

              {noctisAddress ? (
                <button type="button" className={MENU_ITEM} onClick={() => copyText(noctisAddress, "noctis")}>
                  <span>Copy Noctis address</span>
                  {copiedKey === "noctis" && <span className="text-[11px] text-arche-accent uppercase">copied</span>}
                </button>
              ) : (
                <button
                  type="button"
                  disabled={deriving}
                  className={`${MENU_ITEM} text-arche-accent!`}
                  onClick={() => {
                    clearError();
                    void deriveIdentity();
                  }}
                >
                  <span>{deriving ? "Confirm in Keplr…" : "Derive Noctis ID"}</span>
                </button>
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
                Keplr wallet extension was not detected in this browser.
              </p>
              <a
                className={`${MENU_ITEM} text-arche-accent!`}
                href="https://www.keplr.app/get"
                target="_blank"
                rel="noreferrer"
              >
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
                <span>Retry connection</span>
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
