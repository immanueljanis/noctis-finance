"use client";

import { Identity } from "@semaphore-protocol/identity";
import { NOTE_DENOMS } from "./noctis";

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

function persistNotes(notes: StoredNote[]): StoredNote[] {
  if (!isBrowser()) return notes;
  window.localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
  window.dispatchEvent(new CustomEvent(NOTES_CHANGED_EVENT));
  return notes;
}

/** Loads all shielded notes stored in the browser vault, newest first. */
export function loadNotes(): StoredNote[] {
  if (!isBrowser()) return [];
  try {
    const raw = window.localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidStoredNote).sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

/** Saves (inserts or updates by commitment/id) one shielded note in local storage. */
export function saveNote(note: StoredNote): StoredNote[] {
  return saveNotes([note]);
}

/** Saves multiple shielded notes atomically in local storage. */
export function saveNotes(incoming: readonly StoredNote[]): StoredNote[] {
  const existing = loadNotes();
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
    });
  }
  const merged = [...byCommitment.values()].sort((a, b) => b.createdAt - a.createdAt);
  return persistNotes(merged);
}

/** Marks a note as spent by its commitment and records the spending transaction hash. */
export function markNoteSpent(commitment: string, txHash?: string): StoredNote[] {
  const updated = loadNotes().map((n) =>
    n.commitment === commitment
      ? { ...n, spent: true, spentTx: txHash ?? n.spentTx }
      : n,
  );
  return persistNotes(updated);
}

/** Deletes a note from the local vault by its `id`. */
export function deleteNote(id: string): StoredNote[] {
  const filtered = loadNotes().filter((n) => n.id !== id);
  return persistNotes(filtered);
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
