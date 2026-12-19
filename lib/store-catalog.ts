/** The demo merchant's display name; its address is `DEPLOYMENT.merchant`. */
export const STORE_NAME = "Noctis Demo Store";

export interface StoreItem {
  slug: string;
  name: string;
  description: string;
  /** Price in tUSDT base units (6 decimals). */
  price: bigint;
}

/**
 * Demo catalog: the confirmed tier-0 list of digital and IT goods. Every price fits the 25 tUSDT tier-0 limit and the
 * 1 tUSDT minimum installment. Digital goods need no delivery address, so the merchant learns nothing about the buyer.
 */
export const STORE_ITEMS: readonly StoreItem[] = [
  {
    slug: "cloud-vps-1-month",
    name: "Cloud VPS, 1 month",
    description: "2 vCPU, 4 GB RAM and 80 GB SSD in the Jakarta region, for one month.",
    price: 5_000_000n,
  },
  {
    slug: "rpc-api-credits",
    name: "RPC API credits",
    description: "10 million requests to a hosted ME Network RPC and REST endpoint.",
    price: 10_000_000n,
  },
  {
    slug: "domain-name",
    name: "Domain name, 1 year",
    description: "One .id or .com domain for one year, with DNS and free WHOIS privacy.",
    price: 12_000_000n,
  },
  {
    slug: "cloud-vps-3-months",
    name: "Cloud VPS, 3 months",
    description: "The same Jakarta server for three months: pay it in three monthly parts at 0%.",
    price: 15_000_000n,
  },
  {
    slug: "security-key",
    name: "Security key (FIDO2)",
    description: "A USB-C and NFC hardware key that protects your wallet, email and GitHub logins.",
    price: 20_000_000n,
  },
];

export const findItem = (slug: string): StoreItem | undefined => STORE_ITEMS.find((i) => i.slug === slug);
