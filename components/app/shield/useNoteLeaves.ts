"use client";

import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { queryAllNotes } from "@/lib/chain";
import { useNoteTrees, type NoteTreesMap } from "@/lib/hooks/useNoctis";

export type DenomKey = keyof NoteTreesMap;

export const DENOM_KEYS: readonly DenomKey[] = ["1000000", "10000000", "100000000"];

/**
 * The pool of each note size and its full member list, refetched when a pool grows. With `poll`, it checks the pools
 * every 15 seconds, so a note that waits for another person's deposit turns ready without a reload.
 */
export function useNoteLeaves(poll = false) {
  const trees = useNoteTrees();
  const sizes = trees.data ? DENOM_KEYS.map((k) => trees.data[k].size).join(",") : null;
  const leaves = useQuery({
    queryKey: ["noctis", "noteLeaves", sizes],
    queryFn: async () =>
      Object.fromEntries(
        await Promise.all(DENOM_KEYS.map(async (k) => [k, await queryAllNotes(BigInt(k))] as const)),
      ) as Record<DenomKey, string[]>,
    enabled: sizes !== null,
    staleTime: 15_000,
  });
  const { refetch } = trees;
  useEffect(() => {
    if (!poll) return;
    const id = window.setInterval(() => void refetch(), 15_000);
    return () => window.clearInterval(id);
  }, [poll, refetch]);
  return { trees, leaves };
}
