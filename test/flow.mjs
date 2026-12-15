// End-to-end testnet verification for OrbitPay.
// Creates a demo merchant + demo payer (Friendbot-funded throwaway accounts),
// pays an invoice with its memo, then verifies the payment the same way the
// web app does: destination + amount + asset + memo via Horizon.
// Usage: npm test
import * as S from '@stellar/stellar-sdk';
import { writeFileSync } from 'node:fs';

const server = new S.Horizon.Server('https://horizon-testnet.stellar.org');
const memo = 'ORB-TEST-' + Math.random().toString(36).slice(2, 7).toUpperCase();
const amount = '12.5000000';

async function fund(kp) {
  const res = await fetch('https://friendbot.stellar.org?addr=' + kp.publicKey());
  if (!res.ok) throw new Error('Friendbot failed: ' + res.status);
}

const merchant = S.Keypair.random();
const payer = S.Keypair.random();
console.log('merchant', merchant.publicKey());
console.log('payer   ', payer.publicKey());
console.log('memo    ', memo);
await fund(merchant);
await fund(payer);

const acct = await server.loadAccount(payer.publicKey());
const tx = new S.TransactionBuilder(acct, {
  fee: S.BASE_FEE,
  networkPassphrase: S.Networks.TESTNET
})
  .addOperation(S.Operation.payment({
    destination: merchant.publicKey(),
    asset: S.Asset.native(),
    amount
  }))
  .addMemo(S.Memo.text(memo))
  .setTimeout(180)
  .build();
tx.sign(payer);
const submitted = await server.submitTransaction(tx);
console.log('payment tx', submitted.hash);

// Verify like the app: scan merchant payments, match, check memo.
let hit = null;
for (let i = 0; i < 15 && !hit; i++) {
  const page = await server.payments().forAccount(merchant.publicKey()).order('desc').limit(30).call();
  for (const r of page.records) {
    if (r.type !== 'payment' || r.to !== merchant.publicKey()) continue;
    if (Math.abs(parseFloat(r.amount) - parseFloat(amount)) > 1e-9) continue;
    if (r.asset_type !== 'native') continue;
    const full = await server.transactions().transaction(r.transaction_hash).call();
    if (full.memo === memo) { hit = { record: r, tx: full }; break; }
  }
  if (!hit) await new Promise(r => setTimeout(r, 2000));
}
if (!hit) { console.error('FAIL: payment not matched on Horizon'); process.exit(1); }

const result = {
  network: 'Stellar Testnet',
  merchant: merchant.publicKey(),
  payer: payer.publicKey(),
  amount: hit.record.amount,
  asset: 'XLM',
  memo,
  txHash: hit.tx.hash,
  ledger: hit.tx.ledger_attr || hit.tx.ledger,
  createdAt: hit.tx.created_at,
  explorer: 'https://stellar.expert/explorer/testnet/tx/' + hit.tx.hash
};
writeFileSync(new URL('./last-run.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log('PASS: matched payment', JSON.stringify(result, null, 2));
