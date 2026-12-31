import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkLedger, blankLedger, shift, saveBook, restoreBook } from '../docs/payout/records.mjs';
import { reconcile, forecast, compareCouriers, sum } from '../docs/payout/ledger.mjs';
import { example } from '../docs/payout/sample.mjs';
const today = '2026-12-31',
  at = (n) => shift(today, n);
const report = (book) => reconcile(checkLedger(book), today);
const add = (
  b,
  name,
  n,
  {
    age = 30,
    due = -28,
    zone = 'Amman',
    fee = 1250,
    gross = 20000,
    lag = 2,
    outcome = 'delivered',
    ref,
    day,
    status = 'posted',
    promised,
  } = {},
) => {
  const courier = name,
    parcel = name.toUpperCase() + '-' + n,
    delivered = at(-age),
    ok = outcome === 'delivered';
  b.deliveries.push({
    parcel,
    courier,
    delivered,
    due: at(due),
    zone,
    fee: ok ? fee : 0,
    gross: ok ? gross : 0,
    outcome,
  });
  if (promised !== undefined) b.promises.push({ courier, parcel, promised: at(promised) });
  if (!ok || lag === null) return;
  ref ||= 'R-' + parcel;
  b.statements.push({ courier, parcel, ref, fee, gross });
  const existing = b.credits.find((c) => c.ref === ref);
  if (existing) existing.amount += gross - fee;
  else b.credits.push({ ref, courier, status, amount: gross - fee, date: at(day ?? lag - age) });
};
const group = (b, name, timings, settings = {}) =>
  timings.forEach((lag, n) => add(b, name, n, { ...settings, lag }));
const compare = (b, options = {}) =>
  compareCouriers(report(b), { zone: 'Amman', price: 30000, horizon: 3, ...options });
