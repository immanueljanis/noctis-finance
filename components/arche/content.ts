import type { FlowNode, GlyphName } from "@/components/app/ui/Visuals";
import { DEPLOYMENT, explorerAddrUrl } from "@/lib/deployment";

export const LINKS = {
  dashboard: "/dashboard",
  account: "/account",
  checkout: "/checkout",
  pool: "/pool",
  shield: "/shield",
  admin: "/admin",
  github: "https://github.com/immanueljanis/noctis-finance",
  noctisExplorer: explorerAddrUrl(DEPLOYMENT.contracts.noctis),
  tusdtExplorer: explorerAddrUrl(DEPLOYMENT.contracts.tusdt),
} as const;

export const NAV_LINKS = [
  { label: "Architecture", href: "#architecture" },
  { label: "Process", href: "#process" },
  { label: "Dashboard", href: LINKS.dashboard },
  { label: "Account", href: LINKS.account },
  { label: "Pool", href: LINKS.pool },
  { label: "Shield", href: LINKS.shield },
] as const;

export const PRIMARY = {
  label: "Open App",
  hoverLabel: "Prove ZK",
  href: LINKS.account,
} as const;

export const PRIMARY_SHORT = {
  label: "Open App",
  hoverLabel: "Prove ZK",
  href: LINKS.account,
} as const;

export const SECONDARY = {
  label: "Live Pool",
  hoverLabel: "Inspect",
  href: LINKS.dashboard,
} as const;

export const SECONDARY_SHORT = {
  label: "Live Pool",
  hoverLabel: "Inspect",
  href: LINKS.dashboard,
} as const;

export const CTA_PRIMARY = {
  label: "Open Account",
  hoverLabel: "Prove ZK",
  href: LINKS.account,
} as const;

export const CTA_PRIMARY_SHORT = {
  label: "Open Account",
  hoverLabel: "Prove ZK",
  href: LINKS.account,
} as const;

export const CTA_SECONDARY = {
  label: "Try Pay Later",
  hoverLabel: "1–12 MO",
  href: LINKS.checkout,
} as const;

export const CTA_SECONDARY_SHORT = {
  label: "Pay Later",
  hoverLabel: "1–12 MO",
  href: LINKS.checkout,
} as const;

export const HERO = {
  eyebrow: "ME TESTNET · ZK BNPL",
  title: "Pay later, stay unnamed.",
  body: "One ME ID. One unlinked credit line. Zero trace.",
  imageAlt: "A halftone classical sculpture framing Noctis Finance's zero-knowledge credit protocol.",
  flow: [
    { label: "ME ID", sub: "KYC L2+", icon: "shield" },
    { label: "Groth16 ZK", sub: "In-browser", icon: "cpu", tone: "ink" },
    { label: "Gasless BNPL", sub: "tUSDT pool", icon: "bolt", tone: "accent" },
  ] satisfies FlowNode[],
};

export const CLIENTS = {
  eyebrow: "STACK & LAUNCHPAD",
  title: "One ME ID to an unlinked credit line.",
  logos: [
    { name: "ME Network", icon: "layers" },
    { name: "ME ID · L2", icon: "shield" },
    { name: "CosmWasm", icon: "cpu" },
    { name: "Semaphore v4", icon: "key" },
    { name: "Groth16 BN254", icon: "lock" },
    { name: "tUSDT Pool", icon: "pool" },
  ] satisfies readonly { name: string; icon: GlyphName }[],
  launch: [
    { href: LINKS.account, icon: "user", title: "Account", metric: "ZK Credit Line", tag: "01", accent: true },
    { href: LINKS.checkout, icon: "card", title: "Pay Later", metric: "1–12 MO BNPL", tag: "02" },
    { href: LINKS.pool, icon: "pool", title: "Lender Pool", metric: "tUSDT Shares", tag: "03" },
    { href: LINKS.shield, icon: "note", title: "Private Notes", metric: "1 / 10 / 100", tag: "04" },
    { href: LINKS.dashboard, icon: "dashboard", title: "Overview", metric: "Live Stats", tag: "05" },
  ] satisfies readonly {
    href: string;
    icon: GlyphName;
    title: string;
    metric: string;
    tag: string;
    accent?: boolean;
  }[],
} as const;

