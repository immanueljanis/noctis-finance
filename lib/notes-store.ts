"use client";

import { Identity } from "@semaphore-protocol/identity";
import { TxNotApplied } from "./errors.ts";
import { NOTE_DENOMS } from "./noctis.ts";

export const NOTES_STORAGE_KEY = "noctis_notes_v1";
const NOTES_CHANGED_EVENT = "noctis:notes-changed";

const VALID_DENOMS = new Set<string>(NOTE_DENOMS.map((d) => d.toString()));

export interface StoredNote {
  id: string;
  denom: string;
  secret: string;
  commitment: string;
  createdAt: number;
  spent: boolean;
  spentTx?: string;
  depositTx?: string;
  label?: string;
  /** "pending" from the save before broadcast until the chain's note leaves hold the commitment. A note without it is confirmed. */
  status?: "pending" | "confirmed";
}

/** The part of `Storage` the vault uses, so a test can pass an in-memory one. */
export interface NotesStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface CreatedNoteSecret {
  note: StoredNote;
  identity: Identity;
}

export interface ImportNotesResult {
  added: number;
  updated: number;
  total: number;
  notes: StoredNote[];
}

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function browserStorage(): NotesStorage | null {
  return isBrowser() ? window.localStorage : null;
}

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `note_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

function isValidStoredNote(raw: unknown): raw is StoredNote {
  if (!raw || typeof raw !== "object") return false;
  const n = raw as Record<string, unknown>;
  return (
    typeof n.id === "string" &&
    n.id.length > 0 &&
    typeof n.denom === "string" &&
    VALID_DENOMS.has(n.denom) &&
    typeof n.secret === "string" &&
    n.secret.length > 0 &&
    typeof n.commitment === "string" &&
    /^\d+$/.test(n.commitment) &&
    typeof n.createdAt === "number" &&
    Number.isFinite(n.createdAt) &&
    typeof n.spent === "boolean"
  );
}

function persistNotes(notes: StoredNote[], storage: NotesStorage | null): StoredNote[] {
  if (!storage) return notes;
  storage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent(NOTES_CHANGED_EVENT));
  return notes;
}

/** Loads all shielded notes stored in the browser vault, newest first. */
export function loadNotes(storage = browserStorage()): StoredNote[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidStoredNote).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

/** Saves multiple shielded notes atomically in local storage. A confirmed note never goes back to pending. */
export function saveNotes(incoming: readonly StoredNote[], storage = browserStorage()): StoredNote[] {
  const existing = loadNotes(storage);
  const byCommitment = new Map<string, StoredNote>();
  for (const n of existing) {
    byCommitment.set(n.commitment, n);
  }
  for (const n of incoming) {
    const prev = byCommitment.get(n.commitment);
    byCommitment.set(n.commitment, {
      ...prev,
      ...n,
      spent: Boolean(prev?.spent || n.spent),
      spentTx: n.spentTx ?? prev?.spentTx,
      depositTx: n.depositTx ?? prev?.depositTx,
      label: n.label ?? prev?.label,
      status: prev && prev.status !== "pending" ? prev.status : n.status,
    });
  }
  const merged = [...byCommitment.values()].sort((a, b) => b.createdAt - a.createdAt);
  return persistNotes(merged, storage);
}

/** Marks a note as spent by its commitment and records the spending transaction hash. */
export function markNoteSpent(commitment: string, txHash?: string): StoredNote[] {
  const storage = browserStorage();
  const updated = loadNotes(storage).map((n) =>
    n.commitment === commitment
      ? { ...n, spent: true, spentTx: txHash ?? n.spentTx }
      : n,
  );
  return persistNotes(updated, storage);
}

/**
 * Runs `broadcast` and saves the new note secrets as pending when it calls `beforeBroadcast` with the signed tx hash,
 * after the signature and before the tx leaves the browser, so a lost answer or a closed tab never loses a secret.
 * `createdAt` becomes the broadcast time, so the spend delay starts when the deposit goes out, not when a wallet prompt
 * opened. A refused signature saves nothing. A TxNotApplied drops the notes, because their commitments never landed.
 * Any other failure keeps them pending: the tx may still land, and `confirmNotes` or `dropNotesOfTx` settles that.
 */
export async function broadcastWithPendingNotes<T extends { txHash: string }>(
  notes: readonly StoredNote[],
  broadcast: (beforeBroadcast: (txHash: string) => void) => Promise<T>,
  storage = browserStorage(),
): Promise<T & { notes: StoredNote[] }> {
  let stored: StoredNote[] = [];
  try {
    const tx = await broadcast((txHash) => {
      const createdAt = Date.now();
      stored = notes.map((n): StoredNote => ({ ...n, createdAt, status: "pending", depositTx: txHash }));
      saveNotes(stored, storage);
    });
    if (stored.length === 0) {
      stored = notes.map((n): StoredNote => ({ ...n, status: "pending", depositTx: tx.txHash }));
      saveNotes(stored, storage);
    }
    return { ...tx, notes: stored };
  } catch (err) {
    if (err instanceof TxNotApplied && stored.length > 0) dropNotesOfTx(stored[0].depositTx ?? "", storage);
    throw err;
  }
}

/** Removes the pending notes of a tx that changed nothing on chain. A confirmed note is never removed. */
export function dropNotesOfTx(txHash: string, storage = browserStorage()): StoredNote[] {
  const failed = (n: StoredNote) => n.status === "pending" && n.depositTx === txHash;
  const notes = loadNotes(storage);
  if (!txHash || !notes.some(failed)) return notes;
  return persistNotes(notes.filter((n) => !failed(n)), storage);
}

/** Marks pending notes of `denom` confirmed when the chain's note leaves hold their commitment. */
export function confirmNotes(denom: string, leaves: readonly string[], storage = browserStorage()): StoredNote[] {
  const onChain = new Set(leaves);
  const landed = (n: StoredNote) => n.status === "pending" && n.denom === denom && onChain.has(n.commitment);
  const notes = loadNotes(storage);
  if (!notes.some(landed)) return notes;
  return persistNotes(notes.map((n): StoredNote => (landed(n) ? { ...n, status: "confirmed" } : n)), storage);
}

/** Serializes the local note vault as a portable JSON backup string. */
export function exportNotesJson(): string {
  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    notes: loadNotes(),
  };
  return JSON.stringify(payload, null, 2);
}

/**
 * Imports notes from a JSON backup (either `{ notes: StoredNote[] }` or `StoredNote[]`).
 * Verifies every secret reproduces its Semaphore commitment before saving.
 */
export function importNotesJson(raw: string): ImportNotesResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("Invalid JSON backup file.");
  }

  const candidateList: unknown[] | null = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && Array.isArray((parsed as { notes?: unknown }).notes)
      ? (parsed as { notes: unknown[] }).notes
      : null;

  if (!candidateList) {
    throw new Error("Backup JSON must be an array of notes or an object with a notes array.");
  }

  const verified: StoredNote[] = [];
  for (const item of candidateList) {
    if (!item || typeof item !== "object") {
      throw new Error("Backup contains an invalid note entry.");
    }
    const n = item as Record<string, unknown>;
    const denom = typeof n.denom === "string" ? n.denom : "";
    const secret = typeof n.secret === "string" ? n.secret : "";
    if (!VALID_DENOMS.has(denom)) {
      throw new Error(`Unsupported note denomination "${denom}". Expected 1, 10, or 100 tUSDT.`);
    }
    if (!secret) {
      throw new Error("Backup contains a note with an empty secret.");
    }

    let restored: Identity;
    try {
      restored = Identity.import(secret);
    } catch {
      throw new Error("Backup contains a corrupted note secret.");
    }

    const derivedCommitment = restored.commitment.toString();
    if (typeof n.commitment === "string" && n.commitment !== derivedCommitment) {
      throw new Error("Note secret does not match its recorded commitment.");
    }

    verified.push({
      id: typeof n.id === "string" && n.id.length > 0 ? n.id : generateId(),
      denom,
      secret,
      commitment: derivedCommitment,
      createdAt:
        typeof n.createdAt === "number" && Number.isFinite(n.createdAt)
          ? n.createdAt
          : Date.now(),
      spent: Boolean(n.spent),
      spentTx: typeof n.spentTx === "string" ? n.spentTx : undefined,
      depositTx: typeof n.depositTx === "string" ? n.depositTx : undefined,
      label: typeof n.label === "string" ? n.label : undefined,
      status: n.status === "pending" ? "pending" : undefined,
    });
  }

  const before = loadNotes();
  const existingCommitments = new Set(before.map((n) => n.commitment));
  let added = 0;
  let updated = 0;
  for (const n of verified) {
    if (existingCommitments.has(n.commitment)) updated++;
    else added++;
  }

  const notes = saveNotes(verified);
  return { added, updated, total: notes.length, notes };
}

/**
 * Generates a fresh random Semaphore v4 identity for a single shielded note of `denom`
 * (1, 10, or 100 tUSDT in base units). Matches `newNoteIdentity()` in `lib/zk.ts` & `scripts/e2e.ts`.
 */
export function createNoteSecret(denom: bigint, label?: string): CreatedNoteSecret {
  const denomStr = denom.toString();
  if (!VALID_DENOMS.has(denomStr)) {
    throw new Error(`Invalid note denomination ${denomStr}. Allowed: 1, 10, or 100 tUSDT.`);
  }
  const identity = new Identity();
  const note: StoredNote = {
    id: generateId(),
    denom: denomStr,
    secret: identity.export(),
    commitment: identity.commitment.toString(),
    createdAt: Date.now(),
    spent: false,
    ...(label ? { label } : {}),
  };
  return { note, identity };
}

/** Reconstructs the Semaphore `Identity` from a stored note's exported base64 secret. */
export function restoreNoteIdentity(secret: string): Identity {
  return Identity.import(secret);
}

/** Subscribes to local vault updates (both same-tab mutations and cross-tab storage events). */
export function subscribeNotes(onChange: (notes: StoredNote[]) => void): () => void {
  if (!isBrowser()) return () => {};
  const handleCustom = () => onChange(loadNotes());
  const handleStorage = (e: StorageEvent) => {
    if (e.key === NOTES_STORAGE_KEY || e.key === null) {
      onChange(loadNotes());
    }
  };
  window.addEventListener(NOTES_CHANGED_EVENT, handleCustom);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(NOTES_CHANGED_EVENT, handleCustom);
    window.removeEventListener("storage", handleStorage);
  };
}
