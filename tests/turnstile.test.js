// Run with node --test tests/turnstile.test.js. No PIN, signing key or database required.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const core = require('../js/matchday-core');
const auth = require('../netlify/functions/lib/md-auth');
const { CAP } = auth;
const { turnstile } = loadRouter({}, null)._internal;

const categories = [
  { key: 'adults', counts: true, revenue: true, price_pence: 900 },
  { key: 'guest_list', counts: true, revenue: false, price_pence: 0 },
];

function record() {
  return {
    ...core.emptyBody(), id: 'record-1', fixture_id: 'home-1', status: 'ready', version: 7,
    season: '2026-27', price_snapshot: { categories },
    sales: {
      programmes: { qty: 0, unit_pence: 200 },
      badges: { qty: 0, unit_pence: 300 },
      merch: { qty: 0, unit_pence: 1500 },
      stock: { programmes: 1, badges: 2, merch: 3 },
    },
  };
}

const guest = { kind: 'guest', code: ' g-017 ' };
const payout = { kind: 'payout', pence: 625, reason: '  Travel  ', reference: '  R-6  ' };
const sale = { kind: 'sell', product: 'programmes', delta: 1 };
const scarf = { kind: 'sell', product: 'other', label: 'Scarf', unit_pence: 1200, delta: 1 };
const enter = (rec, event, actor = 'Alex') => turnstile(rec, { turnstile: event }, categories, actor);
const rejects = (fn, status = 400) => assert.throws(fn, { status });

test('till handles legacy records, mixed payments, floats and voided entries in pence', () => {
  assert.deepEqual(core.till(), { paid_out: 0, net: 0, drawer: 0, bank: 0, guest_count: 0 });
  const rec = {
    receipts: { cash_pence: 3500, card_pence: 1200, online_pence: 250, other_pence: 50 },
    float_open_pence: 1000, float_close_pence: 800,
  };
  assert.deepEqual(core.till(rec), { paid_out: 0, net: 5000, drawer: 4500, bank: 3700, guest_count: 0 });
  rec.sales = { turnstile: {
    payouts: [{ pence: 625 }, { pence: 50 }, { pence: 999, voided: { reason: 'Correction' } }],
    guests: [{ code: 'G1' }, { code: 'G2', voided: { reason: 'Cancelled' } }],
  } };
  assert.deepEqual(core.till(rec), { paid_out: 675, net: 4325, drawer: 3825, bank: 3025, guest_count: 1 });
  assert.equal(core.derive(rec).declared_pence, 5000);
});

test('guest codes are normalised, counted once, reversible and attributable', () => {
  const original = record();
  original.attendance = { adults: 4, guest_list: 2 };
  const before = structuredClone(original);
  const first = enter(original, { ...guest, actor: 'Client', at: 'invalid', voided: true });
  assert.deepEqual(original, before);
  assert.deepEqual(first.attendance, { adults: 4, guest_list: 3 });
  const entry = first.sales.turnstile.guests[0];
  assert.equal(entry.code, 'G-017');
  assert.equal(entry.actor, 'Alex');
  assert.ok(Number.isFinite(Date.parse(entry.at)));
  assert.equal(entry.voided, undefined);
  rejects(() => enter(first, { ...guest, code: 'G-017' }), 409);
  rejects(() => turnstile(first, { attendance: { adults: 4 } }, categories, 'Alex'));
  const undo = { kind: 'undoGuest', index: 0, reason: 'Wrong match' };
  rejects(() => enter(first, { ...undo, reason: ' ' }));
  const corrected = enter(first, undo, 'Jo');
  assert.deepEqual(corrected.attendance, original.attendance);
  assert.equal(entry.voided, undefined);
  assert.equal(corrected.sales.turnstile.guests[0].voided.actor, 'Jo');
  assert.equal(core.till(corrected).guest_count, 0);
  rejects(() => enter(corrected, undo), 409);
  const rechecked = enter(corrected, guest);
  assert.equal(rechecked.sales.turnstile.guests.length, 2);
  assert.equal(core.till(rechecked).guest_count, 1);
});

