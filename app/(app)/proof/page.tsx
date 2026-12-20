import type { Metadata } from "next";
import { Suspense } from "react";
import { EventsExplorerPanel } from "@/components/app/admin/EventsExplorerPanel";
import { LiveProtocol } from "@/components/app/dashboard/LiveProtocol";
import { DeploymentRecord } from "@/components/app/records/DeploymentRecord";
import { OpenPlansPanel } from "@/components/app/records/OpenPlansPanel";
import { RunRecords } from "@/components/app/records/RunRecords";
import { Loading, PageHead } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Proof · Noctis Finance",
  description:
    "Every Noctis plan, payment, missed payment and pool number on ME Testnet, each linked to the explorer.",
};

const SECTIONS = [
  { id: "run-records", label: "Run records" },
  { id: "live-protocol", label: "Live protocol" },
  { id: "contracts", label: "Contracts and deploy" },
  { id: "events", label: "Contract events" },
] as const;

const SECTION = "flex scroll-mt-[100px] flex-col gap-[16px]";

export default function ProofPage() {
  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead eyebrow="ME TESTNET · ON CHAIN" title="Proof">
        <p>
          Noctis keeps two things private: who owns which account, and which ME ID paid whom. Everything else is
          public: every plan, payment, missed payment and pool number. Every transaction and address below links to
          the ME testnet explorer.
        </p>
        <nav aria-label="Proof sections" className="mt-[12px] flex flex-wrap gap-x-[18px] gap-y-[6px]">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className="app-link">
              {s.label}
            </a>
          ))}
        </nav>
      </PageHead>

      <section id="run-records" aria-label="Run records" className={SECTION}>
        <RunRecords />
      </section>

      <section id="live-protocol" aria-label="Live protocol" className={SECTION}>
        <Suspense fallback={<Loading label="Loading live protocol numbers…" />}>
          <LiveProtocol />
        </Suspense>
      </section>

      <section id="contracts" aria-label="Contracts and deploy" className={SECTION}>
        <DeploymentRecord />
      </section>

      <section id="events" aria-label="Contract events" className={SECTION}>
        <Suspense fallback={<Loading label="Loading contract events…" />}>
          <OpenPlansPanel />
          <EventsExplorerPanel />
        </Suspense>
      </section>
    </div>
  );
}
