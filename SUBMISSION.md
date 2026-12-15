# DoraHacks submission draft — Stellar Hacks: Full Orbit

> Draft for tg to review before submitting. Nothing here has been submitted.
> Deadline: 2026-12-29 20:00 UTC (2026-12-30 04:00 CST). Prize: $10,000, top 10 paid in XLM.

## Project name
OrbitPay

## Tagline
Send a link. Get paid in seconds. Prove it on-chain.

## Short description
OrbitPay turns any Stellar account into a checkout: create a payment
request, share the link or QR (including a SEP-7 wallet QR), and watch a
verified on-chain receipt appear the moment the exact payment lands.
Zero-setup demo with Friendbot-funded throwaway wallets; Freighter supported.
Static site, no backend, no custody. Runs on Stellar Testnet.

## What it does / how it works
- Merchant creates an invoice (amount, XLM or testnet USDC, note); the
  invoice ID becomes the transaction memo for unambiguous matching.
- Payer opens the link and pays via Freighter or a free in-browser demo
  wallet (ephemeral keypair + Friendbot).
- OrbitPay polls Horizon, matches destination + amount + asset + memo, and
  shows a verified receipt with tx hash, ledger and explorer link.

## Tech stack
Vanilla JS static site, Stellar JS SDK, Horizon testnet, Friendbot, SEP-7.
No Soroban contract (classic payments by design — instant, near-zero fees).

## Verification (testnet tx hashes)
- npm test flow: 2302f64b33ca5f3dd7a3b912ab52157ee53a36d8bed930fa56f281f4af522aea (ledger 6260221)
- Web app merchant view: ca10789368ef52a2b2bc73fc8eceb13308f4e55930cdfbaba16802f792f9f220 (ledger 6260280)
- Web app payer view: 4dbb620486e670b633e7b54098caed588a15fc73f63e6b9b29a4bd488bcbc21d (ledger 6260284)

## Links
- GitHub repo: https://github.com/dsf-df/orbitpay-stellar
- Live demo: https://dsf-df.github.io/orbitpay-stellar/
- Demo video: orbitpay-demo.mp4 in the repo root

## Run instructions
Open the live demo and click "Try the 30-second demo" — no wallet needed.
Or locally: npm install && npm start → http://localhost:4173.
npm test runs the end-to-end testnet verification headlessly.

## Still needed before submitting (tg)
1. DoraHacks account + register for Stellar Hacks: Full Orbit (tg himself).
2. Push this folder to a public GitHub repo (needs tg approval; repo name
   suggestion: orbitpay-stellar). Remove node_modules (already gitignored).
3. Optional but helpful: deploy the static site somewhere public (e.g.
   GitHub Pages) and add the live demo URL to the submission + README.
4. Optional demo video (≤2 min): home → demo → pay → receipt.
5. Confirm payout details on DoraHacks (XLM wallet address for prizes).

## Unverified rule details
- Official DoraHacks page did not fetch from the build sandbox (HTTP 405);
  requirements cross-checked via aggregator mirrors (MoonHub, Hackathon
  Radar, Lumen Loop): public repo + README, something running on Stellar
  testnet/mainnet with tx hashes, clear run instructions. Demo video
  appears optional. Eligibility 18+, worldwide, per aggregators.
- Whether a live hosted demo URL is required (vs clone-and-run) is unconfirmed;
  hosting it anyway is safer.
