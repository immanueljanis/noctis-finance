import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutConsole } from "@/components/app/checkout/CheckoutConsole";
import { Loading } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Pay Later & Plans · Noctis Finance",
  description: "Originate Pay Later BNPL checkouts and Tier 1+ cash loans, inspect live installment schedules, and repay plans.",
};

export default function CheckoutPage() {
  return (
    <Suspense fallback={<Loading label="Loading Pay Later & plans console…" />}>
      <CheckoutConsole />
    </Suspense>
  );
}
