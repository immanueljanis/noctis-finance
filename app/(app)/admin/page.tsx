import type { Metadata } from "next";
import { AdminConsole } from "@/components/app/admin/AdminConsole";
import { PageHead } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Admin & Relayer · Noctis Finance",
  description:
    "Protocol admin controls, merchant allowlist management, on-chain parameters, and relayer/keeper/indexer telemetry on ME Testnet.",
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return (
    <>
      <PageHead eyebrow="IMMUTABLE · OPS" title="Admin & Relayer" />
      <AdminConsole />
    </>
  );
}
