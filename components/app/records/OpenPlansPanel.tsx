"use client";

import Link from "next/link";
import { Badge, EmptyState, Loading, Panel, PlanStatusBadge, Table } from "@/components/app/ui";
import { useOpenPlans } from "@/lib/hooks/useNoctis";
import { formatTusdt } from "@/lib/noctis";

export function OpenPlansPanel() {
  const plans = useOpenPlans();
  return (
    <Panel
      eyebrow="Chain state"
      title="Unpaid plans"
      aside={<Badge tone="neutral">{plans.data?.length ?? 0} unpaid</Badge>}
    >
      {plans.isLoading ? (
        <Loading label="Loading unpaid plans from ME Testnet…" className="min-h-[100px]" />
      ) : plans.isError ? (
        <EmptyState tone="alert" title="Plan query failed" className="min-h-[100px]">
          {plans.error.message}
        </EmptyState>
      ) : !plans.data?.length ? (
        <EmptyState title="No unpaid plans" className="min-h-[100px]">
          A checkout from the store opens one.
        </EmptyState>
      ) : (
        <Table>
          <thead>
            <tr>
              <th>Plan</th>
              <th>Kind</th>
              <th className="text-right">Principal</th>
              <th className="text-right">Paid</th>
              <th className="text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {plans.data.map((p) => (
              <tr key={p.id}>
                <td>
                  <Link href={`/plan/${p.id}`} className="app-link font-medium text-black">
                    #{p.id} →
                  </Link>
                </td>
                <td>{p.kind === "paylater" ? "BNPL" : "CASH"}</td>
                <td className="text-right text-black">{formatTusdt(p.principal)} tUSDT</td>
                <td className="text-right">
                  {p.installments.filter((i) => i.paid_at !== null).length}/{p.tenor}
                </td>
                <td className="text-right">
                  <PlanStatusBadge status={p.status} />
                </td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Panel>
  );
}
