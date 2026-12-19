import type { Metadata } from "next";
import { StoreGrid } from "@/components/app/store/StoreGrid";
import { PageHead } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Store · Noctis Finance",
  description: "The Noctis demo store: buy with Pay Later from an anonymous Noctis account on ME Testnet.",
};

export default function StorePage() {
  return (
    <div className="flex flex-col">
      <PageHead eyebrow="DEMO MERCHANT · PAY LATER" title="Store" />
      <StoreGrid />
    </div>
  );
}
