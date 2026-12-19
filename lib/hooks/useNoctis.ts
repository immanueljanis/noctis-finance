"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSyncExternalStore } from "react";
import {
  executeContract,
  parseContractError,
  queryAccount,
  queryAllMembers,
  queryAllNotes,
  queryConfig,
  queryIsRegistered,
  queryMecBalance,
  queryMemberTree,
  queryMerchants,
  queryNoteTree,
  queryOpenPlans,
  queryPlans,
  queryPool,
  queryPosition,
  queryStats,
  queryTusdtBalance,
  type TxResult,
} from "../chain";
import { DEPLOYMENT, ZK_ARTIFACTS } from "../deployment";
import {
  ACCOUNT_SCOPE_TEXT,
  NOTE_DENOMS,
  hookMsg,
  noteScopeText,
} from "../noctis";
import {
  createNoteSecret,
  loadNotes,
  markNoteSpent,
  restoreNoteIdentity,
  saveNotes,
  subscribeNotes,
  type StoredNote,
} from "../notes-store";
import {
  getRelayerEvents,
  getRelayerHealth,
  relayGrantFees,
  relayOpenAccount,
  relayShieldWithdraw,
  type RelayerEventsFilter,
} from "../relayer";
import type { TreeResponse } from "../types";
import { useNoctisWallet } from "../wallet";

export const noctisKeys = {
  all: ["noctis"] as const,
  stats: () => ["noctis", "stats"] as const,
  config: () => ["noctis", "config"] as const,
  pool: () => ["noctis", "pool"] as const,
  merchants: () => ["noctis", "merchants"] as const,
  memberTree: () => ["noctis", "memberTree"] as const,
  noteTrees: () => ["noctis", "noteTrees"] as const,
  relayerHealth: () => ["noctis", "relayerHealth"] as const,
  relayerEvents: (filter?: RelayerEventsFilter) =>
    ["noctis", "relayerEvents", filter ?? {}] as const,
  account: (address?: string | null) => ["noctis", "account", address ?? ""] as const,
  plans: (address?: string | null) => ["noctis", "plans", address ?? ""] as const,
  openPlans: () => ["noctis", "openPlans"] as const,
  position: (address?: string | null) => ["noctis", "position", address ?? ""] as const,
  isRegistered: (address?: string | null) =>
    ["noctis", "isRegistered", address ?? ""] as const,
  tusdtBalance: (address?: string | null) =>
    ["noctis", "tusdtBalance", address ?? ""] as const,
  mecBalance: (address?: string | null) =>
    ["noctis", "mecBalance", address ?? ""] as const,
};

export type NoteTreesMap = Record<"1000000" | "10000000" | "100000000", TreeResponse>;

export type OpenAccountStep = "tree" | "prove" | "relay" | "done";
export type ShieldSpendStep = "tree" | "prove" | "submit" | "done";
export type ShieldWithdrawStep = "tree" | "prove" | "relay" | "done";

export type ShieldNotesInput =
  | { denoms: readonly (string | bigint)[]; label?: string }
  | { denom: string | bigint; count?: number; label?: string };

export interface ShieldNotesResult extends TxResult {
  notes: StoredNote[];
}

function normalizeDenoms(input: ShieldNotesInput): bigint[] {
  if ("denoms" in input) {
    if (input.denoms.length === 0) {
      throw new Error("Select at least one note denomination.");
    }
    return input.denoms.map((d) => BigInt(d));
  }
  const count = input.count ?? 1;
  if (!Number.isInteger(count) || count < 1 || count > 20) {
    throw new Error("Note count must be between 1 and 20.");
  }
  const denom = BigInt(input.denom);
  return Array.from({ length: count }, () => denom);
}

function wrapError(err: unknown): Error {
  return new Error(parseContractError(err));
}

// ============================================================================
// Queries
// ============================================================================

export function useProtocolStats() {
  return useQuery({
    queryKey: noctisKeys.stats(),
    queryFn: queryStats,
    staleTime: 15_000,
  });
}

export function useProtocolConfig() {
  return useQuery({
    queryKey: noctisKeys.config(),
    queryFn: queryConfig,
    staleTime: 5 * 60_000,
  });
}