test('guest check-ins require a valid code and a complimentary category', () => {
  for (const code of ['', 'G', 'NO-NUMBER', 'G 17', 'G/17', '1'.repeat(25)]) {
    rejects(() => enter(record(), { kind: 'guest', code }));
  }
  const invalid = [{ price_pence: 100 }, { revenue: true }, { counts: false }, { enabled: false }];
  for (const cats of [[], [categories[0]], ...invalid.map(changes => [{ ...categories[1], ...changes }])]) {
    rejects(() => turnstile(record(), { turnstile: guest }, cats, 'Alex'));
  }
});

test('payouts require an amount and reason, and corrections retain the original entry', () => {
  for (const pence of [0, -5, 1.2, '625', 100000001, Number.MAX_SAFE_INTEGER + 1]) {
    rejects(() => enter(record(), { ...payout, pence }));
  }
  rejects(() => enter(record(), { ...payout, reason: '  ' }));
  const paid = enter(record(), payout);
  const entry = paid.sales.turnstile.payouts[0];
  assert.equal(entry.reason, 'Travel');
  assert.equal(entry.reference, 'R-6');
  assert.equal(entry.actor, 'Alex');
  assert.equal(core.till(paid).net, -625);
  const undo = { kind: 'voidPayout', index: 0, reason: 'Duplicate receipt' };
  rejects(() => enter(paid, { ...undo, index: 1 }), 409);
  rejects(() => enter(paid, { ...undo, reason: '' }));
  const corrected = enter(paid, undo, 'Jo');
  const { voided, ...original } = corrected.sales.turnstile.payouts[0];
  assert.deepEqual(original, entry);
  assert.equal(voided.reason, 'Duplicate receipt');
  assert.equal(voided.actor, 'Jo');
  assert.ok(Number.isFinite(Date.parse(voided.at)));
  assert.equal(core.till(corrected).paid_out, 0);
  rejects(() => enter(corrected, undo), 409);
});

test('programmes, badges and merchandise respect stock, configured prices and unit corrections', () => {
  for (const product of ['programmes', 'badges', 'merch']) {
    const rec = record();
    rec.sales.stock[product] = 1;
    const buy = { ...sale, product, unit_pence: 1 };
    const sold = enter(rec, buy);
    assert.equal(core.calcSalesPence(sold.sales), rec.sales[product].unit_pence);
    assert.equal(rec.sales[product].qty, 0);
    rejects(() => enter(sold, buy));
    rejects(() => turnstile(sold, { stock: { [product]: 0 } }, categories, 'Alex'));
    assert.equal(enter(sold, { ...buy, delta: -1 }).sales[product].qty, 0);
    rejects(() => enter(rec, { ...buy, delta: -1 }));
    rejects(() => enter(rec, { ...buy, delta: 2 }));
    rec.sales[product].unit_pence = 0;
    rejects(() => enter(rec, buy));
  }
  rejects(() => enter(record(), { ...sale, product: 'unknown' }));
  rejects(() => turnstile(record(), { stock: { badges: 2.5 } }, categories, 'Alex'));
});

test('extra merchandise groups by name and price and caps distinct lines at twenty', () => {
  let rec = enter(record(), scarf);
  rec = enter(rec, { ...scarf, label: '  SCARF ' });
  rec = enter(rec, { ...scarf, unit_pence: 900 });
  assert.deepEqual(rec.sales.other.map(line => line.qty), [2, 1]);
  assert.equal(core.calcSalesPence(rec.sales), 3300);
  rejects(() => enter(rec, { ...scarf, label: '  ' }));
  rejects(() => enter(rec, { ...scarf, unit_pence: 0 }));
  for (let i = 2; i < 20; i++) rec = enter(rec, { ...scarf, label: 'Item ' + i });
  rejects(() => enter(rec, { ...scarf, label: 'One too many' }));
  assert.equal(enter(rec, { ...scarf, delta: -1 }).sales.other[0].qty, 1);
});

// Load the real router with only its external boundaries substituted. Restore the
// module cache immediately, so each test has a separate store and signed-in user.
function loadRouter(store, session) {
  const path = '../netlify/functions/';
  const route = require.resolve(path + 'matchday-ops');
  const replacements = {
    [require.resolve(path + 'lib/pin')]: pin => pin === 'test-pin',
    [require.resolve(path + 'lib/md-auth')]: {
      ...auth, configError: () => null, verify: token => token === 'test-session' ? session : null,
    },
    [require.resolve(path + 'lib/md-store')]: store,
  };
  const saved = [route, ...Object.keys(replacements)].map(id => [id, require.cache[id]]);
  try {
    for (const [id, mock] of Object.entries(replacements)) require.cache[id] = { exports: mock, loaded: true };
    delete require.cache[route];
    return require(route);
  } finally {
    for (const [id, mod] of saved) {
      if (mod) require.cache[id] = mod;
      else delete require.cache[id];
    }
  }
}

