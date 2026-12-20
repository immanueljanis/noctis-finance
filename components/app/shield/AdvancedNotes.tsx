"use client";

import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react";
import {
  ActionButton,
  Badge,
  DenomChip,
  EmptyState,
  Glyph,
  PanelEyebrow,
  TxLink,
  shortAddress,
} from "@/components/app/ui";
import { Square } from "@/components/arche/primitives/Square";
import { DEPLOYMENT } from "@/lib/deployment";
import { useAccount, useProtocolConfig, useStoredNotes } from "@/lib/hooks/useNoctis";
import { TUSDT } from "@/lib/noctis";
import { exportNotesJson, importNotesJson } from "@/lib/notes-store";
import { useNoctisWallet } from "@/lib/wallet";
import { NoteVaultItem, type SpendReceipt } from "./NoteVaultItem";
import { DENOM_KEYS, useNoteLeaves, type DenomKey } from "./useNoteLeaves";

type VaultFilter = "unspent" | "all" | "spent";

const TAB =
  "wl-btn app-focus arche-mono inline-flex h-[34px] cursor-pointer items-center gap-[6px] border px-[12px] text-[11px] font-semibold uppercase tracking-[0.04em] transition-colors";
const TAB_IDLE = "border-dashed border-arche-line bg-white text-black hover:border-arche-accent hover:text-arche-accent";
const TAB_ON = "border-arche-accent bg-arche-accent text-white";

/**
 * The note vault behind private transfers, closed by default: the pool of each note size, every note with its own
 * actions, and the JSON backup. The secrets live only in this browser's storage, so the backup is the only copy.
 */