export const MANIFESTO = {
  eyebrow: "THE PRIVACY PARADOX",
  title: "Identity proves you. Privacy hides where.",
  label: "IDENTITY VS SPENDING",
  rows: [
    {
      label: "Public KYC",
      badge: "EXPOSED",
      detail: "Exposes every receipt",
      icon: "alert",
      pass: false,
    },
    {
      label: "Noctis ZK",
      badge: "PRIVATE",
      detail: "1 nullifier, 0 links",
      icon: "shield",
      pass: true,
    },
  ] satisfies readonly {
    label: string;
    badge: string;
    detail: string;
    icon: GlyphName;
    pass: boolean;
  }[],
  signature: "— NOCTIS.",
  tag: "UNLINKABLE",
} as const;

export const OPERATIONAL = {
  eyebrow: "PROTOCOL GUARANTEES",
  title: "Anonymous to stores. Bound to lenders.",
  bullets: [
    "— 1 human = 1 nullifier",
    "— Gasless via fee grant",
    "— Defaulters stay blocked",
  ],
  stats: [
    { value: "440K GAS", label: "Groth16 verify", icon: "cpu" },
    { value: "0% · 1–3 MO", label: "Short-tenor fee", icon: "clock" },
    { value: "3% MERCH FEE", label: "Instant settle", icon: "store" },
    { value: "25 → 100 tUSDT", label: "3-tier limit", icon: "coins" },
  ] satisfies readonly { value: string; label: string; icon: GlyphName }[],
} as const;

export const ARCHITECTURE = {
  eyebrow: "THREE MOVING PARTS",
  title: "The Noctis protocol",
  cards: [
    {
      title: "Buyers",
      tagline: "Unlinked pseudonym credit.",
      chips: [
        { label: "1/3/6/12 MO", icon: "clock" },
        { label: "0% ≤3M", icon: "check" },
      ],
      src: "/ref-assets/5AfgoreYcZ3FeuirOmYM6tK4A.png",
      alt: "Halftone laurel wreath forming an open circular frame, representing private buyer credit.",
      revealDelay: 0.4,
    },
    {
      title: "Merchants",
      tagline: "Instant settle, zero risk.",
      chips: [
        { label: "100% UPFRONT", icon: "bolt" },
        { label: "3% FEE", icon: "store" },
      ],
      src: "/ref-assets/FMBnew3JYdSNa05DhSP49gG51Yg.png",
      alt: "Halftone sculptural head framed by a monumental portal, representing instant merchant settlement.",
      revealDelay: 0,
    },
    {
      title: "Lenders",
      tagline: "Fee-backed yield vault.",
      chips: [
        { label: "tUSDT SHARES", icon: "pool" },
        { label: "1:1 SYBIL", icon: "shield" },
      ],
      src: "/ref-assets/JADFdcxbz48BnZzsgn2XAqvvYoE.png",
      alt: "Halftone classical wing extending into open space, representing lender pool yield.",
      revealDelay: 0.4,
    },
  ] satisfies readonly {
    title: string;
    tagline: string;
    chips: readonly { label: string; icon: GlyphName }[];
    src: string;
    alt: string;
    revealDelay: number;
  }[],
} as const;

export const PROCESS = {
  eyebrow: "ME ID TO CREDIT",
  title: "Three Phases",
  phases: [
    {
      title: "Phase I",
      subtitle: "Register ME ID",
      kind: "badges" as const,
      note: "Stargate DID check",
      badges: [
        { label: "KYC L2+", icon: "shield" as GlyphName },
        { label: "LeanIMT d=20", icon: "layers" as GlyphName },
      ],
    },
    {
      title: "Phase II",
      subtitle: "Prove & Open",
      kind: "flow" as const,
      note: "Groth16 · ~440k gas",
      flow: [
        { label: "Browser Proof", sub: "Client ZK", icon: "cpu" },
        { label: "Relayer Grant", sub: "Gasless", icon: "bolt", tone: "accent" },
      ] satisfies FlowNode[],
    },
    {
      title: "Phase III",
      subtitle: "Grow Limit",
      kind: "ladder" as const,
      note: "3 on-time = next tier",
    },
  ],
};