test('Compare cash at the chosen deadline across all mature attempts in a single area', () => {
  const b = blankLedger();
  group(b, 'Atlas', [2, 3, 7], { fee: 1000 });
  add(b, 'Atlas', 3, { outcome: 'returned' });
  add(b, 'Atlas', 4, { outcome: 'failed' });
  group(b, 'North', [3, 3, 3, 4, 5], { fee: 2400 });
  group(b, 'Other', [0, 0, 0, 0, 0], { zone: 'Irbid' });
  add(b, 'Atlas', 8, { age: 1, due: 1, lag: 1 });
  add(b, 'North', 9, { age: 90, due: -89, lag: 0 });
  const r = compare(b),
    [a, z] = r.rows;
  assert.equal(r.best.courier, 'North');
  assert.equal(r.rows.length, 2);
  assert.equal(z.score, 11600);
  assert.equal(a.score, 16560);
  assert.equal(z.deliveryRate, 0.6);
  assert.equal(z.medianDays, 3);
  assert.equal(z.refs, 3);
  assert.equal(z.fee, 1000);
  assert.equal(a.within, 3);
  assert.equal(a.attempts, 5);
  assert.equal(a.delivered, 5);
  assert.equal(compare(b, { zone: 'Irbid' }).best, null);
  assert.equal(compare(b, { zone: 'IRBID' }).rows.length, 1);
  assert.equal(compare(b, { zone: 'Aqaba' }).rows.length, 0);
  assert.equal(compare(b, { price: 1200 }).best, null);
});
test('Changing a payment deadline can reverse a recommendation without changing the ledger', () => {
  const b = blankLedger();
  group(b, 'Fast', [1, 1, 2, 2, 2], { fee: 2500 });
  group(b, 'LowFee', [3, 4, 4, 6, 7], { fee: 750 });
  const before = saveBook(b, false);
  assert.equal(compare(b).best.courier, 'Fast');
  assert.equal(compare(b, { horizon: 7 }).best.courier, 'LowFee');
  assert.equal(compare(b, { horizon: 14, price: 40000 }).best.score, 39250);
  assert.equal(saveBook(b, false), before);
  for (const o of [{ zone: '' }, { price: 0 }, { price: 1.5 }, { horizon: 8 }, { horizon: 0 }])
    assert.throws(() => compare(b, o));
});
test('Do not pick winners from incomplete, tied, single-courier or disputed data', () => {
  const b = blankLedger();
  group(b, 'Atlas', [1, 2, 3, 4, 5]);
  group(b, 'Other', [1, 2, 3, 4]);
  assert.equal(compare(b).best, null);
  assert.match(compare(b).rows[1].reason, /5 attempts/);
  add(b, 'Other', 4, { lag: 6 });
  assert.equal(compare(b).tie, true);
  assert.equal(compare(b).best, null);
  b.statements[1].fee++;
  assert.equal(compare(b).best, null);
  assert.match(compare(b).rows[1].reason, /Resolve/);
  assert.equal(compare(b).tie, false);
  const c = blankLedger();
  group(c, 'Cedar', [1, 1, 1, 1, 1], { ref: 'ONE' });
  assert.match(compare(c).rows[0].reason, /3 matched payouts/);
});
test('Forecast has exactly seven Amman dates, tomorrow through today plus seven', () => {
  const b = blankLedger();
  for (let i = -1; i <= 8; i++)
    add(b, 'Here', i + 1, { age: 1, due: i, lag: null, gross: 2000 + i + 1, fee: 1000 });
  const f = forecast(report(b));
  assert.deepEqual(
    f.calendar.map((c) => c.date),
    Array.from({ length: 7 }, (_, i) => '2027-01-0' + (i + 1)),
  );
  assert.equal(f.estimate, 7035);
  assert.equal(f.scheduled, 7035);
  assert.equal(f.excluded.today, 1001);
  assert.equal(f.excluded.late, 1000);
  assert.equal(f.excluded.after, 1009);
  assert.equal(f.detail.length, 8);
  for (const n of [4, -1, 1.1, 8, null]) assert.throws(() => forecast(report(b), n));
});
test('Learn lateness per payout. A large batch cannot dominate three smaller observations.', () => {
  const b = blankLedger();
  for (let i = 0; i < 15; i++) add(b, 'Test', i, { lag: 11, ref: 'LARGE' });
  add(b, 'Test', 21, { lag: 3 });
  add(b, 'Test', 22, { lag: 4 });
  add(b, 'Test', 23, { lag: 3 });
  add(b, 'Test', 24, { lag: 21, promised: -18 });
  add(b, 'Test', 25, { lag: 25, status: 'pending' });
  add(b, 'Test', 26, { lag: 27, age: 98, due: -95 });
  add(b, 'Test', 27, { lag: 29, status: 'reversed' });
  add(b, 'Test', 28, { age: 1, due: 2, lag: null, fee: 1999 });
  add(b, 'Test', 29, { age: 1, due: 2, lag: null, promised: 3 });
  const f = forecast(report(b));
  assert.deepEqual(f.delays.get('test'), { samples: 4, delay: 2 });
  assert.equal(f.calendar[3].predicted, 18001);
  assert.equal(f.calendar[2].predicted, 18750);
  assert.equal(f.calendar[1].scheduled, 18001);
  assert.equal(f.calendar[1].predicted, 0);
  assert.equal(f.estimate, 36751);
  assert.equal(f.excluded.pending, 18750);
  assert.equal(f.excluded.review, 18750);
  assert.equal(forecast(report(b), 3).estimate, 36751);
  assert.equal(forecast(report(b), 7).estimate, 0);
});
test('Sparse history uses scheduled dates. Early payments never move the forecast earlier.', () => {
  const b = blankLedger();
  group(b, 'Few', [4, 5]);
  group(b, 'Early', [0, 1, 1]);
  for (const name of ['Few', 'Early', 'New']) add(b, name, 6, { age: 1, due: 7, lag: null });
  const f = forecast(report(b));
  assert.equal(f.calendar[6].items.length, 3);
  assert.equal(f.delays.get('few').samples, 2);
  assert.equal(f.delays.get('early').delay, 0);
  assert.equal(forecast(report(b), 1).estimate, 0);
});
test('The fictional shop has reproducible totals and delay scenarios on different dates', () => {
  for (const d of [today, '2027-01-01', '2028-02-29', '2031-10-30']) {
    const b = example(d),
      r = reconcile(b, d);
    assert.equal(forecast(r).estimate, 127900);
    assert.equal(forecast(r, 2).estimate, 104150);
    assert.equal(forecast(r, 7).estimate, 0);
    assert.equal(compareCouriers(r, { zone: 'Amman' }).best.courier, 'Sunbird');
    assert.equal(compareCouriers(r, { zone: 'Irbid', horizon: 1 }).best, null);
  }
});
test('100 varied shops conserve integer fils, with no double-counted credit or projected parcel', () => {
  let seed = 613;
  const random = (mod) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed % mod;
  };
  for (let trial = 0; trial < 100; trial++) {
    const b = blankLedger();
    for (let i = 0; i < 32; i++) {
      const age = random(20) + 1,
        lag = random(7),
        due = random(16) - Math.min(age, 5);
      add(b, 'Company' + random(4), i, {
        age,
        due,
        lag: age < lag || random(3) === 0 ? null : lag,
        gross: 10000 + random(30000),
        fee: 1 + random(4000),
        status: ['posted', 'posted', 'posted', 'pending', 'reversed'][random(5)],
      });
    }
    if (b.credits.length > 1) b.credits.push({ ...b.credits[1] });
    if (b.statements.length > 1) b.statements[0].fee += 1;
    b.deliveries.push({ ...b.deliveries[3] });
    const { book } = restoreBook(saveBook(b, false)),
      r = report(book),
      t = r.totals;
    assert.equal(t.matched + t.open, t.expected);
    assert.equal(
      t.matched,
      sum(
        [...r.payouts.values()].filter((p) => p.state === 'matched'),
        (p) => p.credit.amount,
      ),
    );
    let previous = t.open;
    for (const extra of [0, 1, 2, 3, 7]) {
      const f = forecast(r, extra),
        entries = f.calendar.flatMap((d) => d.items);
      assert.equal(new Set(entries.map((i) => i.id)).size, entries.length);
      assert.equal(f.estimate + Object.values(f.excluded).reduce((a, v) => a + v, 0), t.open);
      assert(f.estimate <= previous && Number.isSafeInteger(f.estimate));
      assert(!entries.some((i) => !['scheduled', 'promised'].includes(i.state)));
      previous = f.estimate;
    }
  }
});
