"use client";

import { ActionButton, AddressName, Glyph, MetricTile, Panel, TxLink } from "@/components/app/ui";
import { DEPLOYMENT } from "@/lib/deployment";
import { useFaucet, useMecBalance, useTusdtBalance } from "@/lib/hooks/useNoctis";
import { formatMec, formatTusdt } from "@/lib/noctis";
import { useNoctisWallet } from "@/lib/wallet";

/** The public ME ID wallet: its address, MEC for gas, tUSDT, the testnet faucet and Disconnect. */
export function MeWalletPanel({ meAddress }: { meAddress: string }) {
  const { disconnect } = useNoctisWallet();
  const tusdt = useTusdtBalance(meAddress);
  const mec = useMecBalance(meAddress);
  const faucet = useFaucet();
  const noMec = mec.data !== undefined && BigInt(mec.data) === 0n;
  const faucetAmount = formatTusdt(DEPLOYMENT.params.faucetAmount, 0);

  return (
    <Panel
      eyebrow="ME ID wallet"
      title="Your ME ID wallet"
      description="Public and verified as a real person. Use it to get test tUSDT and to send tUSDT to your private account."
      aside={
        <button
          type="button"
          onClick={disconnect}
          className="app-focus arche-mono inline-flex cursor-pointer items-center gap-[5px] border border-dashed border-arche-line bg-white px-[10px] py-[5px] text-[11px] uppercase tracking-[0.04em] text-app-muted hover:border-app-alert hover:text-app-alert"
        >
          <Glyph name="unlink" size={12} />
          Disconnect
        </button>
      }
    >
      <div className="flex flex-1 flex-col gap-[14px]">
        <AddressName address={meAddress} head={10} tail={6} className="text-[12px] text-black" />
        <div className="grid grid-cols-2 gap-[10px]">
          <MetricTile
            icon="bolt"
            label="MEC for gas"
            value={mec.isLoading ? "…" : formatMec(mec.data ?? "0", 4)}
            unit="MEC"
            tone={noMec ? "alert" : "default"}
          />
          <MetricTile
            icon="coins"
            label="tUSDT"
            value={tusdt.isLoading ? "…" : formatTusdt(tusdt.data ?? "0")}
            unit="tUSDT"
            tone="accent"
          />
        </div>
        {noMec && (
          <p className="arche-mono inline-flex items-start gap-[8px] text-[12px] leading-[18px] text-app-alert">
            <Glyph name="alert" size={14} className="mt-[2px]" />
            This wallet has no MEC, so it cannot pay gas. Get MEC on ME testnet first.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-[10px]">
          <ActionButton
            label={faucet.isPending ? "Sending…" : `Get ${faucetAmount} test tUSDT`}
            hoverLabel={faucet.isPending ? "Check Keplr" : "Testnet faucet"}
            tone="secondary"
            size="small"
            disabled={faucet.isPending || noMec}
            onClick={() => faucet.mutate({ target: "me" })}
          />
          {faucet.data && <TxLink hash={faucet.data.txHash} label="Faucet transaction" />}
        </div>
        {faucet.isError && (
          <p role="alert" className="arche-mono text-[12px] text-app-alert">
            {faucet.error.message}
          </p>
        )}
      </div>
    </Panel>
  );
}
