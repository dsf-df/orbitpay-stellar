'use strict';
/* OrbitPay — Stellar payment requests (testnet).
   Static, no backend, no custody. Reads/writes go straight to Horizon testnet. */
(function () {
  var S = window.StellarSdk;
  var HORIZON = 'https://horizon-testnet.stellar.org';
  var FRIENDBOT = 'https://friendbot.stellar.org';
  var PASSPHRASE = S.Networks.TESTNET;
  var USDC_ISSUER = 'GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5'; // Circle testnet USDC
  var server = new S.Horizon.Server(HORIZON);

  function $(id) { return document.getElementById(id); }
  function assetOf(code) { return code === 'USDC' ? new S.Asset('USDC', USDC_ISSUER) : S.Asset.native(); }
  function fmtAmount(n) {
    var s = Number(n).toFixed(7).replace(/\.?0+$/, '');
    return s === '' ? '0' : s;
  }
  function shortAddr(a) { return a ? a.slice(0, 6) + '…' + a.slice(-6) : ''; }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function newInvoiceId() {
    var part = Math.random().toString(36).slice(2, 7).toUpperCase();
    return 'ORB-' + part; // <= 28 bytes, fits a Stellar text memo
  }

  /* ---------- invoice model ---------- */
  function makeInvoice(fields) {
    var id = fields.id || newInvoiceId();
    return {
      id: id,
      name: fields.name || 'Merchant',
      to: fields.to,
      amount: fmtAmount(fields.amount),
      asset: fields.asset || 'XLM',
      note: fields.note || '',
      memo: fields.memo || id,
      createdAt: fields.createdAt || Date.now(),
      paidTx: fields.paidTx || null
    };
  }
  function invoiceLink(inv) {
    var u = new URL(window.location.href);
    u.search = '';
    u.hash = '';
    var p = new URLSearchParams({
      pay: '1', id: inv.id, name: inv.name, to: inv.to,
      amount: inv.amount, asset: inv.asset, memo: inv.memo, note: inv.note
    });
    return u.toString() + '?' + p.toString();
  }
  function sep7Uri(inv) {
    var p = new URLSearchParams({
      destination: inv.to, amount: inv.amount,
      memo: inv.memo, memo_type: 'MEMO_TEXT',
      msg: ('OrbitPay ' + inv.id).slice(0, 64)
    });
    if (inv.asset === 'USDC') { p.set('asset_code', 'USDC'); p.set('asset_issuer', USDC_ISSUER); }
    return 'web+stellar:pay?' + p.toString();
  }

  /* ---------- storage ---------- */
  function loadHistory() {
    try { return JSON.parse(localStorage.getItem('orbitpay.invoices') || '[]'); } catch (e) { return []; }
  }
  function saveInvoice(inv) {
    var list = loadHistory().filter(function (x) { return x.id !== inv.id; });
    list.unshift(inv);
    try { localStorage.setItem('orbitpay.invoices', JSON.stringify(list.slice(0, 20))); } catch (e) {}
    renderHistory();
  }

  /* ---------- Horizon matching ---------- */
  // A payment counts when destination + amount + asset match and the
  // transaction memo equals the invoice memo (and it is not older than
  // the invoice, with a small clock-skew allowance).
  function findPayment(inv) {
    return server.payments().forAccount(inv.to).order('desc').limit(30).call()
      .then(function (page) {
        var candidates = page.records.filter(function (r) {
          if (r.type !== 'payment' || r.to !== inv.to) return false;
          if (Math.abs(parseFloat(r.amount) - parseFloat(inv.amount)) > 1e-9) return false;
          if (inv.asset === 'XLM') return r.asset_type === 'native';
          return r.asset_code === 'USDC' && r.asset_issuer === USDC_ISSUER;
        });
        var chain = Promise.resolve(null);
        candidates.forEach(function (r) {
          chain = chain.then(function (found) {
            if (found) return found;
            return server.transactions().transaction(r.transaction_hash).call()
              .then(function (tx) {
                var when = Date.parse(tx.created_at);
                if (tx.memo === inv.memo && when >= inv.createdAt - 180000) {
                  return { record: r, tx: tx };
                }
                return null;
              })
              .catch(function () { return null; });
          });
        });
        return chain;
      })
      .catch(function () { return null; }); // account may not exist yet
  }

  var pollTimer = null;
  function watch(inv, onPaid) {
    stopWatch();
    var tick = function () {
      findPayment(inv).then(function (hit) {
        if (hit) { stopWatch(); onPaid(hit); }
      });
    };
    tick();
    pollTimer = setInterval(tick, 4000);
  }
  function stopWatch() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }

  function receiptHtml(inv, hit) {
    var r = hit.record, tx = hit.tx;
    var explorer = 'https://stellar.expert/explorer/testnet/tx/' + tx.hash;
    return '<h3>✓ Payment verified on Stellar testnet</h3>' +
      '<dl class="kv">' +
      '<div><dt>Amount</dt><dd><strong>' + esc(fmtAmount(r.amount)) + ' ' + esc(inv.asset) + '</strong></dd></div>' +
      '<div><dt>From</dt><dd class="mono">' + esc(r.from) + '</dd></div>' +
      '<div><dt>To</dt><dd class="mono">' + esc(r.to) + '</dd></div>' +
      '<div><dt>Memo</dt><dd class="mono">' + esc(tx.memo || '') + '</dd></div>' +
      '<div><dt>Ledger</dt><dd>' + esc(tx.ledger_attr || tx.ledger || '') + ' · ' + esc(new Date(tx.created_at).toLocaleString()) + '</dd></div>' +
      '<div><dt>Tx hash</dt><dd class="mono"><a href="' + explorer + '" target="_blank" rel="noopener">' + esc(tx.hash) + '</a></dd></div>' +
      '</dl>';
  }
  function setPaid(statusEl, receiptEl, inv, hit) {
    statusEl.className = 'status status-paid';
    statusEl.innerHTML = '<span class="pulse"></span>Paid ✓';
    receiptEl.innerHTML = receiptHtml(inv, hit);
    receiptEl.hidden = false;
    inv.paidTx = hit.tx.hash;
    saveInvoice(inv);
  }

  /* ---------- paying ---------- */
  function friendbotFund(publicKey) {
    return fetch(FRIENDBOT + '?addr=' + encodeURIComponent(publicKey))
      .then(function (res) {
        if (!res.ok && res.status !== 400) throw new Error('Friendbot failed (' + res.status + ')');
        return res;
      });
  }
  function buildPaymentTx(sourceAccount, inv) {
    return new S.TransactionBuilder(sourceAccount, { fee: S.BASE_FEE, networkPassphrase: PASSPHRASE })
      .addOperation(S.Operation.payment({
        destination: inv.to, asset: assetOf(inv.asset), amount: inv.amount
      }))
      .addMemo(S.Memo.text(inv.memo))
      .setTimeout(180)
      .build();
  }
  // Zero-setup payer: ephemeral keypair, Friendbot-funded, discarded after.
  function payWithDemoWallet(inv, log) {
    if (inv.asset !== 'XLM') {
      return Promise.reject(new Error('The demo wallet holds testnet XLM only. For USDC, pay with Freighter (the receiving account also needs a USDC trustline).'));
    }
    var kp = S.Keypair.random();
    log('Creating a throwaway testnet wallet ' + shortAddr(kp.publicKey()) + ' …');
    return friendbotFund(kp.publicKey())
      .then(function () { log('Funded by Friendbot. Signing payment…'); return server.loadAccount(kp.publicKey()); })
      .then(function (acct) {
        var tx = buildPaymentTx(acct, inv);
        tx.sign(kp);
        return server.submitTransaction(tx);
      })
      .then(function (res) { log('Submitted. Waiting for the ledger to confirm…'); return res; });
  }
  function payWithFreighter(inv, log) {
    var api = window.freighterApi;
    if (!api) {
      return Promise.reject(new Error('Freighter wallet not detected. Install the Freighter browser extension, switch it to Testnet, then try again — or use the free demo wallet below.'));
    }
    var addressPromise = api.requestAccess
      ? api.requestAccess().then(function (r) { return (r && r.address) || r; })
      : api.getPublicKey();
    return Promise.resolve(addressPromise)
      .then(function (address) {
        if (!address) throw new Error('Freighter did not return an address.');
        log('Connected ' + shortAddr(address) + '. Building transaction…');
        return server.loadAccount(address);
      })
      .then(function (acct) {
        var tx = buildPaymentTx(acct, inv);
        return api.signTransaction(tx.toXDR(), { networkPassphrase: PASSPHRASE });
      })
      .then(function (signed) {
        var xdr = typeof signed === 'string' ? signed : (signed.signedTxXdr || signed.signedTransaction);
        if (!xdr) throw new Error('Freighter did not return a signed transaction.');
        log('Signed. Submitting to Horizon…');
        return server.submitTransaction(S.TransactionBuilder.fromXDR(xdr, PASSPHRASE));
      });
  }

  /* ---------- QR ---------- */
  function drawQr(text) {
    var box = $('qr');
    try {
      var qr = window.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 10, scalable: true });
    } catch (e) {
      box.innerHTML = '<p class="hint">QR unavailable for this link length — share the link instead.</p>';
    }
  }

  /* ---------- merchant view ---------- */
  var current = null;
  var qrMode = 'link';

  function showInvoice(inv) {
    current = inv;
    $('invoice-section').hidden = false;
    $('inv-id').textContent = 'Invoice ' + inv.id;
    $('inv-title').textContent = inv.name + ' requests payment';
    $('inv-note').textContent = inv.note || '';
    $('inv-amount').textContent = inv.amount;
    $('inv-asset').textContent = inv.asset;
    $('inv-to').textContent = inv.to;
    $('inv-memo').textContent = inv.memo;
    $('inv-link').value = invoiceLink(inv);
    $('open-payer-btn').href = invoiceLink(inv);
    $('pay-log').textContent = '';
    var status = $('inv-status'), receipt = $('receipt');
    status.className = 'status status-waiting';
    status.innerHTML = '<span class="pulse"></span>Waiting for payment…';
    receipt.hidden = true;
    receipt.innerHTML = '';
    updateQr();
    saveInvoice(inv);
    watch(inv, function (hit) { setPaid(status, receipt, inv, hit); });
    $('invoice-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function updateQr() {
    if (!current) return;
    $('qr-link-btn').className = 'chip' + (qrMode === 'link' ? ' chip-on' : '');
    $('qr-sep7-btn').className = 'chip' + (qrMode === 'sep7' ? ' chip-on' : '');
    drawQr(qrMode === 'link' ? invoiceLink(current) : sep7Uri(current));
  }

  function formError(msg) {
    var el = $('form-error');
    el.textContent = msg || '';
    el.hidden = !msg;
  }
  function validateAndCreate() {
    var to = $('f-to').value.trim();
    var amount = parseFloat($('f-amount').value);
    if (!S.StrKey.isValidEd25519PublicKey(to)) {
      formError('That receiving address is not a valid Stellar public key (it should start with G). Tip: use “Use demo account”.');
      return null;
    }
    if (!(amount > 0)) { formError('Enter an amount greater than zero.'); return null; }
    formError('');
    return makeInvoice({
      name: $('f-name').value.trim() || 'Merchant',
      to: to, amount: amount,
      asset: $('f-asset').value,
      note: $('f-note').value.trim()
    });
  }
  function checkUsdcTrustline(inv) {
    if (inv.asset !== 'USDC') return;
    server.loadAccount(inv.to).then(function (acct) {
      var has = acct.balances.some(function (b) {
        return b.asset_code === 'USDC' && b.asset_issuer === USDC_ISSUER;
      });
      if (!has) {
        $('pay-log').textContent = 'Heads up: the receiving account has no testnet USDC trustline yet, so USDC payments will fail until one is added.';
      }
    }).catch(function () {
      $('pay-log').textContent = 'Heads up: the receiving account does not exist on testnet yet. Fund it first (e.g. with Friendbot) and add a USDC trustline.';
    });
  }

  function renderHistory() {
    var list = loadHistory();
    var section = $('history-section');
    if (!list.length) { section.hidden = true; return; }
    section.hidden = false;
    $('history-list').innerHTML = list.map(function (inv, i) {
      return '<li data-i="' + i + '"><span><strong>' + esc(inv.name) + '</strong> ' +
        '<span class="h-sub">· ' + esc(inv.id) + (inv.note ? ' · ' + esc(inv.note) : '') + '</span></span>' +
        '<span class="h-amt">' + esc(inv.amount) + ' ' + esc(inv.asset) + ' ' +
        (inv.paidTx ? '<span class="status status-paid">Paid ✓</span>' : '<span class="status status-waiting">Waiting</span>') +
        '</span></li>';
    }).join('');
    Array.prototype.forEach.call($('history-list').children, function (li) {
      li.addEventListener('click', function () { showInvoice(loadHistory()[Number(li.dataset.i)]); });
    });
  }

  function busy(btn, fn) {
    btn.disabled = true;
    return Promise.resolve().then(fn).finally(function () { btn.disabled = false; });
  }

  function initMerchant() {
    renderHistory();
    $('create-form').addEventListener('submit', function (e) {
      e.preventDefault();
      var inv = validateAndCreate();
      if (inv) { showInvoice(inv); checkUsdcTrustline(inv); }
    });
    $('demo-merchant-btn').addEventListener('click', function () {
      var btn = this;
      busy(btn, function () {
        var kp = S.Keypair.random();
        $('merchant-hint').textContent = 'Generating and funding a demo testnet account…';
        return friendbotFund(kp.publicKey()).then(function () {
          $('f-to').value = kp.publicKey();
          if (!$('f-name').value.trim()) $('f-name').value = 'Demo Coffee Co.';
          if (!$('f-note').value.trim()) $('f-note').value = 'Two flat whites + banana bread';
          $('merchant-hint').textContent = 'Demo account ready: ' + shortAddr(kp.publicKey()) +
            ' (Friendbot-funded, testnet only). Its secret is kept in this tab only and never needed to receive.';
          try { sessionStorage.setItem('orbitpay.demoMerchantSecret', kp.secret()); } catch (e) {}
        }).catch(function (err) {
          $('merchant-hint').textContent = 'Could not fund a demo account: ' + err.message;
        });
      });
    });
    $('demo-btn').addEventListener('click', function () {
      var btn = this;
      busy(btn, function () {
        var kp = S.Keypair.random();
        btn.textContent = 'Setting up your demo…';
        return friendbotFund(kp.publicKey()).then(function () {
          $('f-to').value = kp.publicKey();
          $('f-name').value = 'Demo Coffee Co.';
          $('f-amount').value = '12.50';
          $('f-asset').value = 'XLM';
          $('f-note').value = 'Two flat whites + banana bread';
          try { sessionStorage.setItem('orbitpay.demoMerchantSecret', kp.secret()); } catch (e) {}
          var inv = validateAndCreate();
          if (inv) {
            showInvoice(inv);
            $('pay-log').textContent = 'Demo invoice created. Now hit “Pay it myself (demo wallet)” — or open the payer view in a new tab — and watch the receipt appear.';
          }
        }).catch(function (err) {
          formError('Demo setup failed: ' + err.message);
        }).finally(function () { btn.textContent = '▶ Try the 30-second demo'; });
      });
    });
    $('qr-link-btn').addEventListener('click', function () { qrMode = 'link'; updateQr(); });
    $('qr-sep7-btn').addEventListener('click', function () { qrMode = 'sep7'; updateQr(); });
    $('copy-link-btn').addEventListener('click', function () {
      var input = $('inv-link');
      input.select();
      var done = function () { $('copy-link-btn').textContent = 'Copied ✓'; setTimeout(function () { $('copy-link-btn').textContent = 'Copy'; }, 1600); };
      if (navigator.clipboard) navigator.clipboard.writeText(input.value).then(done, done);
      else { document.execCommand('copy'); done(); }
    });
    $('demo-pay-btn').addEventListener('click', function () {
      if (!current) return;
      var btn = this;
      busy(btn, function () {
        return payWithDemoWallet(current, function (m) { $('pay-log').textContent = m; })
          .catch(function (err) { $('pay-log').textContent = 'Demo payment failed: ' + err.message; });
      });
    });
  }

  /* ---------- payer view ---------- */
  function initPayer(params) {
    $('create-view').hidden = true;
    $('pay-view').hidden = false;
    var inv = makeInvoice({
      id: params.get('id') || undefined,
      name: params.get('name') || 'Merchant',
      to: params.get('to') || '',
      amount: parseFloat(params.get('amount') || '0'),
      asset: params.get('asset') === 'USDC' ? 'USDC' : 'XLM',
      note: params.get('note') || '',
      memo: params.get('memo') || params.get('id') || '',
      createdAt: Date.now() - 60000 // payer may open an older link; allow recent payments
    });
    $('pay-id').textContent = 'Invoice ' + inv.id;
    $('pay-name').textContent = inv.name;
    $('pay-amount').textContent = inv.amount;
    $('pay-asset').textContent = inv.asset;
    $('pay-note').textContent = inv.note;
    $('pay-to').textContent = inv.to;
    $('pay-memo').textContent = inv.memo;
    var status = $('pay-status'), receipt = $('pay-receipt');
    if (!S.StrKey.isValidEd25519PublicKey(inv.to) || !(parseFloat(inv.amount) > 0)) {
      $('pay-view-log').textContent = 'This payment link looks broken (bad address or amount). Ask the merchant for a fresh link.';
      $('pay-freighter-btn').disabled = true;
      $('pay-demo-btn').disabled = true;
      return;
    }
    watch(inv, function (hit) { setPaid(status, receipt, inv, hit); });
    var log = function (m) { $('pay-view-log').textContent = m; };
    $('pay-demo-btn').addEventListener('click', function () {
      busy(this, function () {
        return payWithDemoWallet(inv, log).catch(function (err) { log('Demo payment failed: ' + err.message); });
      });
    });
    $('pay-freighter-btn').addEventListener('click', function () {
      busy(this, function () {
        return payWithFreighter(inv, log).catch(function (err) { log(err.message); });
      });
    });
  }

  var params = new URLSearchParams(window.location.search);
  if (params.get('pay') === '1') initPayer(params); else initMerchant();
})();
