"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useSyncExternalStore } from "react";
import {
  executeAsNoctis,
  executeContract,
  parseContractError,
  queryAccount,
  queryConfig,
  queryIsRegistered,
  queryMecBalance,
  queryMemberTree,
  queryMerchants,
  queryNoteTree,
  queryNullifierUsed,
  queryOrder,
  queryOpenPlans,
  queryPlans,
  queryPool,
  queryPosition,
  queryStats,
  queryTusdtBalance,
  readMemberTree,
  readNoteTree,
  txFailed,
  type TxOptions,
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
  broadcastWithPendingNotes,
  confirmNotes,
  createNoteSecret,
  dropNotesOfTx,
  loadNotes,
  markNoteSpent,
  restoreNoteIdentity,
  subscribeNotes,
  type StoredNote,
} from "../notes-store";
import {
  getRelayerEvents,
  getRelayerHealth,
  relayGrantFees,
  relayOpenAccount,
  relayShieldWithdraw,
  type RelayedTxResponse,
  type RelayerEventsFilter,
} from "../relayer";
import { unlessAlreadyDone } from "../errors";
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

function relayedTx(relayed: RelayedTxResponse): TxResult {
  return { txHash: relayed.tx, height: relayed.height, gasUsed: relayed.gasUsed };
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

const subscribeNever = () => () => {};

/** False in the server render and in the hydration render, true after: the two first renders always match. */
export function useHydrated(): boolean {
  return useSyncExternalStore(subscribeNever, () => true, () => false);
}

/**
 * Backend health. Until hydration ends it reads as still loading, like the server HTML: a refused request fails at
 * once, so a part of the page that hydrates later would otherwise render "Offline" over the server's "Polling".
 */
export function useRelayerHealth() {
  const hydrated = useHydrated();
  const query = useQuery({
    queryKey: noctisKeys.relayerHealth(),
    queryFn: getRelayerHealth,
    staleTime: 30_000,
    refetchInterval: 30_000,
  });
  return hydrated ? query : ({ ...query, data: undefined, isLoading: true, isError: false, isFetching: false } as typeof query);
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

/**
 * Settles pending vault notes: a note whose commitment is now a leaf of its tree is confirmed, and the notes of a tx
 * that is in a block but failed are dropped. A note whose tx is not found yet stays pending, because it may still land.
 */
export async function confirmPendingNotes(): Promise<void> {
  const pending = loadNotes().filter((n) => n.status === "pending");
  for (const denom of new Set(pending.map((n) => n.denom))) {
    confirmNotes(denom, (await readNoteTree(denom)).leaves);
  }
  const stillPending = loadNotes().filter((n) => n.status === "pending" && n.depositTx);
  for (const txHash of new Set(stillPending.map((n) => n.depositTx as string))) {
    if (await txFailed(txHash)) dropNotesOfTx(txHash);
  }
}

/**
 * Reactive subscription to the browser's local shielded note vault (`noctis_notes_v1`), pending notes included.
 * While the vault holds pending notes it checks the chain now and every 15 seconds, so a note whose tx landed after a
 * lost answer gets confirmed and a retry is not blocked by a note that already settled.
 */
export function useStoredNotes(): StoredNote[] {
  const notes = useSyncExternalStore(subscribeNotesStore, getNotesSnapshot, getNotesServerSnapshot);
  const pendingKey = notes
    .filter((n) => n.status === "pending")
    .map((n) => n.commitment)
    .join(",");
  useEffect(() => {
    if (!pendingKey) return;
    const settle = () => void confirmPendingNotes().catch(() => undefined);
    settle();
    const timer = window.setInterval(settle, 15_000);
    return () => window.clearInterval(timer);
  }, [pendingKey]);
  return notes;
}

// ============================================================================
// Mutations
// ============================================================================

type RefreshKeys = readonly (readonly unknown[])[];

const EVENTS = ["noctis", "relayerEvents"] as const;
const NEED_ME = "Connect your ME ID wallet in Keplr first.";
const NEED_ADMIN = "Connect your admin ME ID wallet in Keplr first.";
const NEED_NOCTIS = "Unlock your private account first.";

/** One wallet mutation: errors come out as plain text, and the `refresh` query keys are invalidated after success. */
function useTxMutation<TData, TVars>(
  run: (vars: TVars) => Promise<TData>,
  refresh: (vars: TVars) => RefreshKeys,
) {
  const qc = useQueryClient();
  return useMutation<TData, Error, TVars>({
    mutationFn: async (vars) => {
      try {
        return await run(vars);
      } catch (err) {
        throw wrapError(err);
      }
    },
    onSuccess: (_res, vars) => {
      for (const queryKey of refresh(vars)) void qc.invalidateQueries({ queryKey });
    },
  });
}

/** The wallet context plus `asMe` (the ME ID wallet signs and pays) and `asNoctis` (the anonymous account signs, the relayer grant pays). */
function useSigners() {
  const wallet = useNoctisWallet();
  const { meAddress, noctisAddress, getMeClient, getNoctisClient } = wallet;
  const asMe = async (
    contract: string,
    msg: Record<string, unknown>,
    opts: TxOptions,
    missing = NEED_ME,
  ): Promise<TxResult> => {
    if (!meAddress) throw new Error(missing);
    return executeContract(await getMeClient(), meAddress, contract, msg, opts);
  };
  const asNoctis = async (contract: string, msg: Record<string, unknown>, opts: TxOptions): Promise<TxResult> => {
    if (!noctisAddress) throw new Error(NEED_NOCTIS);
    return executeAsNoctis(await getNoctisClient(), noctisAddress, contract, msg, opts);
  };
  return { ...wallet, asMe, asNoctis };
}

/** The keys a credit change (checkout, borrow, installment) refreshes for `account`. */
function creditKeys(account: string | null): RefreshKeys {
  return [
    noctisKeys.account(account),
    noctisKeys.plans(account),
    noctisKeys.openPlans(),
    noctisKeys.pool(),
    noctisKeys.stats(),
    EVENTS,
  ];
}

/** Mints testnet tUSDT from the faucet (defaults to ME ID wallet; supports `target: "noctis"`). */
export function useFaucet() {
  const { asMe, asNoctis } = useSigners();
  return useTxMutation<TxResult, { target?: "me" | "noctis" } | void>(
    (vars) =>
      vars?.target === "noctis"
        ? asNoctis(DEPLOYMENT.contracts.tusdt, { faucet: {} }, { memo: "noctis faucet" })
        : asMe(DEPLOYMENT.contracts.tusdt, { faucet: {} }, { memo: "noctis faucet" }),
    () => [
      ["noctis", "tusdtBalance"],
      ["noctis", "mecBalance"],
    ],
  );
}

/** Registers the derived Semaphore identity commitment using the ME ID wallet. */
export function useRegisterMeId() {
  const { meAddress, identityCommitment, asMe } = useSigners();
  return useTxMutation<TxResult, { commitment?: string } | void>(
    (vars) => {
      if (!meAddress) throw new Error(NEED_ME);
      const commitment = vars?.commitment ?? identityCommitment;
      if (!commitment) {
        throw new Error("Unlock your private account first.");
      }
      return asMe(DEPLOYMENT.contracts.noctis, { register: { commitment } }, { memo: "noctis register" });
    },
    () => [noctisKeys.isRegistered(meAddress), noctisKeys.memberTree(), noctisKeys.stats(), EVENTS],
  );
}

/**
 * Generates a Semaphore v4 Groth16 membership proof in the browser and relays
 * `OpenAccount` + `MsgGrantAllowance` through the Noctis relayer.
 */
export function useOpenAnonymousAccount() {
  const { noctisAddress, semaphoreKey } = useNoctisWallet();
  return useTxMutation<TxResult, { onStep?: (step: OpenAccountStep) => void } | void>(
    async (vars) => {
      if (!noctisAddress || !semaphoreKey) throw new Error(NEED_NOCTIS);

      vars?.onStep?.("tree");
      const tree = await readMemberTree();

      vars?.onStep?.("prove");
      const { identityFromKey, prove } = await import("../zk");
      const identity = identityFromKey(semaphoreKey);
      const proof = await prove(identity, tree.leaves, tree.root, noctisAddress, ACCOUNT_SCOPE_TEXT, ZK_ARTIFACTS);

      vars?.onStep?.("relay");
      const tx = await unlessAlreadyDone(
        async () => relayedTx(await relayOpenAccount(noctisAddress, proof)),
        async () => (await queryAccount(noctisAddress))?.account.nullifier === proof.nullifier,
      );
      vars?.onStep?.("done");
      return tx;
    },
    () => [noctisKeys.account(noctisAddress), noctisKeys.stats(), noctisKeys.relayerHealth(), EVENTS],
  );
}

/** Requests a relayer gas fee grant repair (`POST /grant`) for an existing anonymous account. */
export function useRequestFeeGrant() {
  const { noctisAddress } = useNoctisWallet();
  return useTxMutation<TxResult, { account?: string } | void>(
    async (vars) => {
      const account = vars?.account ?? noctisAddress;
      if (!account) throw new Error(NEED_NOCTIS);
      return relayedTx(await relayGrantFees(account));
    },
    () => [noctisKeys.relayerHealth(), noctisKeys.account(noctisAddress)],
  );
}

/**
 * Tops up the anonymous Noctis account balance via CW20 `Send` (`ReceiveMsg::TopUp`).
 * Signed by the anonymous Noctis account because `credit::top_up` credits `wrapper.sender`.
 */
export function useTopUpAccount() {
  const { noctisAddress, asNoctis } = useSigners();
  return useTxMutation<TxResult, { amount: string | bigint }>(
    ({ amount }) =>
      asNoctis(
        DEPLOYMENT.contracts.tusdt,
        {
          send: {
            contract: DEPLOYMENT.contracts.noctis,
            amount: amount.toString(),
            msg: hookMsg({ top_up: {} }),
          },
        },
        { memo: "noctis top up" },
      ),
    () => [noctisKeys.account(noctisAddress), noctisKeys.tusdtBalance(noctisAddress), EVENTS],
  );
}

/** Toggles keeper autodebit on the anonymous Noctis account. */
export function useSetAutodebit() {
  const { noctisAddress, asNoctis } = useSigners();
  return useTxMutation<TxResult, { on: boolean }>(
    ({ on }) => asNoctis(DEPLOYMENT.contracts.noctis, { set_autodebit: { on } }, { memo: "noctis autodebit" }),
    () => [noctisKeys.account(noctisAddress), EVENTS],
  );
}

/** Opens a PayLater installment plan with an allowlisted merchant using the anonymous Noctis account. */
export function useCheckout() {
  const { noctisAddress, asNoctis } = useSigners();
  return useTxMutation<TxResult, { merchant: string; orderId: string; price: string | bigint; tenor: number }>(
    ({ merchant, orderId, price, tenor }) =>
      unlessAlreadyDone(
        () =>
          asNoctis(
            DEPLOYMENT.contracts.noctis,
            { checkout: { merchant, order_id: orderId, price: price.toString(), tenor } },
            { memo: "noctis checkout" },
          ),
        async () => (await queryOrder(merchant, orderId))?.account === noctisAddress,
      ),
    () => [...creditKeys(noctisAddress), ["noctis", "tusdtBalance"]],
  );
}

/** Borrows a cash loan into the anonymous Noctis balance (requires Tier 1+). */
export function useBorrow() {
  const { noctisAddress, asNoctis } = useSigners();
  return useTxMutation<TxResult, { amount: string | bigint; tenor: number }>(
    ({ amount, tenor }) =>
      asNoctis(
        DEPLOYMENT.contracts.noctis,
        { borrow: { amount: amount.toString(), tenor } },
        { memo: "noctis borrow" },
      ),
    () => creditKeys(noctisAddress),
  );
}

/** Pays the next unpaid installment of a plan from the anonymous Noctis balance. */
export function usePayInstallment() {
  const { noctisAddress, asNoctis } = useSigners();
  return useTxMutation<TxResult, { planId: number }>(
    ({ planId }) =>
      asNoctis(
        DEPLOYMENT.contracts.noctis,
        { pay_installment: { plan_id: planId } },
        { memo: "noctis pay installment" },
      ),
    () => creditKeys(noctisAddress),
  );
}

/** Deposits tUSDT into the lender liquidity pool using the ME ID wallet. */
export function usePoolDeposit() {
  const { meAddress, asMe } = useSigners();
  return useTxMutation<TxResult, { amount: string | bigint }>(
    ({ amount }) =>
      asMe(
        DEPLOYMENT.contracts.tusdt,
        {
          send: {
            contract: DEPLOYMENT.contracts.noctis,
            amount: amount.toString(),
            msg: hookMsg({ pool_deposit: {} }),
          },
        },
        { memo: "noctis pool deposit" },
      ),
    () => [noctisKeys.pool(), noctisKeys.position(meAddress), noctisKeys.tusdtBalance(meAddress), EVENTS],
  );
}

/** Burns lender pool shares for tUSDT using the ME ID wallet. */
export function usePoolWithdraw() {
  const { meAddress, asMe } = useSigners();
  return useTxMutation<TxResult, { shares: string | bigint }>(
    ({ shares }) =>
      asMe(
        DEPLOYMENT.contracts.noctis,
        { pool_withdraw: { shares: shares.toString() } },
        { memo: "noctis pool withdraw" },
      ),
    () => [noctisKeys.pool(), noctisKeys.position(meAddress), noctisKeys.tusdtBalance(meAddress), EVENTS],
  );
}

/**
 * Deposits fixed-denomination tUSDT note(s) into Private Transfer using the ME ID wallet,
 * persisting the generated note secrets to the local browser vault (`noctis_notes_v1`).
 */
export function useShieldDeposit() {
  const { meAddress, asMe } = useSigners();
  return useTxMutation<ShieldNotesResult, ShieldNotesInput>(
    async (input) => {
      if (!meAddress) throw new Error(NEED_ME);
      const denoms = normalizeDenoms(input);
      const created = denoms.map((d) => createNoteSecret(d, input.label).note);
      const total = denoms.reduce((sum, d) => sum + d, 0n);
      const noteMsgs = created.map(({ denom, commitment }) => ({ denom, commitment }));
      const result = await broadcastWithPendingNotes(created, (beforeBroadcast) =>
        asMe(
          DEPLOYMENT.contracts.tusdt,
          {
            send: {
              contract: DEPLOYMENT.contracts.noctis,
              amount: total.toString(),
              msg: hookMsg({ shield_deposit: { notes: noteMsgs } }),
            },
          },
          { memo: "noctis shield deposit", beforeBroadcast },
        ),
      );
      await confirmPendingNotes().catch(() => undefined);
      return result;
    },
    () => [noctisKeys.noteTrees(), noctisKeys.tusdtBalance(meAddress), EVENTS],
  );
}

/**
 * Spends a stored shielded note into the anonymous Noctis account balance using a browser Groth16 proof.
 */
export function useShieldToBalance() {
  const { noctisAddress, asNoctis } = useSigners();
  return useTxMutation<TxResult, { note: StoredNote; onStep?: (step: ShieldSpendStep) => void }>(
    async ({ note, onStep }) => {
      if (!noctisAddress) throw new Error(NEED_NOCTIS);

      onStep?.("tree");
      const tree = await readNoteTree(note.denom);

      onStep?.("prove");
      const { prove } = await import("../zk");
      const identity = restoreNoteIdentity(note.secret);
      const scope = noteScopeText(BigInt(note.denom));
      const proof = await prove(identity, tree.leaves, tree.root, noctisAddress, scope, ZK_ARTIFACTS);

      onStep?.("submit");
      const tx = await unlessAlreadyDone(
        () =>
          asNoctis(
            DEPLOYMENT.contracts.noctis,
            { shield_to_balance: { denom: note.denom, proof } },
            { memo: "noctis shield to balance" },
          ),
        () => queryNullifierUsed(proof.nullifier),
      );
      markNoteSpent(note.commitment, tx.txHash || undefined);
      onStep?.("done");
      return tx;
    },
    () => [noctisKeys.account(noctisAddress), noctisKeys.noteTrees(), EVENTS],
  );
}

/**
 * Converts part of the anonymous Noctis account balance into shielded note(s)
 * and saves the generated note secrets to the local vault.
 */
export function useBalanceToShield() {
  const { noctisAddress, asNoctis } = useSigners();
  return useTxMutation<ShieldNotesResult, ShieldNotesInput>(
    async (input) => {
      if (!noctisAddress) throw new Error(NEED_NOCTIS);
      const denoms = normalizeDenoms(input);
      const created = denoms.map((d) => createNoteSecret(d, input.label).note);
      const noteMsgs = created.map(({ denom, commitment }) => ({ denom, commitment }));
      const result = await broadcastWithPendingNotes(created, (beforeBroadcast) =>
        asNoctis(
          DEPLOYMENT.contracts.noctis,
          { balance_to_shield: { notes: noteMsgs } },
          { memo: "noctis balance to shield", beforeBroadcast },
        ),
      );
      await confirmPendingNotes().catch(() => undefined);
      return result;
    },
    () => [noctisKeys.account(noctisAddress), noctisKeys.noteTrees(), EVENTS],
  );
}

/**
 * Generates a Groth16 note proof bound to `recipient` and asks the relayer to pay out
 * tUSDT via `POST /shield-withdraw` so the anonymous account never signs the withdrawal.
 */
export function useShieldWithdraw() {
  return useTxMutation<
    TxResult,
    { note: StoredNote; recipient: string; onStep?: (step: ShieldWithdrawStep) => void }
  >(
    async ({ note, recipient, onStep }) => {
      const trimmedRecipient = recipient.trim();
      if (!trimmedRecipient.startsWith("me1")) {
        throw new Error("Recipient must be a valid me1 address with an active ME ID.");
      }

      onStep?.("tree");
      const tree = await readNoteTree(note.denom);

      onStep?.("prove");
      const { prove } = await import("../zk");
      const identity = restoreNoteIdentity(note.secret);
      const scope = noteScopeText(BigInt(note.denom));
      const proof = await prove(identity, tree.leaves, tree.root, trimmedRecipient, scope, ZK_ARTIFACTS);

      onStep?.("relay");
      const tx = await unlessAlreadyDone(
        async () => relayedTx(await relayShieldWithdraw(note.denom, proof, trimmedRecipient)),
        () => queryNullifierUsed(proof.nullifier),
      );
      markNoteSpent(note.commitment, tx.txHash || undefined);
      onStep?.("done");
      return tx;
    },
    (vars) => [
      noctisKeys.noteTrees(),
      noctisKeys.tusdtBalance(vars.recipient.trim()),
      noctisKeys.relayerHealth(),
      EVENTS,
    ],
  );
}

/** Admin: adds an allowlisted PayLater merchant using the admin ME ID wallet. */
export function useAddMerchant() {
  const { asMe } = useSigners();
  return useTxMutation<TxResult, { address: string; name: string }>(
    ({ address, name }) =>
      asMe(
        DEPLOYMENT.contracts.noctis,
        { add_merchant: { address, name } },
        { memo: "noctis add merchant" },
        NEED_ADMIN,
      ),
    () => [noctisKeys.merchants(), EVENTS],
  );
}

/** Admin: removes an allowlisted PayLater merchant using the admin ME ID wallet. */
export function useRemoveMerchant() {
  const { asMe } = useSigners();
  return useTxMutation<TxResult, { address: string }>(
    ({ address }) =>
      asMe(
        DEPLOYMENT.contracts.noctis,
        { remove_merchant: { address } },
        { memo: "noctis remove merchant" },
        NEED_ADMIN,
      ),
    () => [noctisKeys.merchants(), EVENTS],
  );
}

/** Admin: pauses or unpauses new credit and deposits using the admin ME ID wallet. */
export function useSetPaused() {
  const { asMe } = useSigners();
  return useTxMutation<TxResult, { paused: boolean }>(
    ({ paused }) =>
      asMe(
        DEPLOYMENT.contracts.noctis,
        { set_paused: { paused } },
        { memo: paused ? "noctis pause" : "noctis unpause" },
        NEED_ADMIN,
      ),
    () => [noctisKeys.stats(), noctisKeys.config(), EVENTS],
  );
}