function api(initial = record(), caps = [CAP.RECORD]) {
  let row = structuredClone(initial);
  const session = { username: 'Alex', role: 'Committee', auth: 'custom', capabilities: caps };
  const writes = [];
  const store = {
    configured: () => true,
    fixtureById: async id => ({ id, season: row.season, isHome: true }),
    pricingFor: async () => ({ categories }),
    recordsForSeason: async () => [structuredClone(row)],
    recordByFixture: async id => id === row.fixture_id ? structuredClone(row) : null,
    updateRecord: async (id, version, changes) => {
      writes.push({ id, version, changes });
      if (id !== row.id || version !== row.version) return null;
      row = { ...row, ...changes, version: version + 1 };
      return structuredClone(row);
    },
  };
  const { handler } = loadRouter(store, session);

  async function request(body, expected = 200) {
    const payload = { pin: 'test-pin', token: 'test-session', fixture_id: row.fixture_id, ...body };
    const response = await handler({ httpMethod: 'POST', body: JSON.stringify(payload) });
    assert.equal(response.statusCode, expected, response.body);
    assert.equal(response.headers['Cache-Control'], 'no-store');
    const result = JSON.parse(response.body);
    assert.equal(result.ok, expected === 200);
    return result;
  }
  const save = (version, patch, expected) => request({ action: 'save', version, patch }, expected);
  return { request, save, writes, store };
}

test('save runs an entire gate shift and recomputes gross figures independently of payouts', async () => {
  const { save, request, writes } = api();
  const checked = await save(7, { turnstile: { ...guest, actor: 'Spoof' } });
  assert.equal(checked.record.status, 'in_progress');
  assert.equal(checked.record.attendance_calculated, 1);
  assert.equal(checked.record.expected_gate_pence, 0);
  assert.equal(checked.record.sales.turnstile.guests[0].actor, 'Alex (Committee)');
  await save(8, { turnstile: sale });
  await save(9, { turnstile: scarf });
  await save(10, { turnstile: payout });
  const { record: saved } = await save(11, {
    attendance: { adults: 2, guest_list: 1 }, attendance_official: 3,
    sales: { programmes: { qty: 1, unit_pence: 200 }, turnstile: { guests: [], payouts: [] } },
    receipts: { cash_pence: 2000, card_pence: 1200 }, float_open_pence: 1000, float_close_pence: 800,
    attendance_calculated: 999, expected_pence: 1, declared_pence: 2,
  });
  assert.equal(saved.version, 12);
  assert.equal(saved.attendance_calculated, 3);
  assert.equal(saved.attendance_variance, 0);
  assert.equal(saved.expected_gate_pence, 1800);
  assert.equal(saved.sales_pence, 1400);
  assert.equal(saved.expected_pence, 3200);
  assert.equal(saved.declared_pence, 3200);
  assert.equal(saved.financial_variance_pence, 0);
  assert.deepEqual(saved.sales.stock, record().sales.stock);
  assert.deepEqual(core.till(saved), { paid_out: 625, net: 2575, drawer: 2375, bank: 1575, guest_count: 1 });
  assert.deepEqual(writes.map(w => w.version), [7, 8, 9, 10, 11]);
  await request({ action: 'export' }, 403);
  await save(12, { turnstile: { kind: 'undoGuest', index: 0, reason: 'Wrong code' } });
  const corrected = await save(13, { turnstile: { kind: 'voidPayout', index: 0, reason: 'Repaid' } });
  assert.equal(corrected.record.attendance_calculated, 2);
  assert.equal(core.till(corrected.record).paid_out, 0);
});

test('save rejects invalid sessions, missing versions, mixed actions and stale versions before writing', async () => {
  const { request, save, writes } = api();
  const patch = { turnstile: guest };
  await request({ action: 'save', token: 'expired', patch, version: 7 }, 401);
  await request({ action: 'save', pin: '', patch, version: 7 }, 401);
  await save(undefined, patch, 400);
  await save('7', patch, 400);
  await save(7, { ...patch, receipts: { cash_pence: 1 } }, 400);
  await save(7, { turnstile: { kind: 'unknown' } }, 400);
  const stale = await save(6, patch, 409);
  assert.equal(stale.conflict, true);
  assert.equal(stale.current.version, 7);
  assert.deepEqual(stale.current.attendance, {});
  assert.equal(writes.length, 0);
});

