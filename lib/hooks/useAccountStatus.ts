"use client";

import { accountStatus, type AccountStatus } from "../account-status";
import type { AccountResponse } from "../types";
import { useNoctisWallet } from "../wallet";
import { useAccount, useHydrated, useIsRegistered } from "./useNoctis";

/** The person's account step plus the data behind it; every page reads this instead of deciding on its own. */
export interface AccountStatusView {
  status: AccountStatus;
  meAddress: string | null;
  noctisAddress: string | null;
  account: AccountResponse | null;
  /** True when a chain query behind `checking` failed, so the page offers a retry instead of loading forever. */
  failed: boolean;
  retry: () => void;
}

/** Reports `checking` until hydration ends, so the server render and the first client render agree. */
export function useAccountStatus(): AccountStatusView {
  const hydrated = useHydrated();
  const { keplrAvailable, meAddress, noctisAddress } = useNoctisWallet();
  const registered = useIsRegistered(meAddress);
  const account = useAccount(noctisAddress);
  const status = hydrated
    ? accountStatus({
        keplrAvailable,
        meAddress,
        registered: registered.data,
        noctisAddress,
        accountOpen: account.data === undefined ? undefined : account.data !== null,
      })
    : "checking";
  const failed = status === "checking" && (registered.isError || account.isError);
  const retry = () => {
    if (registered.isError) void registered.refetch();
    if (account.isError) void account.refetch();
  };
  return { status, meAddress, noctisAddress, account: account.data ?? null, failed, retry };
}