export function AdvancedNotes() {
  const { meAddress, noctisAddress, deriving, deriveIdentity } = useNoctisWallet();
  const account = useAccount(noctisAddress);
  const storedNotes = useStoredNotes();
  const config = useProtocolConfig();
  const { trees, leaves } = useNoteLeaves();
  const minNoteSet = config.data?.min_note_set ?? DEPLOYMENT.params.minNoteSet;

  const importId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const [filter, setFilter] = useState<VaultFilter>("unspent");
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState("");
  const [importFeedback, setImportFeedback] = useState<{ tone: "accent" | "alert"; message: string } | null>(null);
  const [exportStatus, setExportStatus] = useState<"idle" | "downloaded" | "copied">("idle");
  const [lastReceipt, setLastReceipt] = useState<SpendReceipt | null>(null);

  useEffect(() => {
    if (exportStatus === "idle") return;
    const timer = window.setTimeout(() => setExportStatus("idle"), 1800);
    return () => window.clearTimeout(timer);
  }, [exportStatus]);

  const ownCommitments = useMemo(() => new Set(storedNotes.map((n) => n.commitment)), [storedNotes]);
  const unspent = storedNotes.filter((n) => !n.spent && n.status !== "pending");
  const spent = storedNotes.filter((n) => n.spent);
  const shown = filter === "unspent" ? unspent : filter === "spent" ? spent : storedNotes;
  const unspentValue = unspent.reduce((sum, n) => sum + BigInt(n.denom), 0n);

  function exportDownload() {
    const blob = new Blob([exportNotesJson()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "noctis-notes-backup.json";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setExportStatus("downloaded");
  }

  function exportCopy() {
    if (typeof navigator === "undefined" || !navigator.clipboard) return;
    void navigator.clipboard.writeText(exportNotesJson()).then(() => setExportStatus("copied"));
  }

  function importBackup(raw: string) {
    const payload = raw.trim();
    if (!payload) {
      setImportFeedback({ tone: "alert", message: "Paste a backup or choose a .json file." });
      return;
    }
    try {
      const result = importNotesJson(payload);
      setImportFeedback({
        tone: "accent",
        message: `${result.added} added, ${result.updated} already here, ${result.total} in total.`,
      });
      setImportText("");
    } catch (err) {
      setImportFeedback({ tone: "alert", message: err instanceof Error ? err.message : "This is not a valid backup." });
    }
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === "string" ? reader.result : "";
      setImportText(text);
      importBackup(text);
    };
    reader.readAsText(file);
    event.target.value = "";
  }

  return (
    <div className="relative bg-arche-bg">
      <Square tone="accent" className="pointer-events-none" />
      <details className="group relative">
        <summary className="app-focus relative flex cursor-pointer list-none items-center justify-between gap-[12px] p-[24px] phone:p-[16px] [&::-webkit-details-marker]:hidden">
          <span className="flex min-w-0 flex-col gap-[10px]">
            <PanelEyebrow text="Advanced" />
            <span className="font-serif text-[28px] leading-[30px] tracking-[-0.5px] phone:text-[24px]">
              Advanced: notes and backup
            </span>
          </span>
          <span className="arche-mono inline-flex shrink-0 items-center gap-[6px] text-[11px] uppercase tracking-[0.05em] text-app-muted">
            <span className="group-open:hidden">Show</span>
            <span className="hidden group-open:inline">Hide</span>
            <Glyph name="arrowDown" size={14} className="transition-transform group-open:rotate-180" />
          </span>
        </summary>

        <div className="relative flex flex-col gap-[20px] px-[24px] pb-[24px] phone:px-[16px] phone:pb-[16px]">
          <p
            role="note"
            className="arche-mono flex items-start gap-[8px] border border-app-expired bg-app-expired/10 px-[12px] py-[10px] text-[12px] leading-[18px] text-app-expired-ink"
          >
            <Glyph name="alert" size={14} className="mt-[2px]" />
            <span>
              Each private transfer moves as notes of 1, 10 and 100 tUSDT. A note is like cash: its secret lives only in
              this browser. If you clear the browser or change devices without a backup, the tUSDT in unspent notes is
              lost. Export a backup after every transfer, and keep it private: it links your ME ID wallet and your
              private account.
            </span>
          </p>

          <div className="flex flex-wrap items-center gap-[6px]">
            <button type="button" onClick={exportDownload} className={`${TAB} ${TAB_IDLE}`}>
              <Glyph name={exportStatus === "downloaded" ? "check" : "download"} size={13} />
              {exportStatus === "downloaded" ? "Saved" : "Export backup"}
            </button>
            <button type="button" onClick={exportCopy} className={`${TAB} ${TAB_IDLE}`}>
              <Glyph name={exportStatus === "copied" ? "check" : "note"} size={13} />
              {exportStatus === "copied" ? "Copied" : "Copy backup"}
            </button>
            <button
              type="button"
              aria-expanded={importOpen}
              onClick={() => {
                setImportOpen((v) => !v);
                setImportFeedback(null);
              }}
              className={`${TAB} ${importOpen ? TAB_ON : TAB_IDLE}`}
            >
              <Glyph name="upload" size={13} />
              {importOpen ? "Close import" : "Import backup"}
            </button>
          </div>

          {importOpen && (
            <div className="flex flex-col gap-[10px] border border-dashed border-arche-accent bg-white p-[14px]">
              <div className="flex flex-wrap items-center justify-between gap-[8px]">
                <label
                  htmlFor={importId}
                  className="arche-mono text-[11px] font-semibold uppercase tracking-[0.05em] text-arche-accent"
                >
                  Paste a backup or load the file
                </label>
                <input ref={fileRef} type="file" accept=".json,application/json" onChange={onFile} className="sr-only" />
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="wl-btn app-focus arche-mono inline-flex cursor-pointer items-center gap-[5px] border border-dashed border-arche-line bg-arche-bg px-[10px] py-[4px] text-[10px] font-semibold uppercase tracking-[0.05em] text-black hover:border-arche-accent hover:text-arche-accent"
                >
                  <Glyph name="upload" size={12} />
                  Choose .json file
                </button>
              </div>
              <textarea
                id={importId}
                rows={3}
                placeholder='{"version": 1, "notes": [...]}'
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                className="wl-field min-h-[78px] w-full bg-app-wash p-[10px] text-[12px] leading-[18px]"
              />
              <div className="flex flex-wrap items-center justify-between gap-[10px]">
                <ActionButton tone="primary" size="small" label="Import notes" hoverLabel="Check and merge" onClick={() => importBackup(importText)} />
                {importFeedback && (
                  <span
                    role={importFeedback.tone === "alert" ? "alert" : "status"}
                    className={`arche-mono text-[11px] font-medium ${importFeedback.tone === "alert" ? "text-app-alert" : "text-arche-accent"}`}
                  >
                    {importFeedback.message}
                  </span>
                )}
              </div>
            </div>
          )}

          <section aria-label="Privacy pool by note size" className="flex flex-col gap-[10px]">
            <span className="arche-mono text-[11px] uppercase tracking-[0.06em] text-app-muted">
              Privacy pool by note size · a note can be spent once its pool holds {minNoteSet} or more
            </span>
            {trees.error && !trees.data ? (
              <EmptyState tone="alert" title="Could not read the privacy pool" className="min-h-[120px]">
                ME testnet did not answer. Try again in a moment.
              </EmptyState>
            ) : (
              <div className="grid grid-cols-3 gap-[14px] phone:grid-cols-1">
                {DENOM_KEYS.map((key) => (
                  <DenomChip
                    key={key}
                    amount={`${BigInt(key) / TUSDT}`}
                    denomLabel="tUSDT note"
                    count={trees.data?.[key].size ?? 0}
                    minSet={minNoteSet}
                    localCount={unspent.filter((n) => n.denom === key).length}
                  />
                ))}
              </div>
            )}
          </section>

          {lastReceipt && (
            <div
              role="status"
              className="flex flex-wrap items-center justify-between gap-[10px] border border-arche-accent bg-arche-accent/6 px-[12px] py-[9px]"
            >
              <div className="flex flex-wrap items-center gap-[8px]">
                <Badge tone="accent">Spent</Badge>
                <span className="arche-mono text-[12px] text-black">
                  {lastReceipt.denomLabel} to <span title={lastReceipt.target}>{shortAddress(lastReceipt.target, 8, 5)}</span>
                </span>
                <TxLink hash={lastReceipt.txHash} />
              </div>
              <button
                type="button"
                onClick={() => setLastReceipt(null)}
                className="app-focus arche-mono cursor-pointer text-[10px] uppercase tracking-[0.05em] text-app-muted hover:text-black"
              >
                Dismiss
              </button>
            </div>
          )}

          <section aria-label="Your notes" className="flex flex-col gap-[12px]">
            <div className="flex flex-wrap items-center justify-between gap-[10px] border-b border-dashed border-arche-line pb-[12px]">
              <div className="flex flex-wrap items-center gap-[6px]" role="tablist" aria-label="Filter notes">
                {(
                  [
                    { id: "unspent", label: "Unspent", count: unspent.length },
                    { id: "all", label: "All", count: storedNotes.length },
                    { id: "spent", label: "Spent", count: spent.length },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={filter === tab.id}
                    onClick={() => setFilter(tab.id)}
                    className={`${TAB} ${filter === tab.id ? TAB_ON : TAB_IDLE}`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
              </div>
              <Badge tone="accent">Unspent {(unspentValue / TUSDT).toString()} tUSDT</Badge>
            </div>

            {shown.length === 0 ? (
              <EmptyState
                className="min-h-[120px]"
                title={storedNotes.length === 0 ? "No notes in this browser" : filter === "spent" ? "No spent notes" : "No unspent notes"}
              >
                {storedNotes.length === 0 ? "A private transfer makes notes here. Import a backup to bring notes from another browser." : undefined}
              </EmptyState>
            ) : (
              <div className="flex flex-col gap-[12px]">
                {shown.map((note) => (
                  <NoteVaultItem
                    key={note.id}
                    note={note}
                    leaves={leaves.data?.[note.denom as DenomKey]}
                    ownCommitments={ownCommitments}
                    minNoteSet={minNoteSet}
                    meAddress={meAddress}
                    noctisAddress={noctisAddress}
                    hasNoctisAccount={Boolean(account.data)}
                    deriving={deriving}
                    onDeriveIdentity={deriveIdentity}
                    onSpent={setLastReceipt}
                  />
                ))}
              </div>
            )}
          </section>
        </div>
      </details>
    </div>
  );
}
