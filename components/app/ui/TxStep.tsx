import { Badge } from "./Badge";
import { TxLink } from "./TxLink";

export type TxStepState =
  | { readonly status: "idle" }
  | { readonly status: "proving" }
  | { readonly status: "signing" }
  | { readonly status: "relaying" }
  | { readonly status: "mining"; readonly hash?: string }
  | { readonly status: "done"; readonly hash?: string }
  | { readonly status: "failed"; readonly message: string; readonly hash?: string };

export type TxState = TxStepState;

const BADGE = {
  idle: null,
  proving: <Badge tone="live">Generating proof</Badge>,
  signing: <Badge tone="live">Confirm in Keplr</Badge>,
  relaying: <Badge tone="live">Relaying</Badge>,
  mining: <Badge tone="live">Confirming</Badge>,
  done: <Badge tone="accent">Confirmed</Badge>,
  failed: <Badge tone="alert">Failed</Badge>,
} as const;

export type TxStepProps = {
  index: number;
  label: string;
  state: TxStepState;
  detail?: string;
  skipped?: string;
};

export function TxStep({ index, label, state, detail, skipped }: TxStepProps) {
  return (
    <li className="flex flex-col gap-[4px] border-t border-dashed border-arche-line py-[10px]">
      <div className="flex items-center justify-between gap-[10px]">
        <span className="arche-mono text-[13px] leading-[20px] text-black">
          <span className="mr-[8px] text-arche-accent">{String(index).padStart(2, "0")}</span>
          {label}
        </span>
        {skipped && state.status === "idle" ? <Badge>Not needed</Badge> : BADGE[state.status]}
      </div>
      {detail && state.status !== "failed" && <p className="arche-mono text-[12px] leading-[18px] text-app-muted">{detail}</p>}
      {"hash" in state && state.hash && <TxLink hash={state.hash} />}
      {state.status === "failed" && <p className="arche-mono text-[12px] leading-[18px] text-app-alert">{state.message}</p>}
      {skipped && state.status === "idle" && <p className="arche-mono text-[12px] leading-[18px] text-app-faint">{skipped}</p>}
    </li>
  );
}
