import type { ReactNode } from "react";

export const EXPLORER_BASE = "https://beta-hub.explorer-testnet.me";

export function shortAddress(address: string, head = 8, tail = 5): string {
  if (!address) return "";
  if (address.length <= head + tail + 1) return address;
  return `${address.slice(0, head)}…${address.slice(-tail)}`;
}

export function shortHash(hash: string): string {
  if (!hash) return "";
  if (hash.length <= 13) return hash;
  return `${hash.slice(0, 8)}…${hash.slice(-4)}`;
}

/** A link to the tx on the explorer; nothing for an empty hash, such as a retry the chain showed already done. */
export function TxLink({ hash, label, className = "" }: { hash: string; label?: ReactNode; className?: string }) {
  if (!hash) return null;
  return (
    <a
      href={`${EXPLORER_BASE}/tx/${encodeURIComponent(hash)}`}
      target="_blank"
      rel="noreferrer"
      className={`arche-mono app-link text-[12px] whitespace-nowrap ${className}`}
    >
      {label ?? shortHash(hash)}
      <span aria-hidden> ↗</span>
      <span className="sr-only"> (opens ME Testnet Explorer)</span>
    </a>
  );
}

export function AddressLink({
  address,
  children,
  className = "",
}: {
  address: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <a
      href={`${EXPLORER_BASE}/account/${address}`}
      target="_blank"
      rel="noreferrer"
      className={`arche-mono app-link whitespace-nowrap ${className}`}
    >
      {children ?? shortAddress(address)}
      <span className="sr-only"> (opens ME Testnet Explorer)</span>
    </a>
  );
}
