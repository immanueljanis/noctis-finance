import type { Metadata } from "next";
import { Suspense } from "react";
import { DashboardView } from "@/components/app/dashboard/DashboardView";
import { Loading } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Overview · Noctis Finance",
  description: "Live ME Testnet credit pool state, Semaphore v4 anonymity sets, open installment plans, and indexed protocol events.",
};

export default function DashboardPage() {
  return (
    <Suspense fallback={<Loading label="Loading live Noctis protocol state…" />}>
      <DashboardView />
    </Suspense>
  );
}
