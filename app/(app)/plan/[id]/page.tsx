import type { Metadata } from "next";
import { Suspense } from "react";
import { PlanDetail } from "@/components/app/plan/PlanDetail";
import { Loading } from "@/components/app/ui";

type Params = Promise<{ id: string }>;

export const metadata: Metadata = {
  title: "Plan · Noctis Finance",
  description: "One installment plan on ME Testnet: principal, fee, schedule and repayment.",
};

async function Plan({ params }: { params: Params }) {
  const { id } = await params;
  return <PlanDetail id={id} />;
}

export default function PlanPage({ params }: { params: Params }) {
  return (
    <Suspense fallback={<Loading label="Loading plan…" />}>
      <Plan params={params} />
    </Suspense>
  );
}
