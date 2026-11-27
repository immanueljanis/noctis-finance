import Story from "./story";

const CRESCENT = "M20 9.2A7.5 7.5 0 1 0 20 22.8A9 9 0 0 1 20 9.2Z";

function Logo() {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true">
      <circle cx="16" cy="16" r="14" fill="currentColor" />
      <path d={CRESCENT} fill="var(--lume)" transform="translate(-1.5 0)" />
    </svg>
  );
}

/** Splits copy into word spans so the scroll controller can reveal them one by one. */
function Words({ text }: { text: string }) {
  return text.split(" ").map((w, i) => (
    <span className="w" key={i}>
      {w}{" "}
    </span>
  ));
}

/** Deterministic star field (Park-Miller PRNG), built once at module load and rendered on the server. */
const STARS = (() => {
  let seed = 7;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  return Array.from({ length: 170 }, () => ({
    x: rand() * 1600,
    y: rand() * 900 * 0.78,
    r: rand() < 0.08 ? 1.5 : 0.5 + rand() * 0.6,
    o: 0.25 + rand() * 0.7,
    tw: rand() < 0.12,
  }));
})();

function Stars() {
  const stars = STARS;
  return (
    <svg className="stars" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {stars.map((s, i) => (
        <circle key={i} cx={s.x.toFixed(1)} cy={s.y.toFixed(1)} r={s.r.toFixed(2)} opacity={s.o.toFixed(2)} className={s.tw ? "tw" : undefined} />
      ))}
    </svg>
  );
}

const HOTSPOTS = [
  { label: "KYC gate", value: "Level 2+ via ME ID" },
  { label: "ZK proof", value: "≈1.2 s in a browser" },
  { label: "Verify cost", value: "280,710 gas" },
  { label: "Nullifier", value: "1 per human" },
];

const FEATURES = [
  "One ME ID, one credit account",
  "Anonymous borrowing via Groth16",
  "Lender pool pays merchants in MEC",
  "Three installments per purchase",
  "Gasless pseudonyms with feegrant",
];

const CARDS = [
  {
    tag: "[Buyers]",
    title: ["Pay in three,", "stay unnamed"],
    body: "Prove once that you are a verified human, then check out and repay from a pseudonym that never touches your ME ID.",
    art: "bag",
  },
  {
    tag: "[Merchants]",
    title: ["Paid in full", "at checkout"],
    body: "The lender pool sends MEC to the merchant up front and carries the repayment risk.",
    art: "receipt",
  },
  {
    tag: "[Lenders]",
    title: ["Yield with one", "account per human"],
    body: "A defaulter is flagged by nullifier and cannot return with a new wallet, so the same loss does not repeat.",
    art: "vault",
  },
] as const;

const STATS = [
  { to: 280710, dec: 0, label: "Gas to verify one proof" },
  { to: 1.4, dec: 1, label: "Seconds to prove, desktop" },
  { to: 3, dec: 0, label: "Installments per purchase" },
  { to: 1, dec: 0, label: "Credit account per human" },
];

function CardArt({ kind }: { kind: (typeof CARDS)[number]["art"] }) {
  return (
    <svg className="art" viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="86" className="halo" />
      <circle cx="100" cy="100" r="64" className="halo faint" />
      {kind === "bag" && (
        <g className="stroke">
          <path d="M62 78h76l-6 72H68z" />
          <path d="M82 78v-8a18 18 0 0 1 36 0v8" />
          <path d={CRESCENT} transform="translate(84 98) scale(1)" className="fill" />
          <path d="M74 168h14M93 168h14M112 168h14" className="dash" />
        </g>
      )}
      {kind === "receipt" && (
        <g className="stroke">
          <path d="M70 52h60v96l-7.5-6-7.5 6-7.5-6-7.5 6-7.5-6-7.5 6-7.5-6-7.5 6z" />
          <path d="M82 76h36M82 92h24M82 108h30" />
          <path d="M88 126l8 8 16-16" className="accent" />
        </g>
      )}
      {kind === "vault" && (
        <g className="stroke">
          <circle cx="100" cy="96" r="40" />
          <circle cx="100" cy="96" r="12" className="accent" />
          <path d="M100 56v16M100 120v16M60 96h16M124 96h16M72 68l11 11M117 113l11 11M128 68l-11 11M83 113l-11 11" />
          <path d="M66 150h68M72 158h56" />
        </g>
      )}
    </svg>
  );
}

