import type { Metadata } from "next";
import { Suspense } from "react";
import { EventsExplorerPanel } from "@/components/app/admin/EventsExplorerPanel";
import { DeploymentRecord } from "@/components/app/records/DeploymentRecord";
import { OpenPlansPanel } from "@/components/app/records/OpenPlansPanel";
import { Loading, PageHead } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Run Records · Noctis Finance",
  description: "Noctis testnet deployment: code ids, contract addresses, deploy transactions and live contract events.",
};

export default function RecordsPage() {
  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead eyebrow="RUN RECORDS · ME TESTNET" title="Run Records">
        Every public value of this deploy, each linked to the ME Testnet explorer.
      </PageHead>
      <DeploymentRecord />
      <Suspense fallback={<Loading label="Loading contract events…" />}>
        <OpenPlansPanel />
        <EventsExplorerPanel />
      </Suspense>
    </div>
  );
}
