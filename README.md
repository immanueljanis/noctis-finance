<img src="public/brand/noctis-logo.png" alt="Noctis Finance" width="320">

# Noctis Finance

Private buy now, pay later on ME Network. One verified human (ME ID, KYC level 2) gets exactly one credit account. A zero-knowledge proof opens that account from a fresh address, so nobody can link the account to the ME ID. A defaulter stays blocked, because the proof's nullifier works only once.

Entry for the Meta Earth HARBOR hackathon, Track 1 (on-chain finance). Everything runs on ME testnet (`mechain_400-1`) with tUSDT, a test stablecoin.

Web app: https://noctisfinance.vercel.app

Proof page (live pool state, contract events, every run record): https://noctisfinance.vercel.app/proof

Backend: https://backend-production-0f076d94.up.railway.app/health

## Try it

**No wallet, 2 minutes.** Open [/proof](https://noctisfinance.vercel.app/proof) for the live pool state, the contract events and all 42 run records, each linked to the ME explorer. Then open [/store](https://noctisfinance.vercel.app/store) and [/pool](https://noctisfinance.vercel.app/pool) to see the product and the lender pool.

**Full flow with Keplr, about 10 minutes.**

1. Install Keplr. Open the app and click **Connect wallet**. The app adds ME testnet.
2. At [mec.me/en-US/faucet](https://www.mec.me/en-US/faucet), give the wallet address a **Testnet ME ID** (Advanced Verification) and test MEC. The faucet can take up to 2 hours.
3. **Account**, then **Create private account**: Keplr asks twice to sign (no gas) and once to send the register tx.
4. **Account**: get test tUSDT, then move it into the private balance.
5. **Store**: pick an item, choose the months, pay later.
6. **My Plans**: pay the installments. 1 month = 2 minutes. After 3 on-time payments the limit grows to 50 tUSDT and **Borrow cash** opens.
7. **Account**: turn on **Automatic payments**, so the keeper pays each installment when it is due.
8. **Lend**: deposit tUSDT and watch the share value.

**Run it locally.** See [Run](#run).

## Why Indonesia first

Noctis starts with one country and one buyer, then grows across Southeast Asia.

**The buyer.** Raka, 24, is a freelance web developer in Bandung. Raka buys a FIDO2 security key in 3 interest-free installments and pays for next month's cloud server later. Raka has an ME ID, but does not want the debt on a public record that anyone can link to that ME ID.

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
4. **Cash loan and automatic payments.** From tier 1, the account can borrow tUSDT into its balance, up to half of its limit, for 2.6% per month. The pool pays out at once. With automatic payments on, the keeper pays each due installment from the balance.
5. **Default.** After the due date plus the grace period, anyone can mark the account. All its open plans default and the pool writes off the open principal. The person cannot open a second account, because the nullifier is used. Full repayment unblocks the account at tier 0.
6. **Lend.** Anyone deposits tUSDT for pool shares. Fees raise the share value; write-offs lower it. Lenders keep 80% of every fee.
7. **Private Transfer.** Fixed notes of 1, 10 and 100 tUSDT move funds between ME ID wallets and Noctis accounts with a proof, so no tx links the two. Every note enters and leaves through a wallet with an active ME ID.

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

### Run records

`pnpm e2e` ran every flow against the live contracts on 2026-12-20 with the demo keys: a buyer with a testnet ME ID (KYC level 2), a lender, the relayer and the keeper. It wrote 42 records to [`deployments/testnet-run.json`](deployments/testnet-run.json): 29 on-chain txs, 10 expected rejections, and state checks.

| Flow | Step | Result |
| --- | --- | --- |
| register | register ME ID commitment | [`B6D2C90B…`](https://www.explorer-testnet.me/en-US/transactions/B6D2C90B4BC86F0F5C06E69E0C3396CBD180AC4D38EDBBDF4326075DF70AE2D1) |
| register | second register, same DID | rejected: `AlreadyRegistered` |
| register | register without a DID | rejected: `NoActiveDid` |
| account | open account + fee grant (relayer) | [`5CBD16D3…`](https://www.explorer-testnet.me/en-US/transactions/5CBD16D30BF028BD419289BF1B309E25257B058FB0A60F0AF8F14B5E751704FE) |
| account | proof reused for another address | rejected: `WrongMessage` |
| account | tUSDT faucet | [`B428968C…`](https://www.explorer-testnet.me/en-US/transactions/B428968C81E3C3D17510B2B478930FF89E7EFB3412BEED140D7F8BB3EEDE4C98) |
| account | top up 60 tUSDT | [`01974993…`](https://www.explorer-testnet.me/en-US/transactions/0197499389034BEC2A05DAC39EAFC9E0F8EA9F7554753E098FB56336C8528045) |
| paylater | checkout Cloud VPS 3 months, 15 x3 | [`7402580D…`](https://www.explorer-testnet.me/en-US/transactions/7402580D93408087B599E0B226A05BE9ED911870625E281B18ED124545DC6B2F) |
| paylater | merchant received | [`7402580D…`](https://www.explorer-testnet.me/en-US/transactions/7402580D93408087B599E0B226A05BE9ED911870625E281B18ED124545DC6B2F) (14.55 tUSDT for a 15.00 price) |
| paylater | same order id again | rejected: `DuplicateOrder` |
| paylater | over the limit | rejected: `LimitExceeded` |
| paylater | pay installment 1 of 3 | [`7D0EB1D6…`](https://www.explorer-testnet.me/en-US/transactions/7D0EB1D6E38FD4B572CF2C2DDA9A5761E621D611A31BE207E9B7ED7DF3A4CE31) |
| paylater | pay installment 2 of 3 | [`23ECC10A…`](https://www.explorer-testnet.me/en-US/transactions/23ECC10A5519656427B62A1720F834D61DC581F33701887DDD642879CCD15F3B) |
| paylater | pay installment 3 of 3 | [`C5B3A178…`](https://www.explorer-testnet.me/en-US/transactions/C5B3A178D7FAF1B4C50DF4EBEDC81D3181A7EE6D8FFE5367D86A23CF0F767AB5) |
| paylater | tier after on-time payments | tier 1, on time 3, limit 50.00 |
| lender | faucet for the lender | [`D2DE1107…`](https://www.explorer-testnet.me/en-US/transactions/D2DE110773F6765B9D12825083C197E49293B8CFFA23F64FA604B3D6AA8A2309) |
| lender | deposit 100 tUSDT into the pool | [`E7A8FB88…`](https://www.explorer-testnet.me/en-US/transactions/E7A8FB88D1D45B747221FC8EE2594D09FE095E97A1F68BBAC86432B4C525C09C) |
| lender | withdraw 10 shares | [`F132C663…`](https://www.explorer-testnet.me/en-US/transactions/F132C6632BC4619C245B3E1F7C5C2D86915CC0AE8D81E968CE578273D79C5FCF) |
| lender | pool after deposit and withdraw | value 1090.35, share value 1.000360000876799591 |
| cash | borrow 5 tUSDT for 1 month | [`A6C102BF…`](https://www.explorer-testnet.me/en-US/transactions/A6C102BF61B0981AC76260660FB60CD006ED8BCF1F4AA9CA057F7462A5F32DD6) |
| autodebit | turn autodebit on | [`B1B659A9…`](https://www.explorer-testnet.me/en-US/transactions/B1B659A957688118EBE286575C5A3C9F2BCC0CCE0EEB0BB677B30159CBA27ADC) |
| autodebit | checkout RPC API credits, 10 x1 | [`9BA5481E…`](https://www.explorer-testnet.me/en-US/transactions/9BA5481EF85CDB3EA5BCBB07DFD0E276B15220A9767269FB2546C9A02FD46004) |
| autodebit | keeper autodebit plan 2 | [`14D3363E…`](https://www.explorer-testnet.me/en-US/transactions/14D3363E1A9BF7C5A05FE13DAFE0C68BA3CF7480C2AE0B56F4BDD6444851F6D9) |
| autodebit | keeper autodebit plan 3 | [`B6500AB1…`](https://www.explorer-testnet.me/en-US/transactions/B6500AB103FEE83D2E1B8519F35A142E2E3D805DBD96184721CAFE201C294582) |
| shield | tUSDT faucet | [`F20E699B…`](https://www.explorer-testnet.me/en-US/transactions/F20E699B470EAA63742F2E9D08DFC020ABD127D520101D10C42EDD6AE307BDF3) |
| shield | ME ID wallet deposits a 10 note | [`C9636A00…`](https://www.explorer-testnet.me/en-US/transactions/C9636A009AD1051C3AAAA921F3FF230521FEF66A6B335C11BDD9A2745C0C2D70) |
| shield | spend while the note tree holds one note | rejected: `AnonymitySetTooSmall` |
| shield | ME ID wallet deposits a second 10 note | [`359595F3…`](https://www.explorer-testnet.me/en-US/transactions/359595F3ACC22576E52FE1D91261EA63F9A9DC58F44DFDFC281F511851F8A0A8) |
| shield | account spends the note into its balance | [`5582480A…`](https://www.explorer-testnet.me/en-US/transactions/5582480AD7774CFBE6147B2985B8A634AD7E0B9C9BF814ABC8642A704BE2611C) |
| shield | same note again | rejected: `NullifierUsed` |
| shield | account turns 10 of balance into a note | [`A801302E…`](https://www.explorer-testnet.me/en-US/transactions/A801302EA6F7A07787F1E6334722272538487D9007D9BE364293B874F27C7990) |
| shield | withdraw to a wallet without a DID | rejected: `NoActiveDid` |
| shield | relayer pays the note to an ME ID wallet | [`9EAE20D6…`](https://www.explorer-testnet.me/en-US/transactions/9EAE20D6BB2398C836EFBDB80E852ED0EFBD313B3D1DBE4ED454FC5BC63E6B70) |
| admin | pause | [`F879AEAB…`](https://www.explorer-testnet.me/en-US/transactions/F879AEABFA1401E72CBCEECCF066C5FA2EEA78690EEA7D5C4A1DF7273DA8EF06) |
| admin | checkout while paused | rejected: `Paused` |
| admin | unpause | [`5B9A760B…`](https://www.explorer-testnet.me/en-US/transactions/5B9A760B140DC228AADF92D5B3363E33B5579060ACE861B2126193507B019BEF) |
| default | turn autodebit off | [`E4AE5813…`](https://www.explorer-testnet.me/en-US/transactions/E4AE58137CF2A0FC61F71B8838CB50FE9FE15102A4A5E6CCD16A5770EA84FDAE) |
| default | checkout Domain 1 year, 12 x1 | [`F7740193…`](https://www.explorer-testnet.me/en-US/transactions/F7740193CA157B0C878B1F24CE0DE3D57EF73D4A514821314B23084AFC2558F9) |
| default | keeper mark_default | [`DCDACCE2…`](https://www.explorer-testnet.me/en-US/transactions/DCDACCE21509C79187E87E761D63BC13BE1B9CBB73F8CB6785B475F3EE50DB6C) |
| default | checkout while blocked | rejected: `AccountBlocked` |
| default | repay plan 4 | [`EB41F329…`](https://www.explorer-testnet.me/en-US/transactions/EB41F329FD24CD7581C10601E87C0949DF1EB62FFE8848E5D229B07FCA2DFA39) |
| default | account after full repayment | blocked false, tier 0, defaults 1 |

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
