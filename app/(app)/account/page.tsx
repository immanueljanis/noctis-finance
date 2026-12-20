import type { Metadata } from "next";
import { Suspense } from "react";
import { AccountConsole } from "@/components/app/account/AccountConsole";
import { Loading } from "@/components/app/ui";

export const metadata: Metadata = {
  title: "Account · Noctis Finance",
  description:
    "Create your private account from your ME ID wallet, see your credit limit and balance, and move tUSDT privately between your two accounts.",
};

export default function AccountPage() {
  return (
    <Suspense fallback={<Loading label="Loading your account…" />}>
      <AccountConsole />
    </Suspense>
  );
}