export function usePool() {
  return useQuery({
    queryKey: noctisKeys.pool(),
    queryFn: queryPool,
    staleTime: 15_000,
  });
}

export function useMerchants() {
  return useQuery({
    queryKey: noctisKeys.merchants(),
    queryFn: queryMerchants,
    staleTime: 60_000,
  });
}

export function useMemberTree() {
  return useQuery({
    queryKey: noctisKeys.memberTree(),
    queryFn: queryMemberTree,
    staleTime: 15_000,
  });
}

export function useNoteTrees() {
  return useQuery<NoteTreesMap>({
    queryKey: noctisKeys.noteTrees(),
    queryFn: async () => {
      const [t1, t10, t100] = await Promise.all(
        NOTE_DENOMS.map((denom) => queryNoteTree(denom)),
      );
      return {
        "1000000": t1,
        "10000000": t10,
        "100000000": t100,
      };
    },
    staleTime: 15_000,
  });
}

export function useRelayerHealth() {
  return useQuery({
    queryKey: noctisKeys.relayerHealth(),
    queryFn: getRelayerHealth,
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
}

export function useRelayerEvents(filter?: RelayerEventsFilter) {
  return useQuery({
    queryKey: noctisKeys.relayerEvents(filter),
    queryFn: () => getRelayerEvents(filter),
    staleTime: 10_000,
  });
}

export function useAccount(address?: string | null) {
  return useQuery({
    queryKey: noctisKeys.account(address),
    queryFn: () => queryAccount(address!),
    enabled: Boolean(address),
    staleTime: 10_000,
  });
}

export function usePlans(address?: string | null) {
  return useQuery({
    queryKey: noctisKeys.plans(address),
    queryFn: () => queryPlans(address!, undefined, 100),
    enabled: Boolean(address),
    staleTime: 10_000,
  });
}

export function useOpenPlans() {
  return useQuery({
    queryKey: noctisKeys.openPlans(),
    queryFn: () => queryOpenPlans(undefined, 100),
    staleTime: 15_000,
  });
}

export function usePosition(address?: string | null) {
  return useQuery({
    queryKey: noctisKeys.position(address),
    queryFn: () => queryPosition(address!),
    enabled: Boolean(address),
    staleTime: 15_000,
  });
}

export function useIsRegistered(address?: string | null) {
  return useQuery({
    queryKey: noctisKeys.isRegistered(address),
    queryFn: () => queryIsRegistered(address!),
    enabled: Boolean(address),
    staleTime: 15_000,
  });
}

export function useTusdtBalance(address?: string | null) {
  return useQuery({
    queryKey: noctisKeys.tusdtBalance(address),
    queryFn: () => queryTusdtBalance(address!),
    enabled: Boolean(address),
    staleTime: 10_000,
  });
}

export function useMecBalance(address?: string | null) {
  return useQuery({
    queryKey: noctisKeys.mecBalance(address),
    queryFn: () => queryMecBalance(address!),
    enabled: Boolean(address),
    staleTime: 10_000,
  });
}

const EMPTY_NOTES: StoredNote[] = [];
let cachedNotesRaw: string | null = null;
let cachedNotesSnapshot: StoredNote[] = EMPTY_NOTES;

function getNotesSnapshot(): StoredNote[] {
  if (typeof window === "undefined" || typeof window.localStorage === "undefined") {
    return EMPTY_NOTES;
  }
  const raw = window.localStorage.getItem("noctis_notes_v1");
  if (raw === cachedNotesRaw) return cachedNotesSnapshot;
  cachedNotesRaw = raw;
  cachedNotesSnapshot = loadNotes();
  return cachedNotesSnapshot;
}

function getNotesServerSnapshot(): StoredNote[] {
  return EMPTY_NOTES;
}

function subscribeNotesStore(onStoreChange: () => void): () => void {
  return subscribeNotes(() => onStoreChange());
}

/** Reactive subscription to the browser's local shielded note vault (`noctis_notes_v1`). */
export function useStoredNotes(): StoredNote[] {
  return useSyncExternalStore(subscribeNotesStore, getNotesSnapshot, getNotesServerSnapshot);
}

// ============================================================================
// Mutations
// ============================================================================

/** Mints testnet tUSDT from the faucet (defaults to ME ID wallet; supports `target: "noctis"`). */
export function useFaucet() {
  const qc = useQueryClient();
  const { meAddress, noctisAddress, relayerAddress, getMeClient, getNoctisClient } =
    useNoctisWallet();

  return useMutation<TxResult, Error, { target?: "me" | "noctis" } | void>({
    mutationFn: async (vars) => {
      try {
        const target = vars?.target ?? "me";
        if (target === "noctis") {
          if (!noctisAddress) throw new Error("Derive your anonymous Noctis identity first.");
          const client = await getNoctisClient();
          return await executeContract(
            client,
            noctisAddress,
            DEPLOYMENT.contracts.tusdt,
            { faucet: {} },
            { granter: relayerAddress ?? undefined, memo: "noctis faucet" },
          );
        }
        if (!meAddress) throw new Error("Connect your ME ID wallet in Keplr first.");
        const client = await getMeClient();
        return await executeContract(
          client,
          meAddress,
          DEPLOYMENT.contracts.tusdt,
          { faucet: {} },
          { memo: "noctis faucet" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ["noctis", "tusdtBalance"] });
      void qc.invalidateQueries({ queryKey: ["noctis", "mecBalance"] });
    },
  });
}

/** Registers the derived Semaphore identity commitment using the ME ID wallet. */
export function useRegisterMeId() {
  const qc = useQueryClient();
  const { meAddress, identityCommitment, getMeClient } = useNoctisWallet();

  return useMutation<TxResult, Error, { commitment?: string } | void>({
    mutationFn: async (vars) => {
      try {
        if (!meAddress) throw new Error("Connect your ME ID wallet in Keplr first.");
        const commitment = vars?.commitment ?? identityCommitment;
        if (!commitment) {
          throw new Error("Derive your Noctis identity first to compute your commitment.");
        }
        const client = await getMeClient();
        return await executeContract(
          client,
          meAddress,
          DEPLOYMENT.contracts.noctis,
          { register: { commitment } },
          { memo: "noctis register" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.isRegistered(meAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.memberTree() });
      void qc.invalidateQueries({ queryKey: noctisKeys.stats() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/**
 * Generates a Semaphore v4 Groth16 membership proof in the browser and relays
 * `OpenAccount` + `MsgGrantAllowance` through the Noctis relayer.
 */
export function useOpenAnonymousAccount() {
  const qc = useQueryClient();
  const { noctisAddress, semaphoreKey } = useNoctisWallet();

  return useMutation<
    TxResult,
    Error,
    { onStep?: (step: OpenAccountStep) => void } | void
  >({
    mutationFn: async (vars) => {
      try {
        if (!noctisAddress || !semaphoreKey) {
          throw new Error("Derive your anonymous Noctis identity first.");
        }

        vars?.onStep?.("tree");
        const [leaves, tree] = await Promise.all([
          queryAllMembers(),
          queryMemberTree(),
        ]);

        vars?.onStep?.("prove");
        const { identityFromKey, prove } = await import("../zk");
        const identity = identityFromKey(semaphoreKey);
        const proof = await prove(
          identity,
          leaves,
          tree.root,
          noctisAddress,
          ACCOUNT_SCOPE_TEXT,
          ZK_ARTIFACTS,
        );

        vars?.onStep?.("relay");
        const relayed = await relayOpenAccount(noctisAddress, proof);
        vars?.onStep?.("done");

        return {
          txHash: relayed.tx,
          height: relayed.height,
          gasUsed: relayed.gasUsed,
        };
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.account(noctisAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.stats() });
      void qc.invalidateQueries({ queryKey: noctisKeys.relayerHealth() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Requests a relayer gas fee grant repair (`POST /grant`) for an existing anonymous account. */
export function useRequestFeeGrant() {
  const qc = useQueryClient();
  const { noctisAddress } = useNoctisWallet();

  return useMutation<TxResult, Error, { account?: string } | void>({
    mutationFn: async (vars) => {
      try {
        const account = vars?.account ?? noctisAddress;
        if (!account) {
          throw new Error("Derive your anonymous Noctis identity first.");
        }
        const relayed = await relayGrantFees(account);
        return {
          txHash: relayed.tx,
          height: relayed.height,
          gasUsed: relayed.gasUsed,
        };
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.relayerHealth() });
      void qc.invalidateQueries({ queryKey: noctisKeys.account(noctisAddress) });
    },
  });
}

/**
 * Tops up the anonymous Noctis account balance via CW20 `Send` (`ReceiveMsg::TopUp`).
 * Signed by the anonymous Noctis account because `credit::top_up` credits `wrapper.sender`.
 */
export function useTopUpAccount() {
  const qc = useQueryClient();
  const { noctisAddress, relayerAddress, getNoctisClient } = useNoctisWallet();

  return useMutation<TxResult, Error, { amount: string | bigint }>({
    mutationFn: async ({ amount }) => {
      try {
        if (!noctisAddress) {
          throw new Error("Derive your anonymous Noctis identity first.");
        }
        const client = await getNoctisClient();
        return await executeContract(
          client,
          noctisAddress,
          DEPLOYMENT.contracts.tusdt,
          {
            send: {
              contract: DEPLOYMENT.contracts.noctis,
              amount: amount.toString(),
              msg: hookMsg({ top_up: {} }),
            },
          },
          { granter: relayerAddress ?? undefined, memo: "noctis top up" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.account(noctisAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.tusdtBalance(noctisAddress) });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Toggles keeper autodebit on the anonymous Noctis account. */
export function useSetAutodebit() {
  const qc = useQueryClient();
  const { noctisAddress, relayerAddress, getNoctisClient } = useNoctisWallet();

  return useMutation<TxResult, Error, { on: boolean }>({
    mutationFn: async ({ on }) => {
      try {
        if (!noctisAddress) {
          throw new Error("Derive your anonymous Noctis identity first.");
        }
        const client = await getNoctisClient();
        return await executeContract(
          client,
          noctisAddress,
          DEPLOYMENT.contracts.noctis,
          { set_autodebit: { on } },
          { granter: relayerAddress ?? undefined, memo: "noctis autodebit" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.account(noctisAddress) });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Opens a PayLater installment plan with an allowlisted merchant using the anonymous Noctis account. */
export function useCheckout() {
  const qc = useQueryClient();
  const { noctisAddress, relayerAddress, getNoctisClient } = useNoctisWallet();

  return useMutation<
    TxResult,
    Error,
    { merchant: string; orderId: string; price: string | bigint; tenor: number }
  >({
    mutationFn: async ({ merchant, orderId, price, tenor }) => {
      try {
        if (!noctisAddress) {
          throw new Error("Derive your anonymous Noctis identity first.");
        }
        const client = await getNoctisClient();
        return await executeContract(
          client,
          noctisAddress,
          DEPLOYMENT.contracts.noctis,
          {
            checkout: {
              merchant,
              order_id: orderId,
              price: price.toString(),
              tenor,
            },
          },
          { granter: relayerAddress ?? undefined, memo: "noctis checkout" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.account(noctisAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.plans(noctisAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.openPlans() });
      void qc.invalidateQueries({ queryKey: noctisKeys.pool() });
      void qc.invalidateQueries({ queryKey: noctisKeys.stats() });
      void qc.invalidateQueries({ queryKey: ["noctis", "tusdtBalance"] });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Borrows a cash loan into the anonymous Noctis balance (requires Tier 1+). */
export function useBorrow() {
  const qc = useQueryClient();
  const { noctisAddress, relayerAddress, getNoctisClient } = useNoctisWallet();

  return useMutation<TxResult, Error, { amount: string | bigint; tenor: number }>({
    mutationFn: async ({ amount, tenor }) => {
      try {
        if (!noctisAddress) {
          throw new Error("Derive your anonymous Noctis identity first.");
        }
        const client = await getNoctisClient();
        return await executeContract(
          client,
          noctisAddress,
          DEPLOYMENT.contracts.noctis,
          {
            borrow: {
              amount: amount.toString(),
              tenor,
            },
          },
          { granter: relayerAddress ?? undefined, memo: "noctis borrow" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.account(noctisAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.plans(noctisAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.openPlans() });
      void qc.invalidateQueries({ queryKey: noctisKeys.pool() });
      void qc.invalidateQueries({ queryKey: noctisKeys.stats() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Pays the next unpaid installment of a plan from the anonymous Noctis balance. */
export function usePayInstallment() {
  const qc = useQueryClient();
  const { noctisAddress, relayerAddress, getNoctisClient } = useNoctisWallet();

  return useMutation<TxResult, Error, { planId: number }>({
    mutationFn: async ({ planId }) => {
      try {
        if (!noctisAddress) {
          throw new Error("Derive your anonymous Noctis identity first.");
        }
        const client = await getNoctisClient();
        return await executeContract(
          client,
          noctisAddress,
          DEPLOYMENT.contracts.noctis,
          { pay_installment: { plan_id: planId } },
          { granter: relayerAddress ?? undefined, memo: "noctis pay installment" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.account(noctisAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.plans(noctisAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.openPlans() });
      void qc.invalidateQueries({ queryKey: noctisKeys.pool() });
      void qc.invalidateQueries({ queryKey: noctisKeys.stats() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Permissionlessly marks an overdue account in default (signed by ME ID or Noctis wallet). */
export function useMarkDefault() {
  const qc = useQueryClient();
  const { meAddress, noctisAddress, relayerAddress, getMeClient, getNoctisClient } =
    useNoctisWallet();

  return useMutation<
    TxResult,
    Error,
    { account: string; signer?: "me" | "noctis" }
  >({
    mutationFn: async ({ account, signer }) => {
      try {
        const useNoctis =
          signer === "noctis" || (!meAddress && Boolean(noctisAddress));
        if (useNoctis) {
          if (!noctisAddress) {
            throw new Error("Derive your anonymous Noctis identity or connect Keplr first.");
          }
          const client = await getNoctisClient();
          return await executeContract(
            client,
            noctisAddress,
            DEPLOYMENT.contracts.noctis,
            { mark_default: { account } },
            { granter: relayerAddress ?? undefined, memo: "noctis mark default" },
          );
        }
        if (!meAddress) {
          throw new Error("Connect your ME ID wallet in Keplr first.");
        }
        const client = await getMeClient();
        return await executeContract(
          client,
          meAddress,
          DEPLOYMENT.contracts.noctis,
          { mark_default: { account } },
          { memo: "noctis mark default" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: noctisKeys.account(vars.account) });
      void qc.invalidateQueries({ queryKey: noctisKeys.plans(vars.account) });
      void qc.invalidateQueries({ queryKey: noctisKeys.openPlans() });
      void qc.invalidateQueries({ queryKey: noctisKeys.pool() });
      void qc.invalidateQueries({ queryKey: noctisKeys.stats() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Deposits tUSDT into the lender liquidity pool using the ME ID wallet. */
export function usePoolDeposit() {
  const qc = useQueryClient();
  const { meAddress, getMeClient } = useNoctisWallet();

  return useMutation<TxResult, Error, { amount: string | bigint }>({
    mutationFn: async ({ amount }) => {
      try {
        if (!meAddress) throw new Error("Connect your ME ID wallet in Keplr first.");
        const client = await getMeClient();
        return await executeContract(
          client,
          meAddress,
          DEPLOYMENT.contracts.tusdt,
          {
            send: {
              contract: DEPLOYMENT.contracts.noctis,
              amount: amount.toString(),
              msg: hookMsg({ pool_deposit: {} }),
            },
          },
          { memo: "noctis pool deposit" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.pool() });
      void qc.invalidateQueries({ queryKey: noctisKeys.position(meAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.tusdtBalance(meAddress) });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Burns lender pool shares for tUSDT using the ME ID wallet. */
export function usePoolWithdraw() {
  const qc = useQueryClient();
  const { meAddress, getMeClient } = useNoctisWallet();

  return useMutation<TxResult, Error, { shares: string | bigint }>({
    mutationFn: async ({ shares }) => {
      try {
        if (!meAddress) throw new Error("Connect your ME ID wallet in Keplr first.");
        const client = await getMeClient();
        return await executeContract(
          client,
          meAddress,
          DEPLOYMENT.contracts.noctis,
          { pool_withdraw: { shares: shares.toString() } },
          { memo: "noctis pool withdraw" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.pool() });
      void qc.invalidateQueries({ queryKey: noctisKeys.position(meAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.tusdtBalance(meAddress) });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/**
 * Deposits fixed-denomination tUSDT note(s) into Private Transfer using the ME ID wallet,
 * persisting the generated note secrets to the local browser vault (`noctis_notes_v1`).
 */
export function useShieldDeposit() {
  const qc = useQueryClient();
  const { meAddress, getMeClient } = useNoctisWallet();

  return useMutation<ShieldNotesResult, Error, ShieldNotesInput>({
    mutationFn: async (input) => {
      try {
        if (!meAddress) throw new Error("Connect your ME ID wallet in Keplr first.");
        const denoms = normalizeDenoms(input);
        const created = denoms.map((d) => createNoteSecret(d, input.label));
        const total = denoms.reduce((sum, d) => sum + d, 0n);
        const noteMsgs = created.map(({ note }) => ({
          denom: note.denom,
          commitment: note.commitment,
        }));

        const client = await getMeClient();
        const tx = await executeContract(
          client,
          meAddress,
          DEPLOYMENT.contracts.tusdt,
          {
            send: {
              contract: DEPLOYMENT.contracts.noctis,
              amount: total.toString(),
              msg: hookMsg({ shield_deposit: { notes: noteMsgs } }),
            },
          },
          { memo: "noctis shield deposit" },
        );

        const stored = created.map(({ note }) => ({
          ...note,
          depositTx: tx.txHash,
        }));
        saveNotes(stored);

        return { ...tx, notes: stored };
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.noteTrees() });
      void qc.invalidateQueries({ queryKey: noctisKeys.tusdtBalance(meAddress) });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/**
 * Spends a stored shielded note into the anonymous Noctis account balance using a browser Groth16 proof.
 */
export function useShieldToBalance() {
  const qc = useQueryClient();
  const { noctisAddress, relayerAddress, getNoctisClient } = useNoctisWallet();

  return useMutation<
    TxResult,
    Error,
    { note: StoredNote; onStep?: (step: ShieldSpendStep) => void }
  >({
    mutationFn: async ({ note, onStep }) => {
      try {
        if (!noctisAddress) {
          throw new Error("Derive your anonymous Noctis identity first.");
        }

        onStep?.("tree");
        const [leaves, tree] = await Promise.all([
          queryAllNotes(note.denom),
          queryNoteTree(note.denom),
        ]);

        onStep?.("prove");
        const { prove } = await import("../zk");
        const identity = restoreNoteIdentity(note.secret);
        const proof = await prove(
          identity,
          leaves,
          tree.root,
          noctisAddress,
          noteScopeText(BigInt(note.denom)),
          ZK_ARTIFACTS,
        );

        onStep?.("submit");
        const client = await getNoctisClient();
        const tx = await executeContract(
          client,
          noctisAddress,
          DEPLOYMENT.contracts.noctis,
          { shield_to_balance: { denom: note.denom, proof } },
          { granter: relayerAddress ?? undefined, memo: "noctis shield to balance" },
        );

        markNoteSpent(note.commitment, tx.txHash);
        onStep?.("done");
        return tx;
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.account(noctisAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.noteTrees() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/**
 * Converts part of the anonymous Noctis account balance into shielded note(s)
 * and saves the generated note secrets to the local vault.
 */
export function useBalanceToShield() {
  const qc = useQueryClient();
  const { noctisAddress, relayerAddress, getNoctisClient } = useNoctisWallet();

  return useMutation<ShieldNotesResult, Error, ShieldNotesInput>({
    mutationFn: async (input) => {
      try {
        if (!noctisAddress) {
          throw new Error("Derive your anonymous Noctis identity first.");
        }
        const denoms = normalizeDenoms(input);
        const created = denoms.map((d) => createNoteSecret(d, input.label));
        const noteMsgs = created.map(({ note }) => ({
          denom: note.denom,
          commitment: note.commitment,
        }));

        const client = await getNoctisClient();
        const tx = await executeContract(
          client,
          noctisAddress,
          DEPLOYMENT.contracts.noctis,
          { balance_to_shield: { notes: noteMsgs } },
          { granter: relayerAddress ?? undefined, memo: "noctis balance to shield" },
        );

        const stored = created.map(({ note }) => ({
          ...note,
          depositTx: tx.txHash,
        }));
        saveNotes(stored);

        return { ...tx, notes: stored };
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.account(noctisAddress) });
      void qc.invalidateQueries({ queryKey: noctisKeys.noteTrees() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/**
 * Generates a Groth16 note proof bound to `recipient` and asks the relayer to pay out
 * tUSDT via `POST /shield-withdraw` so the anonymous account never signs the withdrawal.
 */
export function useShieldWithdraw() {
  const qc = useQueryClient();

  return useMutation<
    TxResult,
    Error,
    { note: StoredNote; recipient: string; onStep?: (step: ShieldWithdrawStep) => void }
  >({
    mutationFn: async ({ note, recipient, onStep }) => {
      try {
        const trimmedRecipient = recipient.trim();
        if (!trimmedRecipient.startsWith("me1")) {
          throw new Error("Recipient must be a valid me1 address with an active ME ID.");
        }

        onStep?.("tree");
        const [leaves, tree] = await Promise.all([
          queryAllNotes(note.denom),
          queryNoteTree(note.denom),
        ]);

        onStep?.("prove");
        const { prove } = await import("../zk");
        const identity = restoreNoteIdentity(note.secret);
        const proof = await prove(
          identity,
          leaves,
          tree.root,
          trimmedRecipient,
          noteScopeText(BigInt(note.denom)),
          ZK_ARTIFACTS,
        );

        onStep?.("relay");
        const relayed = await relayShieldWithdraw(note.denom, proof, trimmedRecipient);
        markNoteSpent(note.commitment, relayed.tx);
        onStep?.("done");

        return {
          txHash: relayed.tx,
          height: relayed.height,
          gasUsed: relayed.gasUsed,
        };
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: (_res, vars) => {
      void qc.invalidateQueries({ queryKey: noctisKeys.noteTrees() });
      void qc.invalidateQueries({ queryKey: noctisKeys.tusdtBalance(vars.recipient.trim()) });
      void qc.invalidateQueries({ queryKey: noctisKeys.relayerHealth() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Admin: adds an allowlisted PayLater merchant using the admin ME ID wallet. */
export function useAddMerchant() {
  const qc = useQueryClient();
  const { meAddress, getMeClient } = useNoctisWallet();

  return useMutation<TxResult, Error, { address: string; name: string }>({
    mutationFn: async ({ address, name }) => {
      try {
        if (!meAddress) throw new Error("Connect your admin ME ID wallet in Keplr first.");
        const client = await getMeClient();
        return await executeContract(
          client,
          meAddress,
          DEPLOYMENT.contracts.noctis,
          { add_merchant: { address, name } },
          { memo: "noctis add merchant" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.merchants() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Admin: removes an allowlisted PayLater merchant using the admin ME ID wallet. */
export function useRemoveMerchant() {
  const qc = useQueryClient();
  const { meAddress, getMeClient } = useNoctisWallet();

  return useMutation<TxResult, Error, { address: string }>({
    mutationFn: async ({ address }) => {
      try {
        if (!meAddress) throw new Error("Connect your admin ME ID wallet in Keplr first.");
        const client = await getMeClient();
        return await executeContract(
          client,
          meAddress,
          DEPLOYMENT.contracts.noctis,
          { remove_merchant: { address } },
          { memo: "noctis remove merchant" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.merchants() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}

/** Admin: pauses or unpauses new credit and deposits using the admin ME ID wallet. */
export function useSetPaused() {
  const qc = useQueryClient();
  const { meAddress, getMeClient } = useNoctisWallet();

  return useMutation<TxResult, Error, { paused: boolean }>({
    mutationFn: async ({ paused }) => {
      try {
        if (!meAddress) throw new Error("Connect your admin ME ID wallet in Keplr first.");
        const client = await getMeClient();
        return await executeContract(
          client,
          meAddress,
          DEPLOYMENT.contracts.noctis,
          { set_paused: { paused } },
          { memo: paused ? "noctis pause" : "noctis unpause" },
        );
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: noctisKeys.stats() });
      void qc.invalidateQueries({ queryKey: noctisKeys.config() });
      void qc.invalidateQueries({ queryKey: ["noctis", "relayerEvents"] });
    },
  });
}
