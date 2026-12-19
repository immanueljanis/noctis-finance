"use client";

import { SigningCosmWasmClient } from "@cosmjs/cosmwasm-stargate";
import { DirectSecp256k1Wallet, type OfflineSigner } from "@cosmjs/proto-signing";
import { GasPrice } from "@cosmjs/stargate";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createNoctisSigner, parseContractError } from "./chain";
import { DEPLOYMENT, ME_CHAIN_INFO, type KeplrChainInfo } from "./deployment";
import { IDENTITY_TEXT, deriveKeys, stableSignature } from "./noctis";
import { getRelayerHealth } from "./relayer";

const KEPLR_SESSION_KEY = "noctis_keplr_connected_v1";

export interface KeplrKey {
  name: string;
  algo: string;
  pubKey: Uint8Array;
  address: Uint8Array;
  bech32Address: string;
  isNanoLedger: boolean;
}

export interface KeplrStdSignature {
  pub_key: { type: string; value: string };
  signature: string;
}

export interface Keplr {
  experimentalSuggestChain(chainInfo: KeplrChainInfo): Promise<void>;
  enable(chainIds: string | string[]): Promise<void>;
  getKey(chainId: string): Promise<KeplrKey>;
  getOfflineSignerAuto(chainId: string): Promise<OfflineSigner>;
  signArbitrary(
    chainId: string,
    signer: string,
    data: string | Uint8Array,
  ): Promise<KeplrStdSignature>;
}

declare global {
  interface Window {
    keplr?: Keplr;
  }
}

export interface DerivedIdentityResult {
  noctisAddress: string;
  identityCommitment: string;
  semaphoreKey: Uint8Array;
  accountKey: Uint8Array;
}

export interface NoctisWalletContextValue {
  meAddress: string | null;
  connecting: boolean;
  keplrAvailable: boolean;
  connectKeplr: () => Promise<string | null>;
  disconnect: () => void;
  noctisAddress: string | null;
  identityCommitment: string | null;
  semaphoreKey: Uint8Array | null;
  accountKey: Uint8Array | null;
  deriving: boolean;
  deriveIdentity: () => Promise<DerivedIdentityResult | null>;
  getMeClient: () => Promise<SigningCosmWasmClient>;
  getNoctisClient: () => Promise<SigningCosmWasmClient>;
  relayerAddress: string | null;
  error: string | null;
  clearError: () => void;
}

const NoctisWalletContext = createContext<NoctisWalletContextValue | null>(null);

function makeQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        refetchOnWindowFocus: false,
      },
    },
  });
}

