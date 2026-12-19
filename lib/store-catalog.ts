/** The demo merchant's display name; its address is `DEPLOYMENT.merchant`. */
export const STORE_NAME = "Noctis Demo Store";

export interface StoreItem {
  slug: string;
  name: string;
  description: string;
  /** Price in tUSDT base units (6 decimals). */
  price: bigint;
}

/** Demo catalog. Every price fits the 25 tUSDT tier-0 limit and the 1 tUSDT minimum installment. */
export const STORE_ITEMS: readonly StoreItem[] = [
  {
    slug: "wireless-earbuds",
    name: "Wireless Earbuds",
    description: "Noise-cancelling buds with a pocket charging case and 30 hours of play.",
    price: 20_000_000n,
  },
  {
    slug: "mechanical-keyboard",
    name: "Mechanical Keyboard",
    description: "Compact 75% board with hot-swap switches and a braided USB-C cable.",
    price: 24_000_000n,
  },
  {
    slug: "power-bank",
    name: "Power Bank 10K",
    description: "10,000 mAh slim battery with 20 W fast charge for a phone and earbuds.",
    price: 12_000_000n,
  },
  {
    slug: "usb-c-hub",
    name: "USB-C Hub",
    description: "Six ports in one: HDMI, two USB-A, SD, microSD and 100 W pass-through.",
    price: 8_000_000n,
  },
  {
    slug: "phone-case",
    name: "Phone Case",
    description: "Matte shock-proof case with raised edges for the camera and screen.",
    price: 4_000_000n,
  },
  {
    slug: "sticker-pack",
    name: "Sticker Pack",
    description: "Ten weatherproof vinyl stickers for a laptop or a water bottle.",
    price: 2_000_000n,
  },
];

export const findItem = (slug: string): StoreItem | undefined => STORE_ITEMS.find((i) => i.slug === slug);