test('stock corrections persist without changing sales or allowing an oversell', async () => {
  const { save, writes } = api();
  const prepared = await save(7, { stock: { programmes: 0, badges: '', unknown: 10 } });
  assert.deepEqual(prepared.record.sales.stock, { programmes: 0, merch: 3 });
  await save(8, { turnstile: sale }, 400);
  await save(8, { stock: { programmes: 1 } });
  const sold = await save(9, { turnstile: sale });
  assert.equal(sold.record.sales_pence, 200);
  await save(10, { stock: { programmes: 0 } }, 400);
  await save(10, { turnstile: sale }, 400);
  assert.equal(writes.length, 3);
});

test('a concurrent save after the initial read returns the winning record and never retries', async () => {
  const { save, store, writes } = api();
  const update = store.updateRecord;
  store.updateRecord = async (id, version, changes) => {
    await update(id, version, { attendance: { adults: 8 } });
    return update(id, version, changes);
  };
  const conflict = await save(7, { turnstile: guest }, 409);
  assert.equal(conflict.conflict, true);
  assert.equal(conflict.current.version, 8);
  assert.deepEqual(conflict.current.attendance, { adults: 8 });
  assert.equal(conflict.current.sales.turnstile, undefined);
  assert.deepEqual(writes.map(w => w.version), [7, 7]);
});

test('locked or closed records reject both turnstile events and ordinary saves', async () => {
  for (const status of ['locked', 'completed', 'cancelled', 'postponed', 'abandoned']) {
    const { save, writes } = api({ ...record(), status });
    const result = await save(7, { turnstile: payout }, 409);
    if (status === 'locked') assert.equal(result.status, 'locked');
    await save(7, { attendance: { adults: 1 } }, 409);
    assert.equal(writes.length, 0);
  }
});

test('readers cannot save or see guest codes, payouts or cash figures', async () => {
  const rec = { ...record(), ...enter(enter(record(), guest), payout), receipts: { cash_pence: 2200 } };
  const { request, writes } = api(rec, []);
  await request({ action: 'save', version: 7, capabilities: [CAP.RECORD], patch: { turnstile: sale } }, 403);
  assert.equal(writes.length, 0);
  const result = await request({ action: 'get', role: 'Chairman' });
  assert.equal(result.record.finance_hidden, true);
  assert.equal(result.record.attendance.guest_list, 1);
  for (const key of ['sales', 'receipts', 'float_open_pence', 'declared_pence', 'financial_variance_pence']) {
    assert.equal(Object.hasOwn(result.record, key), false);
  }
  assert.doesNotMatch(JSON.stringify(result), /G-017|Travel|R-6/);
});

test('the finance CSV includes till totals without guest or payout details', async () => {
  const rec = { ...record(), ...enter(enter(record(), guest), payout), receipts: { cash_pence: 2200, card_pence: 500 } };
  const { request } = api(rec, [CAP.FINANCE]);
  const { csv } = await request({ action: 'export', season: rec.season });
  const [headers, row] = csv.split('\r\n').map(line => line.split(','));
  assert.equal(headers.length, row.length);
  assert.equal(row[headers.indexOf('cash_paid_out_pence')], '625');
  assert.equal(row[headers.indexOf('net_takings_pence')], '2075');
  assert.equal(row[headers.indexOf('cash_to_bank_pence')], '1575');
  assert.equal(row[headers.indexOf('guest_check_ins')], '1');
  assert.doesNotMatch(csv, /G-017|Travel|R-6/);
});

