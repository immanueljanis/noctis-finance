"use client";

import { useEffect, useState } from "react";
import { AddressLink, shortAddress } from "./TxLink";

export type AddressNameProps = {
  address: string;
  label?: string | null;
  link?: boolean;
  copyable?: boolean;
  head?: number;
  tail?: number;
  className?: string;
};

export function AddressName({
  address,
  label,
  link = true,
  copyable = true,
  head = 8,
  tail = 5,
  className = "",
}: AddressNameProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1500);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const text = label || shortAddress(address, head, tail);

  const onCopy = () => {
    if (!address || typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(address).then(() => setCopied(true));
  };

  return (
    <span className={`arche-mono inline-flex items-center gap-[6px] whitespace-nowrap ${className}`}>
      {link ? (
        <AddressLink address={address}>
          <span title={address}>{text}</span>
        </AddressLink>
      ) : (
        <span title={address}>{text}</span>
      )}
      {copyable && address && (
        <button
          type="button"
          onClick={onCopy}
          aria-label={copied ? "Address copied" : `Copy ${address}`}
          title={copied ? "Copied" : "Copy address"}
          className="app-focus inline-flex h-[18px] cursor-pointer items-center border border-dashed border-arche-line px-[5px] text-[10px] leading-none uppercase tracking-[0.04em] text-app-muted transition-colors hover:border-arche-accent hover:text-arche-accent"
        >
          {copied ? "ok" : "copy"}
        </button>
      )}
    </span>
  );
}
