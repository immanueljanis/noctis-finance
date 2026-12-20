"use client";

import Link from "next/link";
import { ActionButton, PageHead } from "@/components/app/ui";
import { useAccountStatus } from "@/lib/hooks/useAccountStatus";
import { AccountGate } from "./AccountGate";
import { CashLoanPanel } from "./CashLoanPanel";
import { PlanList } from "./PlanList";

/** My Plans: the private account's plans and the cash loan form, or the one step that unlocks them. */
export function PlansView() {
  const { status, noctisAddress, account, failed, retry } = useAccountStatus();
  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead
        eyebrow="PAY LATER · CASH LOANS"
        title="My Plans"
        aside={
          <Link href="/store" className="inline-flex">
            <ActionButton label="Go to the Store" hoverLabel="Pay later →" tone="secondary" size="small" />
          </Link>
        }
      >
        Everything you pay over time: store purchases and cash loans. Each payment comes from your private account
        balance.
      </PageHead>
      {status === "ready" && account && noctisAddress ? (
        <>
          <PlanList noctisAddress={noctisAddress} account={account} />
          <CashLoanPanel account={account} />
        </>
      ) : (
        <AccountGate status={status === "ready" ? "checking" : status} onRetry={failed ? retry : undefined} />
      )}
    </div>
  );
}
