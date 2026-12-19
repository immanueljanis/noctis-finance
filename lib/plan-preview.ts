/** The tenors the contract accepts, in months. */
export const TENORS = [1, 3, 6, 12] as const;

export interface PlanPreview {
  fee: bigint;
  total: bigint;
  installments: bigint[];
  merchantGets: bigint;
  merchantFee: bigint;
}

/**
 * The schedule the contract will create at checkout, as in `money.rs`:
 * fee = price × bps × tenor / 10000 (rounded down); principal and fee each split
 * rounded down per installment, and the last installment takes both remainders.
 */
export function previewPlan(price: bigint, tenor: number, feeBpsPerMonth: number, merchantFeeBps: number): PlanPreview {
  const n = BigInt(tenor);
  const fee = (price * BigInt(feeBpsPerMonth) * n) / 10_000n;
  const pEach = price / n;
  const fEach = fee / n;
  const last = price - pEach * (n - 1n) + fee - fEach * (n - 1n);
  const installments = Array.from({ length: tenor }, (_, k) => (k === tenor - 1 ? last : pEach + fEach));
  const merchantFee = (price * BigInt(merchantFeeBps)) / 10_000n;
  return { fee, total: price + fee, installments, merchantGets: price - merchantFee, merchantFee };
}

/** Tenors the contract allows for this price: `price ≥ tenor × min_installment`. */
export function allowedTenors(price: bigint, minInstallment: bigint): number[] {
  return TENORS.filter((t) => price >= BigInt(t) * minInstallment);
}
