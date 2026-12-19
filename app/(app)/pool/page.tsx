import type { Metadata } from "next";
import { Suspense } from "react";
import { PoolConsole } from "@/components/app/pool/PoolConsole";
import { Loading, PageHead } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Lender Pool · Noctis Finance",
  description:
    "Supply tUSDT liquidity to fund instant PayLater merchant payouts and earn merchant and tenor fees backed by single-nullifier sybil resistance.",
};

export default function PoolPage() {
  return (
    <div className="flex flex-col">
      <PageHead eyebrow="tUSDT LIQUIDITY" title="Lender Pool" />

      <Suspense fallback={<Loading label="Loading lender pool state from ME Testnet…" />}>
        <PoolConsole />
      </Suspense>
    </div>
  );
}
