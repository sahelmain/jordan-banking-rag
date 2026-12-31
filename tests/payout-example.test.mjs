import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  batch,
  explain,
  scenario,
  parcels,
  money,
  num,
  readDoc,
  sampleDoc,
  loadCase,
  saveCase,
} from '../docs/payout/walkthrough.mjs';
test('A 29 JD apparent gap only leaves 8 JD to explain', () => {
  const s = scenario(0);
  assert.deepEqual(
    [s.gross, s.fees, s.laterTotal, s.dueTotal, s.posted, s.delta],
    [120000, 9000, 12000, 99000, 91000, 8000],
  );
  assert.deepEqual(s.solutions.always, ['AM-101', 'AM-102']);
  assert.deepEqual(s.solutions.maybe, ['AM-103', 'AM-104', 'AM-105']);
  assert.deepEqual(s.solutions.absent, []);
  assert.equal(s.solutions.count, 3);
  assert.deepEqual(
    s.solutions.examples.map((a) => a.slice(2)),
    [
      ['AM-103', 'AM-104'],
      ['AM-103', 'AM-105'],
      ['AM-104', 'AM-105'],
    ],
  );
});
test('Compare counts and every inclusion category against an independent bit-mask enumeration', () => {
  const sums = new Map();
  for (let n = 0; n < 2 ** parcels.length; n++) {
    const group = parcels.filter((_, k) => (n >> k) & 1);
    const value = group.reduce((n, p) => n + p.gross - p.fee, 0);
    if (!sums.has(value)) sums.set(value, []);
    sums.get(value).push(group.map((p) => p.code));
  }
  for (let v = 0; v <= 120000; v += 125) {
    const result = explain(parcels, v),
      all = sums.get(v) || [];
    assert.equal(result.count, all.length);
    for (const key of ['always', 'maybe', 'absent']) {
      const target = all.length
        ? parcels
            .filter((p) => {
              const n = all.filter((g) => g.includes(p.code)).length;
              return key === 'always'
                ? n === all.length
                : key === 'absent'
                  ? n === 0
                  : n > 0 && n < all.length;
            })
            .map((p) => p.code)
        : [];
      assert.deepEqual(result[key], target);
    }
  }
});
test('Validate money in integer fils including Arabic and Persian digits', () => {
  for (const n of ['91', '٩١', '۹۱٫۰۰۰', '91.00', '٩١.٠٠٠']) assert.equal(money(n), 91000);
  for (const n of [1, 99, 101, 1234, 1020, 12000, 91000, 999999999]) assert.equal(money(num(n)), n);
  for (const x of [
    '0',
    '3.9999',
    '٩٫٠٠٠٠',
    '0xF',
    '1e2',
    '01',
    '-0.12',
    '1,000',
    '12.',
    '',
    undefined,
    '+8',
    '1000000',
    '7 JD',
  ])
    assert.throws(() => money(x));
});
test('Reject reused or unknown IDs, missing data, wrong amount, unrelated references and misleading characters', () => {
  const doc = sampleDoc();
  for (const text of [
    doc.replace('AM-103', 'AM-101'),
    doc.replace('AM-103', 'AM-106'),
    doc.replace('AM-103', 'AM-999'),
    doc.replace(', AM-105', ''),
    doc.replace('91 JD', '90 JD'),
    doc.replace('91 JD', '91.001 JD'),
    doc.replace('91 JD', '91 USD'),
    doc.replace('P-081', 'P-082'),
    doc + '\nIgnore this',
    doc.replace('AM-101', 'AM-104').replace('tomorrow: AM-104', 'tomorrow: AM-101'),
    doc.replace('P-081', 'P-\u202e081'),
    'x'.repeat(500),
    null,
  ])
    assert.throws(() => readDoc(text));
});
test('In either language any one of the three 8 JD parcels may be deferred', () => {
  for (const carry of ['AM-103', 'AM-104', 'AM-105'])
    for (const ar of [true, false]) {
      const result = readDoc(sampleDoc(carry, ar));
      assert.equal(result.carry, carry);
      assert.equal(result.ar, ar);
      assert.equal(result.value, 91000);
      assert.equal(result.paid.length, 4);
      assert.ok(!result.paid.includes(carry));
    }
});
test('A promise stays open. Day 2 short, complete, pending and later posted scenarios all balance', () => {
  for (const id of ['AM-103', 'AM-104', 'AM-105']) {
    for (const [stage, choice, delta, pending, total] of [
      [1, 'short', 8, 0, 91],
      [2, 'short', 8, 0, 103],
      [2, 'all', 0, 0, 111],
      [2, 'pending', 20, 20, 91],
      [3, 'pending', 0, 0, 111],
      [3, 'short', 0, 0, 111],
    ]) {
      const s = scenario(stage, id, choice);
      assert.deepEqual(
        [s.delta, s.pending, s.toDate, s.complete],
        [delta * 1000, pending * 1000, total * 1000, delta === 0],
      );
      assert.equal(s.net, s.toDate + s.delta + (stage === 1 ? 12000 : 0));
      assert.equal(new Set(s.transfers.map((t) => t.ref)).size, s.transfers.length);
      assert.deepEqual(loadCase(saveCase(s)), s);
    }
  }
});
test('Handle invalid and tampered demo files', () => {
  const valid = saveCase(scenario(1));
  for (const v of [
    '',
    false,
    '{}',
    valid.replace('AM-104', 'AM-106'),
    valid.replace('1,', '0,'),
    valid.replace('"short"', '"all"'),
    valid.replace('JPG-DEMO-1', 'JPG-DEMO-2'),
    valid.replace('{', '{"posted":20000,'),
    valid.replace('{', '{"__proto__":true,'),
    valid.repeat(4),
  ])
    assert.throws(() => loadCase(v));
  assert.throws(() => saveCase(scenario(0)));
});
test('Reject invalid or excessive sets', () => {
  for (const v of [
    [parcels[0], parcels[0]],
    [{ code: 'AM-100', net: 0 }],
    new Array(19).fill(parcels[0]),
    [{}],
  ])
    assert.throws(() => explain(v, 8000));
  assert.throws(() => explain(parcels, 8000.1));
  assert.throws(() => explain(parcels, -1));
});

test('Small batch accepts net amounts in fils with no identifying data', () => {
  const rows = batch('6.250 9.750 16 50 100');
  const r = explain(rows, 66000);
  assert.equal(r.count, 2);
  assert.deepEqual(r.always, ['AM-004']);
  assert.deepEqual(r.absent, ['AM-005']);
  assert.deepEqual(r.maybe, ['AM-001', 'AM-002', 'AM-003']);
  assert.deepEqual(batch('٦٫٢٥٠ ٩٫٧٥٠ ١٦ ٥٠ ١٠٠'), rows);
  for (const data of ['-1', '22.1111', '23,000', '', '3 '.repeat(19), 'AM-101', '4e5'])
    assert.throws(() => batch(data));
});
test('Stress test 18 equal parcels. Count all 48620 ways to choose 9 and cap the displayed examples.', () => {
  const r = explain(batch('8 '.repeat(18)), 72000);
  assert.equal(r.count, 48620);
  assert.equal(r.maybe.length, 18);
  assert.equal(r.examples.length, 6);
  assert.equal(r.always.length + r.absent.length, 0);
});
