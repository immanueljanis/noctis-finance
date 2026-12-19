/** Contract message and response shapes. No runtime imports, so the relayer and the web share it as is. */
export interface ContractProof {
  merkle_tree_depth: number;
  merkle_tree_root: string;
  nullifier: string;
  message: string;
  scope: string;
  points: string[];
}

export interface NoteMsg {
  denom: string;
  commitment: string;
}

export interface Account {
  nullifier: string;
  opened_at: number;
  on_time: number;
  defaults: number;
  blocked: boolean;
  default_plans_open: number;
  balance: string;
  open_principal: string;
  open_cash: string;
  autodebit: boolean;
}

export interface AccountResponse {
  address: string;
  account: Account;
  tier: number;
  limit: string;
  free_limit: string;
  cash_limit: string;
  free_cash_limit: string;
}

export interface Installment {
  due: number;
  amount: string;
  principal_part: string;
  fee_part: string;
  paid_at: number | null;
  on_time: boolean | null;
}

export type PlanStatus = "open" | "paid" | "default";

export interface Plan {
  id: number;
  account: string;
  kind: "paylater" | "cash";
  merchant: string | null;
  order_id: string | null;
  principal: string;
  fee: string;
  tenor: number;
  start: number;
  installments: Installment[];
  status: PlanStatus;
}

export interface PoolResponse {
  cash: string;
  outstanding: string;
  value: string;
  total_shares: string;
  share_value: string;
  written_off: string;
  recovered: string;
  fees_to_lenders: string;
  protocol_fees: string;
}

export interface PositionResponse {
  shares: string;
  value: string;
}

export interface TreeResponse {
  root: string;
  size: number;
  depth: number;
}

export interface StatsResponse {
  members: number;
  accounts: number;
  plans: number;
  defaults: number;
}

/** Public values from deployments/testnet.json. */
export interface Deployment {
  chainId: string;
  rpc: string;
  rest: string;
  gasPrice: string;
  deployer: string;
  codeIds: { tusdt: number; noctis: number };
  contracts: { tusdt: string; noctis: string };
  merchant: string;
  /** The relayer signer (HD index 0 of RELAYER_MNEMONIC): the granter of every account fee grant. */
  relayer: string;
  /** The keeper signer (HD index 1 of RELAYER_MNEMONIC). */
  keeper: string;
  params: {
    monthSeconds: number;
    graceSeconds: number;
    minKycLevel: number;
    faucetAmount: string;
    minInstallment: string;
    minMemberSet: number;
    minNoteSet: number;
  };
}

/** The next installment that is not paid, or undefined when the plan is done. */
export const nextUnpaid = (plan: Plan): Installment | undefined => plan.installments.find((i) => i.paid_at === null);
