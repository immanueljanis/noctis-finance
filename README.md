# Noctis Finance

Private buy now, pay later on ME Network. One verified human (ME ID, KYC level 2) gets exactly one credit account. A zero-knowledge proof opens that account from a fresh address, so nobody can link the account to the ME ID. A defaulter stays blocked, because the proof's nullifier works only once.

Entry for the Meta Earth HARBOR hackathon, Track 1 (on-chain finance). Everything runs on ME testnet (`mechain_400-1`) with tUSDT, a test stablecoin.

Web app: https://noctisfinance.vercel.app

Backend: https://backend-production-0f076d94.up.railway.app/health

## Why Indonesia first

Noctis starts with one country and one buyer, then grows across Southeast Asia.

**The buyer.** Raka, 24, is a freelance web developer in Bandung. Raka buys a FIDO2 security key in 6 installments and pays for next month's cloud server later. Raka has an ME ID, but does not want the debt on a public record that anyone can link to that ME ID.

**Why Indonesia.**

- Paylater is already mainstream. In October 2026, Indonesian banks had Rp32.13 trillion of BNPL credit in 35.5 million accounts, up 24.92% in one year, and finance companies had another Rp13.64 trillion ([OJK, RDKB November 2026](https://ojk.go.id/id/berita-dan-kegiatan/siaran-pers/Pages/RDKB-November-2026.aspx)).
- A paylater debt is already a credit record: OJK counts bank BNPL "as reported in SLIK", the national credit bureau. People know that this record follows them. On ME Network, a loan kept by DID goes further: anyone can read it, not only a bank.
- Lending apps misuse personal data. OJK's illegal-lending task force stopped 951 illegal lending entities from January to March 2026 and names "misuse of personal data" and "distressing debt collection" as the harm ([Satgas PASTI](https://ojk.go.id/id/berita-dan-kegiatan/info-terkini/Pages/Satgas-PASTI-Hentikan-953-Entitas-Pinjol-Ilegal-dan-Penawaran-Investasi-Ilegal-Mei-2026.aspx)). With Noctis, the merchant and the lenders never hold the buyer's identity, so they have no identity data to leak or misuse.
- ME Network has about 503,000 users in Indonesia and about 1.49 million in Southeast Asia (15.7% of all users), measured from region stake on mainnet on 2026-12-17.

**What fits the local market.** The tenors and fees follow Indonesian paylater practice: 0% for 1 and 3 months, 2.6% per month for 6 and 12 months. The demo store sells digital and IT goods (a cloud server in the Jakarta region, RPC API credits, an `.id` domain, a FIDO2 security key), so the merchant needs no delivery address.

**Next.** Indonesia first, with merchants that sell digital goods to developers and freelancers. Then the Philippines (about 755,000 ME users) and Vietnam. Every ME ID carries a region, so a later version can match buyers with local merchants.

## How it works

1. **Register.** The ME ID wallet sends one tx. The contract reads the DID with the Stargate query `/metaearth.did.Query/Did`, checks that it is active with KYC level 2, and adds a Semaphore identity commitment to an on-chain Merkle tree (LeanIMT, Poseidon, depth 20).
2. **Open the anonymous account.** The browser derives a fresh account key and a Semaphore identity from one wallet signature, then proves "I am a member of the tree" for that fresh address. The relayer submits the proof. The contract verifies the Groth16 proof (BN254, pure wasm), binds the nullifier to the address, and the same tx gives the address a fee grant for gas. The ME ID wallet never signs for the account.
3. **Pay later.** At an allowlisted merchant the account buys with tenors of 1, 3, 6 or 12 months (0% fee for 1 and 3, 2.6% per month for 6 and 12). The lender pool pays the merchant in full, minus a 3% merchant fee. The limit grows from 25 to 50 to 100 tUSDT after every 3 on-time payments.
4. **Default.** After the due date plus the grace period, anyone can mark the account. All its open plans default and the pool writes off the open principal. The person cannot open a second account, because the nullifier is used. Full repayment unblocks the account at tier 0.
5. **Lend.** Anyone deposits tUSDT for pool shares. Fees raise the share value; write-offs lower it.
6. **Private Transfer.** Fixed notes of 1, 10 and 100 tUSDT move funds between ME ID wallets and Noctis accounts with a proof, so no tx links the two. Every note enters and leaves through a wallet with an active ME ID.

Demo timing: 1 month = 2 minutes, grace period = 2 minutes.

## Repository

| Path | What |
| --- | --- |
| `contracts/noctis` | Core CosmWasm contract: registry, accounts, plans, pool, shielded notes, Groth16 verifier |
| `contracts/tusdt` | CW20 test stablecoin with a faucet |
| `relayer` | Backend service (Hono + PostgreSQL): relays account opening and shielded withdrawals, keeper for autodebit and defaults, contract event index |
| `lib` | Shared TypeScript: identity derivation, proofs, contract types |
| `scripts` | Wasm build, deploy, end-to-end run on testnet |
| `deployments` | Public addresses, code ids and run records |
| `app` | Web app (Next.js) |

## Deployed on ME testnet

| Contract | Code id | Address |
| --- | --- | --- |
| tUSDT | 196 | [`me16a68pskywpvqx34ngsg4peum40d0xq3x0zm0y2ujmgjwfd7wsq6q49rt53`](https://www.explorer-testnet.me/en-US/accountDetails/me16a68pskywpvqx34ngsg4peum40d0xq3x0zm0y2ujmgjwfd7wsq6q49rt53?isContractAddress=true) |
| Noctis | 197 | [`me1zsfmlg3qjgl6ksagsxdkklmgzu4ferjz7ukpenax0y6w8sj4cujqlmzzfh`](https://www.explorer-testnet.me/en-US/accountDetails/me1zsfmlg3qjgl6ksagsxdkklmgzu4ferjz7ukpenax0y6w8sj4cujqlmzzfh?isContractAddress=true) |

Relayer (fee granter) `me10042er05xgvegchc2mryacx26n498c7w67gfjj`, keeper `me1s6t034smvxksnqqyne4p6l8dg29ukhatvmgfxh`.

Both contracts are instantiated without a migrate admin. The admin key can only manage the merchant allowlist and pause new credit; repayment always works. Every deploy tx is in `deployments/testnet.json`.

### Verify the deployed code

The ME explorer has no source upload, so the check is a reproducible build: the wasm built from this repository must hash to the code the chain stores.

```bash
pnpm build:wasm        # Rust 1.81 + wasm-opt -Oz; prints the sha256 of each wasm
pnpm verify:contracts  # compares artifacts/*.wasm with the chain code hash, the code id of each address, and no admin
```

| Contract | Code id | sha256 of the wasm = chain code hash |
| --- | --- | --- |
| tUSDT | 196 | `aec2f05e22aa65e9ec5c411cd13f1b7db478d752b75f81280d3e0eb4105e5995` |
| Noctis | 197 | `83b9c532cb129e8d9861f85c28420f722bd57429a101ae2121f2c9a46409368e` |

Measured on testnet: proof verification about 440,000 gas, tree insert about 190,000 gas, wasm 773,049 bytes after optimization.

## Run

Requirements: Node 24, pnpm 11, Rust 1.81 with the `wasm32-unknown-unknown` target (ME runs wasmvm 1.4, which rejects wasm from Rust 1.82 or later).

```bash
pnpm install
pnpm check          # contract tests, relayer tests, web tests, type check
pnpm dev            # web app on http://localhost:3000; set NEXT_PUBLIC_RELAYER_URL to the backend URL
pnpm build:wasm     # optimized wasm in artifacts/, fails on float instructions or size over the limit
```

Backend (the relayer, keeper and indexer in one Hono service):

```bash
RELAYER_MNEMONIC="..." DATABASE_URL="postgres://..." ALLOWED_ORIGINS="http://localhost:3000" pnpm --filter noctis-relayer start
```

| Endpoint | Does |
| --- | --- |
| `POST /open-account { account, proof }` | Opens the account and grants it fees in one tx |
| `POST /grant { account }` | Gives the fee grant to an account that was opened without one |
| `POST /shield-withdraw { denom, proof, recipient }` | Pays one note to an ME ID wallet |
| `GET /events?address&action&before&limit` | Contract events from the index, newest first |
| `GET /health` | Relayer and keeper addresses and balances, keeper and indexer state |

Errors answer `{ error: { code, message } }`; a contract rejection is `CHAIN_REJECTED` (422) with the contract message. PostgreSQL holds only data that can be rebuilt from the chain (the event index) and per-IP rate windows keyed by a salted hash, never an IP. Without `DATABASE_URL` (local runs only) the index and the rate limit are off.

The relayer signs with HD index 0 of `RELAYER_MNEMONIC` and the keeper with HD index 1, each with its own MEC and its own signer queue, so fee grantees can never drain the keeper.

Deploy on Railway: a PostgreSQL service plus a service built from `relayer/Dockerfile` (`RAILWAY_DOCKERFILE_PATH=relayer/Dockerfile`, port 8790). Run `railway up --service backend` from the repository root; `.railwayignore` keeps the upload to the backend files.

## Known limits

- Testnet ME IDs are self-issued, so sybil resistance is real only on mainnet.
- A fee grant can only limit the message type, not the contract, so the grant has a small spend cap.
- The contracts cannot migrate. A fix means a new deploy and new addresses.
- The merchant fee gain is booked at checkout, so a lender who deposits just before a checkout gets part of it.
- Share value steps down at a default and up at each recovered payment, so the timing of a deposit or a withdrawal around a default matters.
- Testnet runs with a minimum member set of 1, so the first accounts have a small anonymity set. A note is spendable only once its tree holds at least 2 notes.