export default function Home() {
  return (
    <>
      <header className="nav" id="nav">
        <a className="logo" href="#top" aria-label="Noctis Finance, back to top">
          <Logo />
          Noctis
        </a>
        <nav className="menu" aria-label="Sections">
          <a href="#sol">Buyers</a>
          <a href="#sol">Merchants</a>
          <a href="#sol">Lenders</a>
        </nav>
        <a className="talk" href="#stats">
          See the numbers <i aria-hidden="true">›</i>
        </a>
      </header>

      <main id="top">
        <section id="story" aria-label="How Noctis works">
          <div className="stage">
            <div className="sky" aria-hidden="true">
              <Stars />
              <div className="moon" />
            </div>

            <div className="layer L0">
              <div className="hero-copy">
                <span className="chip">Private BNPL · ME Network</span>
                <h1>
                  <span className="line">
                    <span>Pay Later, Privately</span>
                  </span>
                </h1>
              </div>
            </div>

            <canvas id="cv" aria-hidden="true" />

            <div className="fog" aria-hidden="true">
              <div className="f0" />
              <div className="f1" />
            </div>

            <div className="layer L1">
              <div className="hud" aria-hidden="true">
                <span className="x" />
                <span className="chip">Credit account</span>
                <pre>{"PSEUDONYM 0x7f3a…c21e\nME ID     hidden\nLIMIT     240 MEC"}</pre>
              </div>
              <p className="caption">
                One verified human, one account.
                <br />
                Anonymous by zero-knowledge proof.
                <br />
                Settled in MEC on ME Network.
              </p>
              <p className="hint">
                <span className="ring" aria-hidden="true" />
                Scroll to explore
              </p>
            </div>

            <div className="layer L2">
              <div className="vision">
                <span className="chip vfade">Our vision</span>
                <h2>
                  <Words text="Credit for Every" />
                  <br />
                  <Words text="Verified Human," />
                  <br />
                  <Words text="Tied to No Name" />
                </h2>
                <p className="vfade">
                  Buy now, pay later on ME Network.
                  <br />
                  Your repayment record builds your limit under a pseudonym.
                </p>
              </div>
            </div>

            <div className="layer L3">
              <p className="acct">
                <Words text="On-chain credit breaks when a defaulter can start over with a new wallet. Noctis gives each verified human exactly one credit account through ME ID, then hides which human owns it with a zero-knowledge proof." />
              </p>
              {HOTSPOTS.map((h) => (
                <button className="hs" type="button" key={h.label}>
                  <span className="dot" aria-hidden="true" />
                  <span className="lbl">
                    {h.label}
                    <em>{h.value}</em>
                  </span>
                </button>
              ))}
            </div>

            <div className="layer L4">
              <div className="cred">
                <span className="tag">
                  ✕ Account <span className="hex">0x7f3a</span>
                </span>
                <h3>A credit limit that grows with every on-time payment</h3>
              </div>
              <div className="card">
                <h4>
                  Available credit
                  <br />
                  limit
                </h4>
                <p className="note">
                  Pseudonym <span className="hex">0x7f3a</span> · 6 months
                </p>
                <p className="big">
                  <span id="limit">240</span>
                  <small>MEC</small>
                </p>
                <span className="chip plus">+40 MEC</span>
                <svg className="spark" viewBox="0 0 220 70" aria-hidden="true">
                  <polyline id="spark" points="0,60 30,56 60,57 90,44 120,46 150,30 180,24 214,10" />
                  <circle cx="90" cy="44" r="2.4" className="pt" />
                  <circle cx="150" cy="30" r="2.4" className="pt" />
                  <circle cx="214" cy="10" r="3.4" className="end" />
                </svg>
                <p className="note">Jul to Dec 2026</p>
              </div>
              <ul className="feats">
                {FEATURES.map((f, i) => (
                  <li key={f} tabIndex={0}>
                    <span>{String(i + 1).padStart(2, "0")}</span>
                    {f}
                    <i aria-hidden="true">→</i>
                  </li>
                ))}
              </ul>
            </div>

            <div className="prog" aria-hidden="true">
              <i />
            </div>
          </div>
        </section>

        <section id="sol">
          <div className="sol-head">
            <div>
              <span className="chip">Who it&apos;s for</span>
              <h2>One protocol for every side of the checkout</h2>
            </div>
            <p>
              Buyers borrow without revealing who they are. Merchants get paid in full at checkout. Lenders earn from
              installments, knowing each borrower is one verified human.
            </p>
          </div>

          <div className="cards">
            {CARDS.map((c) => (
              <article className="sc" key={c.tag} tabIndex={0}>
                <div className="bg">
                  <CardArt kind={c.art} />
                </div>
                <div className="ov" />
                <div className="top">
                  <span className="mono">{c.tag}</span>
                  <i aria-hidden="true">→</i>
                </div>
                <div className="bot">
                  <h3>
                    {c.title[0]}
                    <br />
                    {c.title[1]}
                  </h3>
                  <p>{c.body}</p>
                </div>
              </article>
            ))}
          </div>

          <div className="stats" id="stats">
            {STATS.map((s) => (
              <div key={s.label}>
                <b data-to={s.to} data-dec={s.dec}>
                  {s.to.toLocaleString("en-US", { minimumFractionDigits: s.dec })}
                </b>
                <span>{s.label}</span>
              </div>
            ))}
          </div>
          <p className="measured">
            Gas measured on a local wasmd v0.43 node (the CosmWasm version ME Hub runs). Proof time measured in desktop
            Chrome. November 2026.
          </p>

          <footer className="foot">
            <span className="logo small">
              <Logo />
              Noctis Finance
            </span>
            <span className="mono">Private BNPL on ME Network · Built for Meta Earth HARBOR 2026</span>
          </footer>
        </section>
      </main>

      <Story />
    </>
  );
}
