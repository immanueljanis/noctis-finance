"use client";

import { Glyph, PageHead } from "@/components/app/ui";
import { AdvancedNotes } from "@/components/app/shield/AdvancedNotes";
import { PrivateTransfer } from "@/components/app/shield/PrivateTransfer";
import { useAccountStatus } from "@/lib/hooks/useAccountStatus";
import { useNoctisWallet } from "@/lib/wallet";
import { AccountStateCard } from "./AccountStateCard";
import { AddMoneyPanel } from "./AddMoneyPanel";
import { MeWalletPanel } from "./MeWalletPanel";

/** The buyer's home. A new ME ID wallet starts a fresh body, so no step or form state leaks across wallets. */
export function AccountConsole() {
  const { meAddress } = useNoctisWallet();
  return <AccountConsoleBody key={meAddress ?? ""} />;
}

function AccountConsoleBody() {
  const view = useAccountStatus();
  const { error, clearError } = useNoctisWallet();
  const ready = view.status === "ready";

  return (
    <div className="flex flex-col gap-[16px]">
      <PageHead eyebrow="ACCOUNT" title="Your account">
        Your private account pays stores and repays your plans. Stores see the private account, never your ME ID wallet.
      </PageHead>

      {error && (
        <div
          role="alert"
          className="arche-mono -mt-[12px] flex flex-wrap items-center justify-between gap-[10px] border border-dashed border-app-alert/50 bg-app-alert/5 px-[14px] py-[10px] text-[12px] text-app-alert"
        >
          <span className="inline-flex items-center gap-[8px]">
            <Glyph name="alert" size={14} />
            <span>{error}</span>
          </span>
          <button
            type="button"
            onClick={clearError}
            className="app-focus cursor-pointer border border-dashed border-app-alert px-[10px] py-[3px] text-[11px] uppercase tracking-[0.04em] hover:bg-app-alert hover:text-white"
          >
            Dismiss
          </button>
        </div>
      )}

      <AccountStateCard view={view} />

      {view.meAddress && (
        <div className={`grid grid-cols-1 gap-[16px] ${ready ? "lg:grid-cols-2" : ""}`}>
          <MeWalletPanel meAddress={view.meAddress} />
          {ready && view.noctisAddress && <AddMoneyPanel noctisAddress={view.noctisAddress} />}
        </div>
      )}

      <section id="private-transfer" aria-label="Private transfer" className="scroll-mt-[96px]">
        <PrivateTransfer view={view} />
      </section>

      <AdvancedNotes />
    </div>
  );
}
