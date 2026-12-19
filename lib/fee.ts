import { GasPrice, calculateFee, type StdFee } from "@cosmjs/stargate";

/**
 * The fee of a tx that the Noctis account signs. The relayer always pays it through its fee grant:
 * the account holds no MEC, and a self-paid fee would fail or tie the account to whoever funded it.
 */
export function grantedFee(gas: number, gasPrice: string, granter: string): StdFee {
  if (!granter) throw new Error("A Noctis account tx needs the relayer as fee granter.");
  return { ...calculateFee(Math.ceil(gas), GasPrice.fromString(gasPrice)), granter };
}
