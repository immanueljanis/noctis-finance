import testnetJson from "../deployments/testnet.json";
import type { Deployment } from "./types";

export const DEPLOYMENT: Deployment = {
  chainId: testnetJson.chainId,
  rpc: testnetJson.rpc,
  rest: testnetJson.rest,
  gasPrice: testnetJson.gasPrice,
  deployer: testnetJson.deployer,
  codeIds: {
    tusdt: testnetJson.codeIds.tusdt,
    noctis: testnetJson.codeIds.noctis,
  },
  contracts: {
    tusdt: testnetJson.contracts.tusdt,
    noctis: testnetJson.contracts.noctis,
  },
  merchant: testnetJson.merchant,
  relayer: testnetJson.relayer,
  keeper: testnetJson.keeper,
  params: {
    monthSeconds: testnetJson.params.monthSeconds,
    graceSeconds: testnetJson.params.graceSeconds,
    minKycLevel: testnetJson.params.minKycLevel,
    faucetAmount: testnetJson.params.faucetAmount,
    minInstallment: testnetJson.params.minInstallment,
    minMemberSet: testnetJson.params.minMemberSet,
    minNoteSet: testnetJson.params.minNoteSet,
  },
};

export const RELAYER_URL =
  process.env.NEXT_PUBLIC_RELAYER_URL || "http://localhost:8790";

export const ZK_ARTIFACTS = {
  wasm: "/zk/semaphore-20.wasm",
  zkey: "/zk/semaphore-20.zkey",
} as const;

export interface KeplrCurrency {
  coinDenom: string;
  coinMinimalDenom: string;
  coinDecimals: number;
}

export interface KeplrFeeCurrency extends KeplrCurrency {
  gasPriceStep: {
    low: number;
    average: number;
    high: number;
  };
}

export interface KeplrChainInfo {
  chainId: string;
  chainName: string;
  rpc: string;
  rest: string;
  bip44: { coinType: number };
  bech32Config: {
    bech32PrefixAccAddr: string;
    bech32PrefixAccPub: string;
    bech32PrefixValAddr: string;
    bech32PrefixValPub: string;
    bech32PrefixConsAddr: string;
    bech32PrefixConsPub: string;
  };
  currencies: KeplrCurrency[];
  feeCurrencies: KeplrFeeCurrency[];
  stakeCurrency: KeplrCurrency;
}

const MEC_CURRENCY: KeplrCurrency = {
  coinDenom: "MEC",
  coinMinimalDenom: "umec",
  coinDecimals: 8,
};

export const ME_CHAIN_INFO: KeplrChainInfo = {
  chainId: DEPLOYMENT.chainId,
  chainName: "ME Chain Testnet",
  rpc: DEPLOYMENT.rpc,
  rest: DEPLOYMENT.rest,
  bip44: { coinType: 118 },
  bech32Config: {
    bech32PrefixAccAddr: "me",
    bech32PrefixAccPub: "mepub",
    bech32PrefixValAddr: "mevaloper",
    bech32PrefixValPub: "mevaloperpub",
    bech32PrefixConsAddr: "mevalcons",
    bech32PrefixConsPub: "mevalconspub",
  },
  currencies: [MEC_CURRENCY],
  feeCurrencies: [
    {
      ...MEC_CURRENCY,
      gasPriceStep: {
        low: 0.05,
        average: 0.06,
        high: 0.1,
      },
    },
  ],
  stakeCurrency: MEC_CURRENCY,
};

export const EXPLORER_URL = "https://beta-hub.explorer-testnet.me";

export function explorerTxUrl(txHash: string): string {
  return `${EXPLORER_URL}/tx/${encodeURIComponent(txHash)}`;
}

export function explorerAddrUrl(addr: string): string {
  return `${EXPLORER_URL}/account/${encodeURIComponent(addr)}`;
}
