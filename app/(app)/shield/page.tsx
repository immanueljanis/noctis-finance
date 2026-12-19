import type { Metadata } from "next";
import { Suspense } from "react";
import { ShieldConsole } from "@/components/app/shield/ShieldConsole";
import { Loading, PageHead } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Private Transfer · Noctis Finance",
  description:
    "Fixed-denomination 1, 10, and 100 tUSDT shielded notes powered by Semaphore Groth16 proofs for unlinkable transfers between ME ID wallets and anonymous Noctis accounts.",
};

export default function ShieldPage() {
  return (
    <div className="flex flex-col">
      <PageHead eyebrow="SHIELDED NOTES · 1 / 10 / 100" title="Private Transfer" />

      <Suspense fallback={<Loading label="Loading shielded note pools from ME Testnet…" />}>
        <ShieldConsole />
      </Suspense>
    </div>
  );
}
