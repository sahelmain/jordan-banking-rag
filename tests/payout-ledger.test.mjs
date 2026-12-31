import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  blankLedger,
  readRecord,
  columns,
  field,
  checkLedger,
  days,
  shift,
  localDay,
  validDate,
  saveBook,
  restoreBook,
  toCSV,
  applyRows,
  rowCount,
  maxRows,
} from '../docs/payout/records.mjs';
import {
  reconcile,
  requestText,
  forecast,
  compareCouriers,
  possibleParcels,
  sum,
} from '../docs/payout/ledger.mjs';
import { scenario } from '../docs/payout/walkthrough.mjs';
import { example } from '../docs/payout/sample.mjs';
const today = '2026-12-31',
  date = (i) => shift(today, i);
const delivery = (parcel = 'PK-21', rest = {}) => ({
  courier: 'Atlas',
  parcel,
  zone: 'Amman',
  delivered: date(-2),
  due: today,
  gross: 19500,
  fee: 1500,
  outcome: 'delivered',
  ...rest,
});
const line = (r, ref = 'AT-701') => ({
  courier: r.courier,
  parcel: r.parcel,
  ref,
  gross: r.gross,
  fee: r.fee,
});
const credit = (ref = 'AT-701', amount = 18000, rest = {}) => ({
  courier: 'Atlas',
  ref,
  amount,
  date: today,
  status: 'posted',
  ...rest,
});
function pair() {
  const deliveries = [delivery(), delivery('PK-22', { gross: 13000, fee: 1000 })];
  return {
    ...blankLedger(),
    deliveries,
    statements: deliveries.map((r) => line(r)),
    credits: [credit('AT-701', 30000)],
  };
}
const report = (b) => reconcile(checkLedger(b), today);
test('Day boundaries use Amman even when the browser is elsewhere', () => {
  assert.equal(localDay(new Date('2026-12-31T20:59:59Z')), today);
  assert.equal(localDay(new Date('2026-12-31T21:00:00Z')), '2027-01-01');
  assert.equal(shift('2024-02-28', 1), '2024-02-29');
  assert.equal(days('2024-03-01', '2024-02-28'), 2);
  assert.equal(validDate('٢٠٢٨-٠٢-٢٩'), '2028-02-29');
  for (const bad of [
    '2026-02-29',
    '2026-11-31',
    '2026-10-00',
    '1/2/2027',
    '2026-13-01',
    '2026-01-03Z',
    '2001',
  ])
    assert.throws(() => validDate(bad));
});
test('Money stays exact to the fils in both scripts', () => {
  assert.equal(field('fee', '٠٫٠٠١ د.أ'), 1);
  assert.equal(field('gross', 'JD ۳۲٫۰۱۹'), 32019);
  assert.equal(field('amount', '999999.999'), 999999999);
  assert.equal(field('fee', '0'), 0);
  for (const bad of [
    '0',
    '-3',
    '١٫٢٥٠٠',
    '1e3',
    '1000000',
    '12,12',
    '29.1 USD',
    'NaN',
    '٤٤٬٢٢٢',
    '1.1.1',
    ' 1 2 ',
    9,
    [],
    {},
  ])
    assert.throws(() => field('amount', bad));
});
test('Masked IDs, no formulas, hidden characters, overly long or account-like identifiers', () => {
  assert.equal(field('ref', 'test-١٢٣'), 'TEST-123');
  assert.equal(field('courier', 'شركة الشحن'), 'شركة الشحن');
  assert.equal(field('status', 'معلقة'), 'pending');
  for (const bad of [
    '=C2',
    '-3+4',
    '@sum(A1)',
    '+962000000000',
    'x<svg>',
    'abc"',
    'A,1',
    '123456789',
    'B'.repeat(25),
    'Q\u200d9',
    'X\u202e1',
    'P\nA',
  ])
    assert.throws(() => field('parcel', bad));
  for (const bad of ['=SUM()', '<b>x</b>', 'X-1234567', '123', 'a\tb', 'في،البيت'])
    assert.throws(() => field('zone', bad));
  for (const bad of ['completed?', 'paid', 'ok', 'constructor', 'toString', '__proto__', 'debit'])
    assert.throws(() => field('status', bad));
});
test('Input rejects nonpositive net, impossible schedules and uncollected COD amounts', () => {
  const d = {
    courier: 'Test',
    parcel: 'A-1',
    zone: 'Irbid',
    delivered: date(-1),
    due: today,
    gross: '13',
    fee: '1.100',
    outcome: 'delivered',
  };
  const row = readRecord('deliveries', d);
  assert.equal(row.fee, 1100);
  for (const bad of [
    { gross: '0' },
    { fee: '13' },
    { fee: '19' },
    { due: date(-2) },
    { outcome: 'failed' },
    { outcome: 'returned', gross: '0' },
    { outcome: 'refused' },
  ])
    assert.throws(() => readRecord('deliveries', { ...d, ...bad }));
  assert.equal(
    readRecord('deliveries', { ...d, outcome: 'مرتجع', gross: '0', fee: '0' }).outcome,
    'returned',
  );
});
test('Strict, versioned ledger export and restore only permit the defined fields', () => {
  const book = example(today),
    doc = saveBook(book, true);
  assert.deepEqual(restoreBook(doc), { book, demo: true });
  assert.equal(restoreBook(saveBook(pair(), false)).demo, false);
  assert(!/rawText|fileName|sourceText|documentData|reader-file/.test(doc));
  for (const text of [
    null,
    '',
    '{}',
    '[]',
    '{',
    doc.replace('payouts / 1', 'payouts / 2'),
    doc.replace('"fictional": true', '"fictional": 2'),
    'x'.repeat(3000001),
    doc.replace('"records":', '"other":0,"records":'),
  ])
    assert.throws(() => restoreBook(text));
  for (const mutate of [
    (b) => delete b.credits,
    (b) => (b.private = []),
    (b) => (b.credits[0].phone = 'test'),
    (b) => (b.credits[0].amount = '30'),
    (b) => (b.statements[0].fee = 4.5),
    (b) => (b.promises = null),
    (b) => (b.deliveries[0].zone = '<script>'),
    (b) => (b.credits[0].status = 'POSTED'),
    (b) => (b.credits[0].ref = 'at-701'),
    (b) => b.deliveries.push(null),
  ]) {
    const obj = JSON.parse(doc);
    mutate(obj.records);
    assert.throws(() => restoreBook(JSON.stringify(obj)));
  }
});
test('Append and replace are atomic, bounded and fully revalidated', () => {
  const a = pair(),
    before = JSON.stringify(a);
  const result = applyRows(a, 'credits', [credit('CU-809')]);
  assert.equal(rowCount(result), rowCount(a) + 1);
  assert.equal(applyRows(result, 'credits', [credit()], 'replace').credits.length, 1);
  for (const args of [
    ['credits', []],
    ['unknown', [credit()]],
    ['deliveries', [delivery(), delivery('BAD', { fee: -1 })]],
    ['credits', [credit()], 'override'],
    ['credits', Array(maxRows).fill(credit())],
  ])
    assert.throws(() => applyRows(a, ...args));
  assert.equal(JSON.stringify(a), before);
  for (const kind of Object.keys(columns))
    assert.equal(toCSV(kind, a[kind]).split('\r\n')[0], columns[kind].join(','));
});
test('One posted transfer clears a batch only once, down to a single fils', () => {
  const book = pair(),
    r = report(book);
  assert.equal(r.payouts.get('AT-701').expected, 30000);
  assert.deepEqual(
    r.rows.map((i) => i.state),
    ['matched', 'matched'],
  );
  assert.deepEqual(r.totals, {
    expected: 30000,
    matched: 30000,
    open: 0,
    unallocated: 0,
    held: 0,
    late: 0,
    pending: 0,
  });
  for (const adjustment of [1, -1]) {
    const b = pair();
    b.credits[0].amount += adjustment;
    const v = report(b);
    assert.equal(v.totals.matched, 0);
    assert.equal(v.totals.held, 30000);
    assert.equal(v.totals.unallocated, 30000 + adjustment);
    assert.equal(v.issues.find((i) => i.type === 'amount').impact, -adjustment);
  }
});
const conflicts = [
  ['a duplicate credit', 'duplicate', (b) => b.credits.push({ ...b.credits[0] })],
  ['a second courier on the same credit', 'duplicate', (b) => (b.credits[0].courier = 'Other')],
  [
    'a reused payout ref across couriers',
    'duplicate',
    (b) => {
      b.deliveries[1].courier = 'Other';
      b.statements[1].courier = 'Other';
    },
  ],
  ['a repeated parcel', 'duplicate', (b) => b.deliveries.push({ ...b.deliveries[1] })],
  ['a repeated statement line', 'duplicate', (b) => b.statements.push({ ...b.statements[0] })],
  [
    'one parcel in multiple payout references',
    'duplicate',
    (b) => {
      b.statements.push(line(b.deliveries[0], 'P2'));
      b.credits.push(credit('P2'));
    },
  ],
  ['a missing delivery', 'parcel', (b) => b.deliveries.pop()],
  [
    'a returned attempt',
    'parcel',
    (b) => Object.assign(b.deliveries[0], { outcome: 'returned', gross: 0, fee: 0 }),
  ],
  [
    'a changed fee',
    'fee',
    (b) => {
      b.statements[0].fee += 500;
      b.credits[0].amount -= 500;
    },
  ],
  [
    'a changed collection',
    'gross',
    (b) => {
      b.statements[1].gross -= 100;
      b.credits[0].amount -= 100;
    },
  ],
  [
    'a fee and collection discrepancy cancelling each other',
    'gross',
    (b) => {
      b.statements[0].gross += 200;
      b.statements[0].fee += 200;
    },
  ],
  [
    'a future attempt',
    'date',
    (b) => Object.assign(b.deliveries[0], { delivered: date(1), due: date(1) }),
  ],
  ['a future credit', 'date', (b) => (b.credits[0].date = date(1))],
  ['a credit earlier than delivery', 'date', (b) => (b.credits[0].date = date(-3))],
  ['a reversal', 'reversed', (b) => (b.credits[0].status = 'reversed')],
  [
    'an earlier promise',
    'promise',
    (b) => b.promises.push({ courier: 'Atlas', parcel: 'PK-21', promised: date(-1) }),
  ],
  [
    'two active promises',
    'promise',
    (b) =>
      b.promises.push(
        ...[1, 2].map((n) => ({ courier: 'Atlas', parcel: 'PK-21', promised: date(n) })),
      ),
  ],
];
for (const [name, type, change] of conflicts)
  test('No partial clearance for ' + name, () => {
    const b = pair();
    change(b);
    const r = report(b);
    assert.equal(r.totals.matched, 0);
    assert(r.issues.some((i) => i.type === type));
    assert(!r.rows.some((d) => d.state === 'matched'));
    if (name === 'a repeated statement line') assert(!r.issues.some((i) => i.type === 'amount'));
  });
