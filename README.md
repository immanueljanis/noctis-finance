<a href="https://noctisfinance.vercel.app"><img src=".github/readme/landing.png" alt="Noctis Finance landing page: pay later, stay unnamed"></a>

# Noctis Finance

**Private buy now, pay later on ME Network.** One verified human gets one credit account. A zero-knowledge proof opens it at a fresh address, so stores and lenders never learn who the buyer is. A default still follows the person.

**[Live app](https://noctisfinance.vercel.app)** · **[Proof page](https://noctisfinance.vercel.app/proof)** · [Backend health](https://backend-production-0f076d94.up.railway.app/health)

Meta Earth HARBOR hackathon, Track 1. Runs on ME testnet (`mechain_400-1`) with tUSDT, a test stablecoin.

## Why

| 35.5M | Rp32.13T | 951 |
| :-- | :-- | :-- |
| bank pay-later accounts in Indonesia, October 2026 | bank pay-later debt, up 24.92% in a year | illegal lenders stopped, January to March 2026 |

Every pay-later debt is a credit record. On a public chain, anyone could read it forever. Noctis keeps credit accountable, but not public. Sources: [OJK RDKB November 2026](https://ojk.go.id/id/berita-dan-kegiatan/siaran-pers/Pages/RDKB-November-2026.aspx), [OJK Satgas PASTI](https://ojk.go.id/id/berita-dan-kegiatan/info-terkini/Pages/Satgas-PASTI-Hentikan-953-Entitas-Pinjol-Ilegal-dan-Penawaran-Investasi-Ilegal-Mei-2026.aspx).

## How it works

<img src=".github/readme/flow.png" alt="How Noctis works: the ME ID wallet registers, the browser sends a zero-knowledge proof through the relayer, the contract opens a private account, the account buys now and the pool pays the merchant">

| Step | What happens |
| --- | --- |
| **1&nbsp;·&nbsp;Register** | The ME ID wallet registers once. The contract reads the DID with the Stargate query `/metaearth.did.Query/Did`: active, KYC level 2. |
| **2&nbsp;·&nbsp;Prove** | The browser makes a Groth16 proof of "a verified human" for a fresh address. The relayer submits it, and the account gets a fee grant for gas. |
| **3&nbsp;·&nbsp;Buy&nbsp;now** | Pay in 1, 3, 6 or 12 months: 0% for 1 and 3, 2.6% a month for 6 and 12. The pool pays the store 97% at once. |
| **4&nbsp;·&nbsp;Grow** | Every 3 on-time payments raise the limit: 25 → 50 → 100 tUSDT. Tier 1 opens cash loans, and the keeper can pay each installment automatically. |
| **5&nbsp;·&nbsp;Enforce** | One nullifier per human, so one account per person. A default blocks the person until it is repaid. |
| **6&nbsp;·&nbsp;Lend** | Anyone deposits tUSDT for pool shares. Lenders keep 80% of every fee. |

Also shipped: **Private Transfer**. Fixed notes of 1, 10 and 100 tUSDT move funds between an ME ID wallet and the account, with no transaction that links the two.

## Screens

| Store | Lend | Proof |
| :-: | :-: | :-: |
| <img src=".github/readme/store.png" alt="Store with pay-later items"> | <img src=".github/readme/pool.png" alt="Lender pool with live share value"> | <img src=".github/readme/proof.png" alt="Proof page with run records"> |

## Try it

- **No wallet, 2 minutes.** Open [/proof](https://noctisfinance.vercel.app/proof), [/store](https://noctisfinance.vercel.app/store) and [/pool](https://noctisfinance.vercel.app/pool).
- **Full flow, about 10 minutes.** Install Keplr. At [mec.me/en-US/faucet](https://www.mec.me/en-US/faucet), get a **Testnet ME ID** (Advanced Verification) and test MEC; this can take up to 2 hours. Then in the app: **Account** → Create private account → **Store** → pay later → **My Plans** → pay, then borrow cash → **Lend**. Demo time: 1 month = 2 minutes.

## On ME testnet

| Contract | Code id | Address |
| --- | --- | --- |
| Noctis | 197 | [`me1zsfmlg3qjgl6ksagsxdkklmgzu4ferjz7ukpenax0y6w8sj4cujqlmzzfh`](https://www.explorer-testnet.me/en-US/accountDetails/me1zsfmlg3qjgl6ksagsxdkklmgzu4ferjz7ukpenax0y6w8sj4cujqlmzzfh?isContractAddress=true) |
| tUSDT | 196 | [`me16a68pskywpvqx34ngsg4peum40d0xq3x0zm0y2ujmgjwfd7wsq6q49rt53`](https://www.explorer-testnet.me/en-US/accountDetails/me16a68pskywpvqx34ngsg4peum40d0xq3x0zm0y2ujmgjwfd7wsq6q49rt53?isContractAddress=true) |

- **Reproducible build.** `pnpm build:wasm && pnpm verify:contracts` checks that each wasm hash equals the code hash on chain. The contracts have no migrate admin. The admin can only manage the store allowlist and pause new credit; repayment always works.
- **Full test run.** `pnpm e2e` ran every flow on the live contracts: 28 transactions and 10 expected rejections, such as `AlreadyRegistered`, `WrongMessage` (a reused proof), `LimitExceeded`, `AccountBlocked` and `NullifierUsed`. All 42 records are in [`deployments/testnet-run.json`](deployments/testnet-run.json) and on [/proof](https://noctisfinance.vercel.app/proof).

## Run locally

Needs Node 24, pnpm 11 and Rust 1.81 with the `wasm32-unknown-unknown` target. ME runs wasmvm 1.4, which rejects wasm from Rust 1.82 or later.

```bash
pnpm install
pnpm check        # 197 tests + type check
pnpm dev          # web app on localhost:3000; set NEXT_PUBLIC_RELAYER_URL to the backend
pnpm build:wasm   # reproducible contract wasm
```

Backend: `RELAYER_MNEMONIC="..." DATABASE_URL="postgres://..." ALLOWED_ORIGINS="http://localhost:3000" pnpm --filter noctis-relayer start`

| Part | Path | Built with |
| --- | --- | --- |
| Contracts | `contracts/` | Rust 1.81, CosmWasm: registry, credit, pool, notes, Groth16 verifier, and tUSDT |
| Proofs | `lib/` | Semaphore 4 (Groth16, BN254), made in the browser |
| Backend | `relayer/` | Hono and PostgreSQL on Railway: relayer, keeper, event index |
| Web | `app/`, `components/` | Next.js 16, CosmJS and Keplr, on Vercel |
| Deploy and tests | `scripts/`, `deployments/` | Deploy, end-to-end run, addresses and run records |

## Known limits

- Testnet ME IDs are self-issued, so sybil resistance is real only on mainnet.
- The contracts cannot migrate. A fix means a new deploy and new addresses.
- The testnet anonymity set is small: the minimum member set is 1, and a note is spendable only when its tree holds at least 2 notes.
