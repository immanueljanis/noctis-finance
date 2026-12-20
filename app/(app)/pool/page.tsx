import type { Metadata } from "next";
import { Suspense } from "react";
import { PoolConsole } from "@/components/app/pool/PoolConsole";
import { Loading, PageHead } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Lend · Noctis Finance",
  description:
    "Deposit tUSDT in the Noctis lender pool. Buyers' fees grow the value of your deposit; withdraw any time while the pool has free cash.",
};

export default function PoolPage() {
  return (
    <div className="flex flex-col">
      <PageHead eyebrow="LENDER POOL · ME TESTNET" title="Lend">
        Deposit tUSDT. Buyers&apos; fees grow the value of your deposit, and missed payments can reduce it. Withdraw
        any time while the pool has free cash.
      </PageHead>

      <Suspense fallback={<Loading label="Loading the lender pool from ME Testnet…" />}>
        <PoolConsole />
      </Suspense>
    </div>
  );
}
