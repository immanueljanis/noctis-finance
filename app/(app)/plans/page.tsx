import type { Metadata } from "next";
import { Suspense } from "react";
import { PlansView } from "@/components/app/plans/PlansView";
import { Loading } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "My Plans · Noctis Finance",
  description: "Your Pay Later plans and cash loans: the next payment, when it is due, and a button to pay it.",
};

export default function PlansPage() {
  return (
    <Suspense fallback={<Loading label="Loading your plans…" />}>
      <PlansView />
    </Suspense>
  );
}
