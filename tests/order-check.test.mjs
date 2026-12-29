import test from 'node:test';
import assert from 'node:assert/strict';
import { isOrderCheckShortcut } from '../docs/order-check/view.mjs';
import {
  readBatch,
  sample,
  blank,
  compare,
  serialize,
  snapshot,
  money,
} from '../docs/order-check/check.mjs';
function load(orders, credits = '', history = '') {
  return readBatch({
    orders: blank.orders + '\n' + orders,
    credits: blank.credits + '\n' + credits,
    history: blank.history + '\n' + history,
  });
}
function inspect(...args) {
  return compare(load(...args));
}
test('Only explicit order review shortcuts leave the guide', () => {
  for (const input of [
    'order check',
    'OPEN Order Check!',
    'Which orders can I pack?',
    '  match  my orders  ',
  ])
    assert(isOrderCheckShortcut(input), input);
  for (const input of [
    'How do I pay a shop?',
    'order check AM-100',
    'check my orders PIN 9999',
    'show my transfer',
    'check my order',
    'order check\nR-1',
  ])
    assert(!isOrderCheckShortcut(input), input);
});
test('Long codes and excess paste content are rejected in full', () => {
  const ref = 'ABC-'.repeat(6);
  assert.equal(inspect('X,1,' + ref, ref + ',1,posted').held.length, 0);
  assert.throws(() => inspect('X,1,' + ref + 'm', ref + ',1,posted'));
  assert.throws(() => inspect('X,1,R\n' + ' '.repeat(200000) + 'Y,1,R', 'R,1,posted'));
});
test('History export never truncates earlier decisions at the 1,000-row boundary', () => {
  const rows = Array.from({ length: 1000 }, (_, i) => 'R' + i + ',O' + i);
  const ready = (rows) =>
    snapshot(load('X,10,Q', 'Q,10,posted', rows.join('\n')), new Set(['X']), false);
  assert.equal(ready(rows).history, null);
  const shorter = ready(rows.slice(0, -1));
  assert.equal(shorter.history.trim().split('\n').length, 1001);
  assert.ok(shorter.history.endsWith('Q,X\r\n'));
});
test('Equal totals conceal two holds and an unused credit', () => {
  const data = readBatch(sample),
    r = compare(data);
  assert.equal(r.total, 120000);
  assert.equal(r.deposits, 120000);
  assert.equal(r.held.length, 2);
  assert.equal(r.loose.length, 1);
  assert.deepEqual(
    r.held.map((o) => o.id),
    ['AM-105', 'AM-106'],
  );
  assert.equal(r.held[1].hint.ref, 'BK-406');
  assert.deepEqual(readBatch(serialize(data)), data);
  data.orders.at(-1).ref = 'BK-406';
  assert.equal(compare(data).held.length, 0);
  assert.equal(snapshot(data, new Set(), true).released, 0);
});
test('Fils, English digits, Arabic digits and tab-separated input are exact', () => {
  const d = readBatch({
    orders: '\uFEFForder_id\tjod\treference\r\n"x-١"\t"٦٫٧٥٠"\ty-۱',
    credits: 'reference,jod,status\ny-1,6.75,POSTED',
  });
  const r = compare(d);
  assert.equal(r.held.length, 0);
  assert.equal(r.total, 6750);
  assert.equal(money(r.total), '6.750');
  assert.equal(inspect('O,1.001,R', 'R,1,posted').held.length, 1);
  assert.equal(money(1001111), '1,001.111');
});
test('No amount-only matching and no suggestion for competing deposit notes', () => {
  assert.equal(inspect('X,30,', 'Q,30,posted').held[0].hint, null);
  assert.equal(inspect('X,30,', 'Q,30,posted,X\nR,30,posted,X').held[0].hint, null);
  assert.equal(inspect('X,30,A', 'A,30,posted,X\nB,30,posted,X').held.length, 1);
  assert.equal(inspect('X,30,A', 'A,30,posted,B').held.length, 1);
});
test('Posted credits only, incoming direction, unique IDs and references', () => {
  for (const state of ['pending', 'reversed']) {
    const r = inspect('A,9,P', 'P,9,' + state);
    assert.equal(r.deposits, 0);
    assert.equal(r.held.length, 1);
  }
  for (const s of ['failed', 'paid', 'credit', 'debit', ''])
    assert.throws(() => inspect('A,9,P', 'P,9,' + s));
  for (const s of ['A,1,R\nA,1,T', 'A,1,R\na,1,T']) assert.throws(() => inspect(s));
  assert.throws(() => inspect('A,1,R', 'R,1,posted\nr,1,posted'));
  assert.equal(inspect('O,9,A\nM,9,a', 'A,9,posted').held.length, 2);
});
test('Private history blocks reusing either an order or a reference across batches', () => {
  const a = snapshot(load('O,1,P', 'P,1,posted'), new Set(['O']), false);
  for (const [o, p] of [
    ['O', 'N'],
    ['A', 'P'],
    ['A', 'p'],
    ['o', 'N'],
  ]) {
    const d = load(o + ',1,' + p, p + ',1,posted');
    const checked = readBatch({ ...serialize(d), history: a.history });
    assert.equal(compare(checked).held.length, 1);
    const s = snapshot(checked, new Set([o]), false);
    assert.equal(s.released, 0);
    assert.equal(s.history, a.history);
  }
});
test('Only explicit checks can release exact candidates. No bank or amount details in packing output', () => {
  const d = readBatch(sample);
  const published = snapshot(d, new Set(['AM-101', 'AM-105', 'AM-106']), true);
  assert.equal(published.released, 1);
  assert(!/BK-|JOD|18\.500|25\.000|posted/.test(published.packing));
  assert.match(published.packing, /AM-105 \| HOLD/);
  assert.equal(published.history, 'reference,order_id\r\nBK-401,AM-101\r\n');
});
test('Unsupported records are rejected without silently truncating the batch', () => {
  const bad = ['-4', '2e3', '300000000', '0.000', 'NaN', '4.5555', '+12', ' 1 100'];
  for (const n of bad) assert.throws(() => inspect('A,' + n + ',X'));
  for (const id of ['=B1', '0999999999', '@run', '+XY', '-1', '"<img>"', 'A,B', 'A B', 'NO/ID'])
    assert.throws(() => inspect(id + ',1,R'));
  assert.throws(() => readBatch({ ...sample, orders: 'id,jod,number\n1,2,3' }));
  assert.throws(() =>
    inspect(Array.from({ length: 1001 }, (_, i) => 'O' + i + ',1,R' + i).join('\n')),
  );
  assert.throws(() => inspect('A,1,R', 'R,1,posted', 'T,S1\nZ,S1'));
  assert.throws(() => inspect('A,1,R', 'R,1,posted', 'T,S1\nT,S2'));
});
test('A thousand records with three decimals round trip without floating-point rounding', () => {
  const orders = [],
    credits = [];
  for (let i = 0; i < 1000; i++) {
    orders.push('O' + i + ',17.011,R' + i);
    credits.unshift('R' + i + ',17.011,posted,O' + i);
  }
  const b = load(orders.join('\n'), credits.join('\n'));
  assert.equal(compare(b).total, 17011000);
  assert.deepEqual(readBatch(serialize(b)), b);
  const pack = snapshot(b, new Set(b.orders.map((o) => o.id)), false);
  assert.equal(pack.released, 1000);
  assert.equal(compare(readBatch({ ...serialize(b), history: pack.history })).held.length, 1000);
});
test('Exhaustive small batches never qualify an incomplete, shared, previously used or mismatched record', () => {
  let n = 0,
    qualified = 0;
  for (const ref of ['', 'R1', 'R2', 'R3'])
    for (const other of ['', 'R1', 'R2', 'R3'])
      for (const a of ['posted', 'pending', 'reversed'])
        for (const b of ['posted', 'pending', 'reversed'])
          for (const m of ['5', '5.001'])
            for (const first of ['', 'O', 'P'])
              for (const second of ['', 'O', 'P'])
                for (const past of ['', 'R1,T', 'R2,T', 'R4,O']) {
                  const data = load(
                    'O,5,' + ref + '\nP,5,' + other,
                    'R1,' + m + ',' + a + ',' + first + '\nR2,5,' + b + ',' + second,
                    past,
                  );
                  const report = compare(data);
                  const expected =
                    ['R1', 'R2'].includes(ref) &&
                    other !== ref &&
                    (!past || (!past.startsWith(ref + ',') && !past.endsWith(',O'))) &&
                    (ref === 'R1'
                      ? a === 'posted' &&
                        m === '5' &&
                        first !== 'P' &&
                        !(second === 'O' && b === 'posted')
                      : b === 'posted' && second !== 'P' && !(first === 'O' && a === 'posted'));
                  assert.equal(report.rows[0].clear, expected);
                  if (expected) qualified++;
                  const resolved = report.rows.filter((o) => o.clear).map((o) => o.ref);
                  assert.equal(new Set(resolved).size, resolved.length);
                  n++;
                }
  assert.equal(n, 10368);
  assert(qualified > 0);
  console.log(n + ' generated combinations checked.');
});
