import type { FlowNode, GlyphName } from "@/components/app/ui/Visuals";
import { DEPLOYMENT } from "@/lib/deployment";
import { explorerAddressUrl } from "@/lib/explorer";

export const LINKS = {
  dashboard: "/dashboard",
  account: "/account",
  checkout: "/checkout",
  pool: "/pool",
  shield: "/shield",
  admin: "/admin",
  github: "https://github.com/immanueljanis/noctis-finance",
  noctisExplorer: explorerAddressUrl(DEPLOYMENT.contracts.noctis),
  tusdtExplorer: explorerAddressUrl(DEPLOYMENT.contracts.tusdt),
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
  eyebrow: "ME TESTNET · PRIVATE BNPL",
  title: "Pay later, stay unnamed.",
  body: "Verify once with your ME ID, then shop on credit. Your store never learns who you are.",
  imageAlt: "A halftone classical sculpture framing Noctis Finance's zero-knowledge credit protocol.",
  flow: [
    { label: "Verify once", sub: "ME ID, KYC L2+", icon: "shield" },
    { label: "ZK proof", sub: "In browser", icon: "cpu", tone: "ink" },
    { label: "Pay later", sub: "No gas to pay", icon: "bolt", tone: "accent" },
  ] satisfies FlowNode[],
};

