# OrbitPay — Stellar payment requests that settle in seconds

**Send a link. Get paid in seconds. Prove it on-chain.**

OrbitPay turns any Stellar account into a checkout. A merchant creates a
payment request (amount, asset, note), shares the link or QR code, and the
moment the exact payment lands on the ledger, OrbitPay shows a verified
receipt — amount, sender, ledger and transaction hash — read straight from
Horizon. No backend, no custody, no signup.

Built for **Stellar Hacks: Full Orbit** (DoraHacks). Runs on **Stellar
Testnet**; demo funds have no value.

**Live demo:** https://dsf-df.github.io/orbitpay-stellar/ — click
"Try the 30-second demo", no wallet needed.
**Source:** https://github.com/dsf-df/orbitpay-stellar ·
**Demo video:** [orbitpay-demo.mp4](orbitpay-demo.mp4)

![OrbitPay home](shots/01-home.png)

## Who it's for

- **Small merchants, freelancers and creators** who want to get paid in XLM or
  USDC without integrating a payment processor: share a link, watch it settle.
- **Anyone evaluating Stellar payments**: the built-in 30-second demo funds
  throwaway testnet accounts for you, so the full create → pay → receipt loop
  works with zero wallet setup.

## What it does

1. **Create** — enter a name, receiving testnet address, amount, asset
   (XLM or testnet USDC) and a note. OrbitPay mints an invoice ID
   (e.g. `ORB-168DJ`) and uses it as the transaction **memo**, so every
   payment is unambiguously matchable.
2. **Share** — send the payment link, or show a QR code. The QR can encode
   either the OrbitPay link or a standard **SEP-7** `web+stellar:pay` URI, so
   real Stellar wallets can scan and pay it too.
3. **Pay** — the payer opens the link and pays with the **Freighter** wallet,
   or with a free **demo wallet**: an ephemeral keypair generated in the
   browser and funded by Friendbot, discarded after payment.
4. **Verify** — OrbitPay polls Horizon and matches destination + amount +
   asset + memo. When the payment lands (~5 seconds), both sides see a
   verified receipt with the transaction hash and a block-explorer link.
   Past requests are kept in `localStorage` on the merchant's device.

![Invoice waiting for payment](shots/02-invoice-waiting.png)
![Verified receipt](shots/03-receipt.png)

## How to run

Requirements: Node.js 18+ (only for the tiny static server and the test;
the app itself is static HTML/CSS/JS with vendored libraries).

```bash
npm install   # only needed for `npm test`; the web app runs without it
npm start     # serves http://localhost:4173
```

Then open <http://localhost:4173> and click **“Try the 30-second demo”**,
then **“Pay it myself (demo wallet)”** — or open the payer link in a second
tab and pay from there.

No environment variables, no API keys, no secrets. The app talks directly to
public testnet infrastructure:

- Horizon testnet: `https://horizon-testnet.stellar.org`
- Friendbot: `https://friendbot.stellar.org`
- Testnet USDC issuer: `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`

## Verify it on-chain

`npm test` runs the whole loop headlessly (demo merchant + demo payer,
Friendbot-funded, real testnet payment, Horizon matching) and prints the
result. Verified transactions from development (Stellar Testnet):

| Flow | Amount | Memo | Tx hash | Ledger |
| --- | --- | --- | --- | --- |
| `npm test` script | 12.5 XLM | `ORB-TEST-XWLTE` | [`2302f64b…22aea`](https://stellar.expert/explorer/testnet/tx/2302f64b33ca5f3dd7a3b912ab52157ee53a36d8bed930fa56f281f4af522aea) | 6260221 |
| Web app, merchant view | 12.5 XLM | `ORB-168DJ` | [`ca107893…f220`](https://stellar.expert/explorer/testnet/tx/ca10789368ef52a2b2bc73fc8eceb13308f4e55930cdfbaba16802f792f9f220) | 6260280 |
| Web app, payer view | 12.5 XLM | `ORB-G7JVJ` | [`4dbb6204…c21d`](https://stellar.expert/explorer/testnet/tx/4dbb620486e670b633e7b54098caed588a15fc73f63e6b9b29a4bd488bcbc21d) | 6260284 |

## How it works (tech)

- **Static site, zero backend.** `index.html` + `styles.css` + `app.js`;
  the Stellar JS SDK and a QR generator are vendored in `vendor/` so the
  demo works offline-of-CDNs and from any static host.
- **Invoice = memo.** The invoice ID doubles as the Stellar text memo.
  Matching is destination + amount + asset + memo against Horizon
  `/payments`, confirmed via the transaction record — so a payment for the
  wrong amount or a different invoice never marks this one paid.
- **SEP-7 QR** for wallet interoperability, alongside the link QR.
- **Demo wallets** are ephemeral testnet keypairs funded by Friendbot.
  The demo merchant secret is kept in `sessionStorage` for the tab only and
  is never needed to receive; the demo payer secret never leaves the page.
  OrbitPay never asks for a mainnet secret key.
- **Freighter** signing is supported on the payer view when the extension
  is present (switch Freighter to Testnet).

## Honest limitations

- **Testnet only.** Mainnet support would need a network switch, real-wallet
  UX hardening and compliance review; deliberately out of scope here.
- **USDC** invoices work with Freighter (payer needs testnet USDC, receiver
  needs a USDC trustline — OrbitPay warns when it's missing). The zero-setup
  demo wallet holds XLM only, so the one-click demo is XLM.
- **Freighter path is implemented but was not exercised in the build
  environment** (no extension available there); the demo-wallet path covers
  the same transaction-building and submission code.
- Invoice state is per-device (`localStorage`); there is no server-side
  order database, refunds, or partial-payment handling.

## Project layout

```
index.html      merchant + payer views
styles.css      UI
app.js          invoice creation, QR, Horizon watching, paying
vendor/         stellar-sdk (browser bundle), qrcode-generator
server.mjs      zero-dependency static server (npm start)
test/flow.mjs   end-to-end testnet verification (npm test)
shots/          screenshots
```

## License

MIT — see [LICENSE](LICENSE). Vendored libraries keep their own licenses
(Stellar SDK: Apache-2.0; qrcode-generator: MIT).