export const TEAM = {
  eyebrow: "ON ME TESTNET",
  title: "Three roles. Zero middleman.",
  members: [
    {
      name: "Borrower",
      pill: "PRIVATE",
      icon: "user",
      src: "/ref-assets/yQf4bsdDIbC7M7WR70YSu65y0os.png",
      alt: "Halftone classical portrait representing the anonymous Groth16 borrower account.",
    },
    {
      name: "Lender Pool",
      pill: "YIELD",
      icon: "pool",
      src: "/ref-assets/pOKsB3QuZXFjT51gGkpeY6f6II.png",
      alt: "Halftone classical portrait representing the tUSDT lender pool vault.",
    },
    {
      name: "Relayer",
      pill: "GASLESS",
      icon: "bolt",
      src: "/ref-assets/cmjlrrueqiipWw7B3nGrsSe6I64.png",
      alt: "Halftone classical portrait representing the gasless relayer and autodebit keeper.",
    },
  ] satisfies readonly {
    name: string;
    pill: string;
    icon: GlyphName;
    src: string;
    alt: string;
  }[],
} as const;

export const FAQ = {
  eyebrow: "FAQ",
  title: "Fair Questions",
  items: [
    {
      question: "Why require ME ID KYC Level 2?",
      answer: "One check enforces one account per human without linking your spending wallet.",
      pills: ["KYC L2+"],
    },
    {
      question: "Why can't defaulters open a second wallet?",
      answer: "Each ME ID yields one Semaphore nullifier; defaults lock until repaid completely.",
      pills: ["1 NULLIFIER"],
    },
    {
      question: "How does an anonymous account pay gas?",
      answer: "The relayer verifies your proof and attaches a gasless Cosmos fee grant.",
      pills: ["~440K GAS", "FEE GRANT"],
    },
    {
      question: "What are the tenors, limits, and fees?",
      answer: "1–12 months, 0% fee up to 3 months; limits grow 25–100 tUSDT.",
      pills: ["0% ≤3M", "3% FEE"],
    },
    {
      question: "How do shielded notes unlink wallets?",
      answer: "Fixed 1, 10, and 100 tUSDT notes break links via Merkle proofs.",
      pills: ["1/10/100 tUSDT"],
    },
    {
      question: "How does testnet demo timing work?",
      answer: "One month equals two minutes plus two-minute grace on live testnet contracts.",
      pills: ["2 MIN = 1 MO"],
    },
  ],
} as const;

export const CTA = {
  eyebrow: "LIVE ON ME TESTNET · MECHAIN_400-1",
  title: "Pay later without leaving a trace.",
  body: "Prove once. Spend unnamed.",
} as const;

export const FOOTER = {
  rights: "© 2026 Noctis Finance. Live on ME Testnet (mechain_400-1).",
  columns: [
    [
      { label: "Dashboard", href: LINKS.dashboard },
      { label: "Account", href: LINKS.account },
      { label: "Checkout", href: LINKS.checkout },
      { label: "Pool", href: LINKS.pool },
    ],
    [
      { label: "Shield", href: LINKS.shield },
      { label: "Admin", href: LINKS.admin },
      { label: "Noctis (197)", href: LINKS.noctisExplorer },
      { label: "tUSDT (196)", href: LINKS.tusdtExplorer },
    ],
    [
      { label: "GitHub", href: LINKS.github },
      { label: "Architecture", href: "#architecture" },
      { label: "Process", href: "#process" },
      { label: "FAQ", href: "#faq" },
    ],
  ],
} as const;

export const ASSETS = {
  navStrip: "/ref-assets/n4STjhWHOOxqhRFoDbwTho74OCM.png",
  heroDesktop: "/ref-assets/0w0qwEFKa288EqQq2SBotntUpbE.png",
  heroTablet: "/ref-assets/2kfLIBd1mfhRBldMqHLvDwR0tY.png",
  heroPhone: "/ref-assets/gxCnqw18lajATdEzbHQtI9Ud4c.png",
  clients: "/ref-assets/9ASpNibqqpwmGO6LIMll9Ti7fk.png",
  manifestoLeft: "/ref-assets/P1GhJhxUrWiZsU9jGn1L1ovees0.png",
  manifestoRight: "/ref-assets/zDuqYBwiwIZtairk3UsgSYAUydU.png",
  operational: "/ref-assets/FcaoF9uIayDlJXIXgnjb7h8GY.png",
  processFrame: "/ref-assets/jlmiucTNtCRDOX8ajUfLn3hFc3Y.png",
  teamDesktop: "/ref-assets/WxV8luyVh7VJvt9uqisq1SPpWU.png",
  teamPhone: "/ref-assets/DrNqF5Gz6NaTi0KD3YNY6GqSLg.png",
  cta: "/ref-assets/Gin5w9Fy7PmtsSiAcRhgvL7X3T4.png",
} as const;