export const CLIENTS = {
  eyebrow: "BUILT ON & LAUNCHPAD",
  title: "One ME ID opens one private credit line.",
  logos: [
    { name: "ME Network", icon: "layers" },
    { name: "ME ID", icon: "shield" },
    { name: "CosmWasm", icon: "cpu" },
    { name: "Semaphore", icon: "key" },
    { name: "ZK proofs", icon: "lock" },
    { name: "tUSDT", icon: "pool" },
  ] satisfies readonly { name: string; icon: GlyphName }[],
  launch: [
    { href: LINKS.account, icon: "user", title: "Account", metric: "Open your credit line", tag: "01", accent: true },
    { href: LINKS.checkout, icon: "card", title: "Pay Later", metric: "1, 3, 6 or 12 months", tag: "02" },
    { href: LINKS.pool, icon: "pool", title: "Lender Pool", metric: "Earn 80% of fees", tag: "03" },
    { href: LINKS.shield, icon: "note", title: "Private Notes", metric: "1 / 10 / 100 tUSDT", tag: "04" },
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
  title: "Prove who you are. Hide where you shop.",
  label: "IDENTITY VS SPENDING",
  rows: [
    {
      label: "Public KYC",
      badge: "EXPOSED",
      detail: "Named receipts",
      icon: "alert",
      pass: false,
    },
    {
      label: "Noctis",
      badge: "PRIVATE",
      detail: "Unnamed receipts",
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
  tag: "UNLINKED ON-CHAIN",
} as const;

export const OPERATIONAL = {
  eyebrow: "ENFORCED BY THE CONTRACT",
  title: "Anonymous to stores. Bound to lenders.",
  bullets: [
    "— One ME ID, one account",
    "— No gas to pay",
    "— Defaulters stay blocked",
  ],
  stats: [
    { value: "~440K GAS", label: "Proof check", icon: "cpu" },
    { value: "0% · 1 & 3 MO", label: "Pay-later fee", icon: "clock" },
    { value: "97% UPFRONT", label: "To merchant", icon: "store" },
    { value: "25 → 100 tUSDT", label: "3-tier limit", icon: "coins" },
  ] satisfies readonly { value: string; label: string; icon: GlyphName }[],
} as const;

export const ARCHITECTURE = {
  eyebrow: "THREE MOVING PARTS",
  title: "The Noctis protocol",
  cards: [
    {
      title: "Buyers",
      tagline: "Credit without your name on it.",
      chips: [
        { label: "1 / 3 / 6 / 12 MO", icon: "clock" },
        { label: "0% ON 1 & 3 MO", icon: "check" },
      ],
      src: "/ref-assets/5AfgoreYcZ3FeuirOmYM6tK4A.png",
      alt: "Halftone laurel wreath forming an open circular frame, representing private buyer credit.",
      revealDelay: 0.4,
    },
    {
      title: "Merchants",
      tagline: "Paid at checkout. Lenders carry the risk.",
      chips: [
        { label: "97% AT CHECKOUT", icon: "bolt" },
        { label: "3% FEE", icon: "store" },
      ],
      src: "/ref-assets/FMBnew3JYdSNa05DhSP49gG51Yg.png",
      alt: "Halftone sculptural head framed by a monumental portal, representing instant merchant settlement.",
      revealDelay: 0,
    },
    {
      title: "Lenders",
      tagline: "Earn the fees buyers and stores pay.",
      chips: [
        { label: "80% OF FEES", icon: "pool" },
        { label: "ONE ME ID, ONE ACCOUNT", icon: "shield" },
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
      note: "Your ME ID is checked on-chain",
      badges: [
        { label: "KYC LEVEL 2+", icon: "shield" as GlyphName },
        { label: "JOIN THE MEMBER SET", icon: "layers" as GlyphName },
      ],
    },
    {
      title: "Phase II",
      subtitle: "Prove & Open",
      kind: "flow" as const,
      note: "Groth16 proof · ~440k gas",
      flow: [
        { label: "Private proof", sub: "Made in your browser", icon: "cpu" },
        { label: "Account opens", sub: "Gas is covered", icon: "bolt", tone: "accent" },
      ] satisfies FlowNode[],
    },
    {
      title: "Phase III",
      subtitle: "Grow Limit",
      kind: "ladder" as const,
      note: "3 on-time payments = next tier",
    },
  ],
};

export const TEAM = {
  eyebrow: "ON ME TESTNET",
  title: "Three roles. One contract.",
  members: [
    {
      name: "Borrower",
      pill: "PRIVATE",
      icon: "user",
      src: "/ref-assets/yQf4bsdDIbC7M7WR70YSu65y0os.png",
      alt: "Halftone classical portrait representing the anonymous borrower account.",
    },
    {
      name: "Lender",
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
      question: "Why require ME ID KYC level 2?",
      answer:
        "One verified ME ID opens exactly one account, kept apart from your ME ID wallet.",
      pills: ["KYC L2+"],
    },
    {
      question: "Why can't defaulters open a second account?",
      answer:
        "Each ME ID opens only one account. A missed payment blocks it until every unpaid installment is paid, and the tier resets to 0.",
      pills: ["1 ME ID = 1 ACCOUNT"],
    },
    {
      question: "How does a private account pay gas?",
      answer: "The relayer submits your proof and gives the new account a fee grant, so it never needs to hold MEC.",
      pills: ["FEE GRANT"],
    },
    {
      question: "What are the plans, limits, and fees?",
      answer:
        "Pay over 1, 3, 6 or 12 months: 0% for 1 and 3, 2.6% per month for 6 and 12. From tier 1, cash borrow costs 2.6% per month, up to half your limit. Limits grow 25 → 50 → 100 tUSDT.",
      pills: ["0% · 1 & 3 MO", "2.6%/MO"],
    },
    {
      question: "How private is it today?",
      answer:
        "Your proof hides you among every registered ME ID. Testnet starts with few members, so early accounts hide in a small crowd. The crowd grows as people join.",
      pills: ["GROWS WITH USERS"],
    },
    {
      question: "How do shielded notes unlink wallets?",
      answer:
        "Deposit fixed 1, 10 or 100 tUSDT notes, then move them to your account with a proof. Equal amounts hide which deposit paid which account.",
      pills: ["1/10/100 tUSDT"],
    },
    {
      question: "How does testnet demo timing work?",
      answer: "On testnet one month lasts 2 minutes, plus a 2-minute grace period.",
      pills: ["1 MO = 2 MIN"],
    },
  ],
} as const;

export const CTA = {
  eyebrow: "LIVE ON ME TESTNET · MECHAIN_400-1",
  title: "Pay later. Keep your name to yourself.",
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