export function NoctisWalletProvider({ children }: { children: ReactNode }) {
  const [meAddress, setMeAddress] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [keplrAvailable, setKeplrAvailable] = useState(false);

  const [noctisAddress, setNoctisAddress] = useState<string | null>(null);
  const [identityCommitment, setIdentityCommitment] = useState<string | null>(null);
  const [semaphoreKey, setSemaphoreKey] = useState<Uint8Array | null>(null);
  const [accountKey, setAccountKey] = useState<Uint8Array | null>(null);
  const [deriving, setDeriving] = useState(false);

  const [relayerAddress, setRelayerAddress] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const meClientCache = useRef<{ address: string; client: SigningCosmWasmClient } | null>(null);
  const noctisClientCache = useRef<{ address: string; client: SigningCosmWasmClient } | null>(null);

  const clearError = useCallback(() => setError(null), []);

  const clearDerivedIdentity = useCallback(() => {
    setNoctisAddress(null);
    setIdentityCommitment(null);
    setSemaphoreKey(null);
    setAccountKey(null);
    if (noctisClientCache.current) {
      noctisClientCache.current.client.disconnect();
      noctisClientCache.current = null;
    }
  }, []);

  const connectKeplr = useCallback(async (): Promise<string | null> => {
    setError(null);
    if (typeof window === "undefined" || !window.keplr) {
      setKeplrAvailable(false);
      setError(
        "Keplr wallet extension was not detected. Install Keplr to connect your ME ID wallet.",
      );
      return null;
    }

    setKeplrAvailable(true);
    setConnecting(true);
    try {
      await window.keplr.experimentalSuggestChain(ME_CHAIN_INFO);
      await window.keplr.enable(DEPLOYMENT.chainId);
      const key = await window.keplr.getKey(DEPLOYMENT.chainId);
      const addr = key.bech32Address;

      setMeAddress((prev) => {
        if (prev && prev !== addr) {
          clearDerivedIdentity();
          if (meClientCache.current) {
            meClientCache.current.client.disconnect();
            meClientCache.current = null;
          }
        }
        return addr;
      });
      window.localStorage.setItem(KEPLR_SESSION_KEY, "1");
      return addr;
    } catch (err) {
      setError(parseContractError(err));
      return null;
    } finally {
      setConnecting(false);
    }
  }, [clearDerivedIdentity]);

  const disconnect = useCallback(() => {
    setMeAddress(null);
    clearDerivedIdentity();
    if (meClientCache.current) {
      meClientCache.current.client.disconnect();
      meClientCache.current = null;
    }
    setError(null);
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(KEPLR_SESSION_KEY);
    }
  }, [clearDerivedIdentity]);

  const deriveIdentity = useCallback(async (): Promise<DerivedIdentityResult | null> => {
    setError(null);
    if (typeof window === "undefined" || !window.keplr) {
      setKeplrAvailable(false);
      setError(
        "Keplr wallet extension was not detected. Install Keplr to derive your Noctis identity.",
      );
      return null;
    }

    let signerAddr = meAddress;
    if (!signerAddr) {
      signerAddr = await connectKeplr();
      if (!signerAddr) return null;
    }

    setDeriving(true);
    try {
      const keplr = window.keplr;
      const signature = await stableSignature(async () => {
        const sig = await keplr.signArbitrary(DEPLOYMENT.chainId, signerAddr, IDENTITY_TEXT);
        return sig.signature;
      });
      const keys = deriveKeys(signature);
      const wallet = await DirectSecp256k1Wallet.fromKey(keys.accountKey, "me");
      const [{ address: derivedAddr }] = await wallet.getAccounts();
      const { identityFromKey } = await import("./zk");
      const commitment = identityFromKey(keys.semaphoreKey).commitment.toString();

      if (noctisClientCache.current && noctisClientCache.current.address !== derivedAddr) {
        noctisClientCache.current.client.disconnect();
        noctisClientCache.current = null;
      }

      setNoctisAddress(derivedAddr);
      setIdentityCommitment(commitment);
      setSemaphoreKey(keys.semaphoreKey);
      setAccountKey(keys.accountKey);

      return {
        noctisAddress: derivedAddr,
        identityCommitment: commitment,
        semaphoreKey: keys.semaphoreKey,
        accountKey: keys.accountKey,
      };
    } catch (err) {
      setError(parseContractError(err));
      return null;
    } finally {
      setDeriving(false);
    }
  }, [meAddress, connectKeplr]);

  const getMeClient = useCallback(async (): Promise<SigningCosmWasmClient> => {
    if (typeof window === "undefined" || !window.keplr) {
      throw new Error("Keplr wallet extension is not installed.");
    }
    if (!meAddress) {
      throw new Error("Connect your ME ID wallet in Keplr first.");
    }
    if (meClientCache.current && meClientCache.current.address === meAddress) {
      return meClientCache.current.client;
    }
    const offlineSigner = await window.keplr.getOfflineSignerAuto(DEPLOYMENT.chainId);
    const client = await SigningCosmWasmClient.connectWithSigner(
      DEPLOYMENT.rpc,
      offlineSigner,
      { gasPrice: GasPrice.fromString(DEPLOYMENT.gasPrice) },
    );
    meClientCache.current = { address: meAddress, client };
    return client;
  }, [meAddress]);

  const getNoctisClient = useCallback(async (): Promise<SigningCosmWasmClient> => {
    if (!accountKey || !noctisAddress) {
      throw new Error("Derive your anonymous Noctis identity first.");
    }
    if (noctisClientCache.current && noctisClientCache.current.address === noctisAddress) {
      return noctisClientCache.current.client;
    }
    const { client } = await createNoctisSigner(accountKey);
    noctisClientCache.current = { address: noctisAddress, client };
    return client;
  }, [accountKey, noctisAddress]);

  // Detect Keplr availability and auto-restore previously connected session
  useEffect(() => {
    if (typeof window === "undefined") return;

    let cancelled = false;
    const detectAndRestore = async () => {
      const hasKeplr = Boolean(window.keplr);
      if (!cancelled) setKeplrAvailable(hasKeplr);
      if (!hasKeplr) return;

      if (window.localStorage.getItem(KEPLR_SESSION_KEY) === "1") {
        try {
          await window.keplr!.enable(DEPLOYMENT.chainId);
          const key = await window.keplr!.getKey(DEPLOYMENT.chainId);
          if (!cancelled) setMeAddress(key.bech32Address);
        } catch {
          // User may have locked Keplr; leave disconnected without raising an error
        }
      }
    };

    void detectAndRestore();

    // Keplr injects asynchronously on some browsers
    const onLoad = () => {
      if (!cancelled && window.keplr) {
        setKeplrAvailable(true);
      }
    };
    const onKeystoreChange = async () => {
      if (!window.keplr || window.localStorage.getItem(KEPLR_SESSION_KEY) !== "1") return;
      try {
        const key = await window.keplr.getKey(DEPLOYMENT.chainId);
        if (!cancelled) {
          setMeAddress(key.bech32Address);
          clearDerivedIdentity();
          if (meClientCache.current) {
            meClientCache.current.client.disconnect();
            meClientCache.current = null;
          }
        }
      } catch {
        // Ignore if locked
      }
    };

    window.addEventListener("load", onLoad);
    window.addEventListener("keplr_keystorechange", onKeystoreChange);
    return () => {
      cancelled = true;
      window.removeEventListener("load", onLoad);
      window.removeEventListener("keplr_keystorechange", onKeystoreChange);
    };
  }, [clearDerivedIdentity]);

  // Poll relayer health once on mount and every 60s to track fee granter address
  useEffect(() => {
    let cancelled = false;
    const fetchRelayer = async () => {
      const health = await getRelayerHealth();
      if (!cancelled) {
        setRelayerAddress(health?.relayer ?? null);
      }
    };
    void fetchRelayer();
    const timer = setInterval(fetchRelayer, 60_000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, []);

  const value = useMemo<NoctisWalletContextValue>(
    () => ({
      meAddress,
      connecting,
      keplrAvailable,
      connectKeplr,
      disconnect,
      noctisAddress,
      identityCommitment,
      semaphoreKey,
      accountKey,
      deriving,
      deriveIdentity,
      getMeClient,
      getNoctisClient,
      relayerAddress,
      error,
      clearError,
    }),
    [
      meAddress,
      connecting,
      keplrAvailable,
      connectKeplr,
      disconnect,
      noctisAddress,
      identityCommitment,
      semaphoreKey,
      accountKey,
      deriving,
      deriveIdentity,
      getMeClient,
      getNoctisClient,
      relayerAddress,
      error,
      clearError,
    ],
  );

  return (
    <NoctisWalletContext.Provider value={value}>
      {children}
    </NoctisWalletContext.Provider>
  );
}

export function NoctisProviders({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <NoctisWalletProvider>{children}</NoctisWalletProvider>
    </QueryClientProvider>
  );
}

export function useNoctisWallet(): NoctisWalletContextValue {
  const ctx = useContext(NoctisWalletContext);
  if (!ctx) {
    throw new Error("useNoctisWallet must be used inside <NoctisProviders> or <NoctisWalletProvider>.");
  }
  return ctx;
}
