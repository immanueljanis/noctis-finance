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
  return { status, meAddress, noctisAddress, account: account.data ?? null };
}
