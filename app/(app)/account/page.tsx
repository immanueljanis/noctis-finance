import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountConsole } from "@/components/app/account/AccountConsole";
import { Loading } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Anonymous Account · Noctis Finance",
  description: "Derive an unlinked Noctis credit identity from your ME ID, generate a Semaphore v4 Groth16 proof, and manage your credit line.",
};

export default function AccountPage() {
  return (
    <Suspense fallback={<Loading label="Loading anonymous account console…" />}>
      <AccountConsole />
    </Suspense>
  );
}