// Exercise what a volunteer actually taps, including the destructive DOM
// replacement between submit and the response. Stub only the network/session,
// storage, time and the host page's form controls.
test('phone workflow: prepare, admit, guests, shop, payouts, count drawer and submit current fields', async () => {
  const { request, store } = api();
  store.audit = async () => {};
  store.findByIdempotencyKey = async () => null;
  const fields = {}, draft = new Map(), alerts = [], requests = [];
  const host = {
    set innerHTML(v) {
      this.html = v;
      for (const key in fields) delete fields[key];
      for (const [, id, value] of v.matchAll(/<input id="([^"]+)"[^>]*?value="([^"]*)"/g))
        fields[id] = { value, focus() {} };
    },
  };
  const storage = { setItem(k, v) { draft.set(k,v); }, getItem(k) { return draft.get(k); }, removeItem(k) { draft.delete(k); } };
  const ctx = {
    setTimeout, clearTimeout, navigator: { onLine: true }, sessionStorage: storage, localStorage: storage,
    alert(v) { alerts.push(v); }, confirm() { return true; }, addEventListener() {}, MatchdayCore: core,
    document: { getElementById(k) { return k === 'mdops-body' ? host : fields[k]; }, addEventListener() {} },
    async fetch(url, opt) {
      const body = JSON.parse(opt.body);
      requests.push(body);
      const result = await request(body);
      return { status:200, json:async () => result };
    },
  };
  ctx.window = ctx;
  ctx.PIN = 'test-pin';
  storage.setItem('rlfc_md_token','test-session');
  const vm = require('node:vm');
  const file = require('node:fs').readFileSync(require.resolve('../js/matchday-ops.js'),'utf8');
  vm.runInNewContext(file, ctx);
  const ops = ctx.MDOps, s = ops._state;
  const tick = async () => { await new Promise(resolve => setImmediate(resolve)); assert.deepEqual(alerts, []); };
  s.canMoney = true;
  ops.open('home-1'); await tick();
  ops.tab('prepare');
  fields['md-prog-qty'].value = '50';
  fields['md-float-open'].value = '30';
  ops.savePrepare(); await tick();
  assert.equal(s.record.sales.stock.programmes, 50);
  assert.equal(s.record.sales_pence, 0);
  ops.tab('tally');
  ops.bump('adults',1); ops.bump('adults',1);
  ops.tab('desk'); await tick();
  assert.equal(s.tab,'desk');
  assert.equal(s.record.attendance_calculated,2);
  fields['ts-ref'].value = 'G-010';
  ops.entry('guest'); await tick();
  ops.sell(0, 1); await tick();
  fields['ts-item'].value = 'Scarf';
  fields['ts-price'].value = '12';
  ops.entry('sell'); await tick();
  fields['ts-paid'].value = '6.25';
  fields['ts-why'].value = 'Travel';
  ops.entry('payout'); ops.entry('payout'); await tick();
  assert.equal(s.record.sales.turnstile.payouts.length,1);
  assert.equal(s.record.attendance_calculated,3);
  assert.equal(s.record.expected_pence,3200);
  assert.match(host.html,/49 left/);
  ops.tab('reconcile');
  fields['md-att-official'].value = '3';
  fields['md-float-close'].value = '30';
  fields['ts-counted'].value = '43.75';
  ops.readDrawer();
  assert.equal(fields['md-cash'].value,'20.00');
  fields['md-card'].value = '12';
  fields['md-completed-by'].value = 'Alex';
  ops.submit(); await tick();
  assert.equal(s.tab,'review');
  assert.equal(s.record.status,'awaiting_reconciliation');
  assert.equal(s.record.declared_pence,3200);
  assert.equal(s.record.financial_variance_pence,0);
  assert.equal(core.till(s.record).bank,1375);
  assert.equal(core.till(s.record).net,2575);
  assert.equal(s.record.sales.other[0].qty,1);
  assert.equal(s.record.attendance.guest_list,1);
  assert.match(host.html,/£25.75/);
  assert.equal(requests.at(-1).action,'submit');
});

test('season totals include additional shop items, subtract cash expenses once and ignore open shifts', () => {
  const { buildReports } = loadRouter({}, null)._internal;
  let rec = { ...record(), operator: 'Jo' };
  rec = { ...rec, ...enter(rec, scarf) };
  rec = { ...rec, ...enter(rec, payout) };
  assert.equal(rec.sales.turnstile.payouts[0].operator, 'Jo');
  const done = { ...rec, status: 'locked', declared_pence: 1200, receipts: { cash_pence: 1200 } };
  const report = buildReports('2026-27', [done,{ ...done, fixture_id: 'open', status:'in_progress' }], []);
  assert.equal(report.sales.merch,1);
  assert.equal(report.money.total_receipts_pence,1200);
  assert.equal(report.money.paid_out_pence,625);
  assert.equal(report.money.net_takings_pence,575);
});