test('Distinct couriers may reuse a parcel ID if their references differ', () => {
  const b = pair();
  b.deliveries.push(delivery('PK-21', { courier: 'Other' }));
  b.statements.push(line(b.deliveries[2], 'P-2'));
  b.credits.push(credit('P-2', 18000, { courier: 'OTHER' }));
  const r = report(b);
  assert.equal(r.totals.matched, 48000);
  assert.equal(r.rows.length, 3);
});
test('Pending amounts remain open through due dates and cannot be counted as received', () => {
  const b = pair();
  b.credits[0].status = 'pending';
  const r = report(b);
  assert.equal(r.totals.pending, 30000);
  assert.equal(r.totals.matched, 0);
  assert.equal(r.totals.open, 30000);
  const next = reconcile(b, date(1));
  assert.equal(next.totals.late, 30000);
  assert.equal(next.issues.filter((i) => i.type === 'late').length, 2);
  b.credits[0].status = 'posted';
  assert.equal(reconcile(b, date(1)).totals.open, 0);
});
test('Carried amounts keep the original due date and become overdue until cleared', () => {
  const b = pair();
  b.credits = [];
  b.promises.push({ courier: 'Atlas', parcel: 'PK-21', promised: date(3) });
  const r = report(b);
  assert.equal(r.rows[0].originalDue, today);
  assert.equal(r.rows[0].due, date(3));
  assert.equal(r.rows[0].state, 'promised');
  assert.equal(reconcile(b, date(3)).rows[0].state, 'today');
  const unpaid = reconcile(b, date(4));
  assert.equal(unpaid.totals.late, 30000);
  assert(unpaid.issues.some((i) => i.title === 'Promised payment overdue'));
  b.credits = [credit('AT-701', 30000, { date: date(4) })];
  assert.equal(reconcile(b, date(4)).totals.matched, 30000);
});
test('One unique combination without a statement is a lead only. Keep it out of the estimate.', () => {
  const b = pair();
  b.statements = [];
  b.deliveries.push(delivery('PK-23', { due: date(1) }));
  const r = report(b),
    before = JSON.stringify(r.rows);
  const c = possibleParcels(r, 'AT-701');
  assert.equal(c.count, 1);
  assert.deepEqual(c.examples, [['PK-21', 'PK-22']]);
  assert.equal(r.totals.matched, 0);
  assert.equal(forecast(r).estimate, 0);
  assert.equal(forecast(r).excluded.review, 48000);
  assert.equal(JSON.stringify(r.rows), before);
  assert.equal(possibleParcels(report(pair()), 'AT-701'), null);
  for (const status of ['pending', 'reversed']) {
    b.credits[0].status = status;
    assert.equal(possibleParcels(report(b), 'AT-701'), null);
  }
});
test('Unlisted credit search is bounded, date-aware and courier-specific', () => {
  const b = pair();
  b.statements = [];
  b.credits[0].amount = 18000;
  b.deliveries.push(
    delivery('PK-23', { courier: 'Other' }),
    delivery('PK-24', { delivered: today, due: date(1) }),
  );
  const r = report(b);
  assert.deepEqual(possibleParcels(r, 'AT-701').always, ['PK-21']);
  for (let i = 0; i < 17; i++) b.deliveries.push(delivery('X' + i));
  const result = possibleParcels(report(b), 'AT-701');
  assert.equal(result.limit, true);
  assert.equal(result.eligible, 19);
  assert.equal(result.examples, undefined);
  b.credits.push(credit());
  assert.equal(possibleParcels(report(b), 'AT-701'), null);
});
test('Walkthrough and tracker reconcile the same two-day story, including every carry and alternative', () => {
  for (const carry of ['AM-103', 'AM-104', 'AM-105'])
    for (const stage of [0, 1, 2, 3])
      for (const option of ['short', 'pending', 'all']) {
        const s = scenario(stage, carry, option);
        const r = report(example(today, s)),
          six = r.rows.filter((d) => d.parcel.startsWith('AM-'));
        assert.equal(six.length, 6);
        assert.equal(
          sum(six, (d) => d.net),
          111000,
        );
        assert.equal(
          sum(
            six.filter((d) => d.state === 'matched'),
            (d) => d.net,
          ),
          stage === 0 ? 0 : s.toDate,
        );
        if (!stage) assert.equal(possibleParcels(r, 'P-081').count, 3);
        if (stage === 2 && option === 'short')
          assert.equal(six.find((d) => d.parcel === carry).state, 'today');
      }
});
test('Draft uses only the chosen references and no raw fields or amounts', () => {
  const i = { type: 'fee', parcel: 'AM-104', ref: 'P-082', courier: 'DoNotInclude', net: 8888 };
  for (const ar of [true, false]) {
    const text = requestText(i, ar);
    assert(text.includes('AM-104') && text.includes('P-082'));
    assert(!/8888|DoNotInclude/.test(text));
  }
});
