"use client";

import { useId, useState, type FormEvent } from "react";
import { ActionButton, Panel, TxLink, TxStep, type TxStepState } from "@/components/app/ui";
import { DEPLOYMENT } from "@/lib/deployment";
import { useFaucet, useTopUpAccount, useTusdtBalance } from "@/lib/hooks/useNoctis";
import { formatTusdt, parseTusdt } from "@/lib/noctis";

/**
 * Ways to fill the balance. From the ME ID wallet the only unlinkable path is a private transfer. On testnet the
 * private account can also take faucet tUSDT to its own address and move it into the balance (a top up).
 */
export function AddMoneyPanel({ noctisAddress }: { noctisAddress: string }) {
  const amountId = useId();
  const held = useTusdtBalance(noctisAddress);
  const faucet = useFaucet();
  const topUp = useTopUpAccount();
  const [amountText, setAmountText] = useState("");
  const [state, setState] = useState<TxStepState>({ status: "idle" });

  const heldAmount = BigInt(held.data ?? "0");
  const parsed = parseTusdt(amountText);
  const problem =
    amountText.trim() === ""
      ? null
      : parsed === null || parsed <= 0n
        ? "Enter an amount, like 25."
        : parsed > heldAmount
          ? `Your private account holds ${formatTusdt(heldAmount)} tUSDT outside its balance.`
          : null;

  async function moveToBalance(event: FormEvent) {
    event.preventDefault();
    if (parsed === null || parsed <= 0n || problem || topUp.isPending) return;
    setState({ status: "mining" });
    try {
      const res = await topUp.mutateAsync({ amount: parsed });
      setState({ status: "done", hash: res.txHash });
      setAmountText("");
    } catch (err) {
      setState({ status: "failed", message: err instanceof Error ? err.message : "The move did not go through." });
    }
  }

  return (
    <Panel eyebrow="Balance" title="Add money" description="Your balance pays your installments.">
      <div className="flex flex-1 flex-col gap-[16px]">
        <div className="flex flex-col gap-[10px]">
          <p className="arche-mono text-[12px] leading-[18px] text-black">
            From your ME ID wallet, use a private transfer. Then no single transaction links your two accounts.
          </p>
          <a href="#private-transfer" className="inline-flex self-start">
            <ActionButton tabIndex={-1} label="Private transfer" hoverLabel="Go to the form" tone="primary" size="small" />
          </a>
        </div>

        <form
          onSubmit={(e) => void moveToBalance(e)}
          className="flex flex-col gap-[10px] border-t border-dashed border-arche-line pt-[14px]"
        >
          <p className="arche-mono text-[12px] leading-[18px] text-app-muted">
            On testnet, your private account can also get free test tUSDT. Noctis pays the gas. Then move it into the
            balance.
          </p>
          <div className="flex flex-wrap items-center gap-[10px]">
            <ActionButton
              label={faucet.isPending ? "Sending…" : `Get ${formatTusdt(DEPLOYMENT.params.faucetAmount, 0)} test tUSDT`}
              hoverLabel="No Keplr prompt"
              tone="secondary"
              size="small"
              disabled={faucet.isPending}
              onClick={() => faucet.mutate({ target: "noctis" })}
            />
            {faucet.data && <TxLink hash={faucet.data.txHash} label="Faucet transaction" />}
          </div>
          {faucet.isError && (
            <p role="alert" className="arche-mono text-[12px] text-app-alert">
              {faucet.error.message}
            </p>
          )}

          <div className="flex flex-wrap items-center justify-between gap-[8px]">
            <label htmlFor={amountId} className="arche-mono text-[11px] uppercase tracking-[0.05em] text-app-muted">
              Move to balance
            </label>
            <button
              type="button"
              disabled={heldAmount === 0n}
              onClick={() => setAmountText(formatTusdt(heldAmount, 6).replace(/\.?0+$/, ""))}
              className="app-focus arche-mono cursor-pointer text-[11px] text-arche-accent underline decoration-dashed underline-offset-4 disabled:cursor-not-allowed disabled:text-app-muted disabled:no-underline"
            >
              {held.isLoading ? "Reading…" : `Use all ${formatTusdt(heldAmount)} tUSDT`}
            </button>
          </div>
          <div className="flex items-center gap-[8px]">
            <input
              id={amountId}
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="25"
              value={amountText}
              disabled={topUp.isPending}
              aria-invalid={Boolean(problem)}
              onChange={(e) => setAmountText(e.target.value)}
              className="wl-field h-[46px] min-w-0 flex-1 bg-white px-[12px] text-[14px]"
            />
            <ActionButton
              type="submit"
              label={topUp.isPending ? "Moving…" : "Move to balance"}
              hoverLabel="No Keplr prompt"
              tone="accent"
              size="small"
              disabled={topUp.isPending || parsed === null || parsed <= 0n || Boolean(problem)}
            />
          </div>
          {problem && <p className="arche-mono text-[12px] text-app-alert">{problem}</p>}
          {state.status !== "idle" && (
            <ol>
              <TxStep index={1} label="Move to balance" state={state} />
            </ol>
          )}
        </form>
      </div>
    </Panel>
  );
}
