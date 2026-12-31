import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { kinds, columns, toCSV, readRecord, blankLedger } from '../docs/payout/records.mjs';
import { pageText, readDocument } from '../docs/payout/documents.mjs';
import { checkCandidate, readText, heading } from '../docs/payout/reader.mjs';
import { example, samples } from '../docs/payout/sample.mjs';
import { reconcile } from '../docs/payout/ledger.mjs';
import { fields, escape } from '../docs/payout/ui.mjs';
const day = '2026-12-31',
  demo = samples(day);
const rows = (kind, text) =>
  readText(kind, text).found.map((c) => {
    const result = checkCandidate(kind, c);
    assert(!result.error, result.error);
    return result.row;
  });
for (const kind of kinds) {
  test('English and Arabic examples lead to the same checked amounts for ' + kind, () => {
    const [en, ar] = demo[kind].map((t) => rows(kind, t));
    if (kind === 'deliveries')
      for (const d of ar) {
        assert.equal(d.zone, 'عمان');
        d.zone = 'Amman';
      }
    assert.deepEqual(ar, en);
    assert.equal(readText(kind, demo[kind][1]).omitted.length, 0);
  });
  test('CSV with a header round-trips all fictional ' + kind, () => {
    const records = example(day)[kind],
      csv = toCSV(kind, records);
    for (const sep of [',', '\t', ';', '|', '،'])
      assert.deepEqual(rows(kind, '\ufeff' + csv.replaceAll(',', sep)), records);
  });
}
test('Reader accepts the four example files together with an explicit JD unit and a changed due date', async () => {
  const book = blankLedger();
  const values = async (path) =>
    readFile(new URL('./payout-records/' + path, import.meta.url), 'utf8');
  book.deliveries = rows('deliveries', await values('deliveries.csv'));
  book.statements = rows('statements', demo.statements[1]);
  book.credits = rows('credits', demo.credits[0]);
  book.promises = rows('promises', await values('promise-ar.txt'));
  const r = reconcile(book, day);
  assert.equal(r.totals.matched, 18000);
  assert.equal(r.totals.open, 29000);
  assert.deepEqual(
    r.rows.map((d) => d.state),
    ['matched', 'promised'],
  );
  assert.equal(r.issues.length, 0);
});
test('Exact, abbreviated and misspelled bilingual headings are distinguished from uncertain fields', () => {
  for (const [caption, key] of [
    ['COD (JD)', 'gross'],
    ['أجرة التوصيل', 'fee'],
    ['Payout ref', 'ref'],
    ['رقم الطرد', 'parcel'],
    ['delivery company', 'courier'],
  ])
    assert.deepEqual(heading(caption, 'statements'), { key, inferred: false });
  for (const [caption, key] of [
    ['collectd', 'gross'],
    ['delevery fee', 'fee'],
    ['payout refernce', 'ref'],
    ['رسوم التوصبل', 'fee'],
    ['parcle ID', 'parcel'],
  ])
    assert.deepEqual(heading(caption, 'statements'), { key, inferred: true });
  for (const s of [
    'Phone',
    'amount due',
    'name',
    'price',
    'Customer note',
    'shipping',
    'bank',
    'total',
    'service',
    'Ref 0123',
    'A'.repeat(56),
    'delivery date',
    '__proto__',
    '',
  ])
    assert.equal(heading(s, 'statements'), null);
  const parsed = readText(
    'statements',
    'courier,parcle ID,payout refernce,collectd,delevery fee\nAtlas,PK-21,AT-701,19.5,1.5',
  );
  assert.equal(parsed.inferred.length, 4);
  assert.equal(checkCandidate('statements', parsed.found[0]).row.gross, 19500);
});
test('Arabic statuses and dates are visible in editable HTML controls', () => {
  const credit = fields('credits', { status: 'مكتمل', date: '٢٠٢٦-١٢-٣١' }, 'intake');
  assert.match(credit, /value="posted" selected/);
  assert.match(credit, /value="2026-12-31"/);
  const delivery = fields('deliveries', { outcome: 'تم التسليم' });
  assert.match(delivery, /value="delivered" selected/);
  const wrong = fields('credits', { status: 'unconfirmed' });
  assert.doesNotMatch(wrong, /value="posted" selected/);
  assert(!fields('deliveries', { zone: '"><img onerror="X">' }).includes('<img'));
  assert.equal(escape('<\'&\\">'), '&lt;&#39;&amp;\\&quot;&gt;');
});
test('A transfer header can span multiple parcels. Unknown text stays visible for review.', () => {
  const raw =
    'FOR REVIEW\nCourier: Atlas\nRef: R-123\nParcel: A1 | Gross: 18.11 | Fee: 1\nParcel: A2 | Gross: 22 | Fee: 1.001\nadjustments to be checked';
  const r = readText('statements', raw);
  assert.equal(r.found.length, 2);
  assert.equal(r.found[1].values.ref, 'R-123');
  assert.equal(r.found[1].lastLine, 5);
  assert.equal(r.omitted.length, 2);
  assert.deepEqual(
    rows('statements', raw).map((d) => d.fee),
    [1000, 1001],
  );
  const noRef = readText('statements', raw + '\nCourier: Two\nParcel: A3 | Gross: 11 | Fee: 1');
  assert.match(checkCandidate('statements', noRef.found[2]).error, /Payout ref/);
});
test('Keep printed net as a cross-check. Never alter gross or fees to make it balance.', () => {
  const candidate = readText('statements', demo.statements[0].replace('18 JD', '18.001 JD'))
    .found[0];
  assert.match(checkCandidate('statements', candidate).error, /printed net/);
  assert.equal(candidate.values.gross, '19.500 JD');
  candidate.values.net = '18.000 JD';
  assert.equal(checkCandidate('statements', candidate).row.fee, 1500);
  delete candidate.values.gross;
  assert.match(checkCandidate('statements', candidate).error, /Collected/);
});
test('Reject misaligned tables, unsupported columns, units and malformed inputs', () => {
  const table = 'courier,ref,parcel,gross,fee\nAtlas,P1,A1,18,2';
  for (const bad of [
    table.replace('fee', 'gross'),
    table.replace('fee', 'description'),
    table.replace(',18,', ',"1,000",'),
    table.replace('gross', 'gross (USD)'),
    table + '\nAtlas,P2,A3,17',
    table.replace('18', '€18'),
    table.replace('18', '18 ريال'),
    table.replace('18', '18 GBP'),
    'Currency: AED\n' + table,
    '',
    'not a statement',
    'a'.repeat(160001),
    'x\n'.repeat(3700),
    'x'.repeat(2001),
    table + '\nAtlas,P1,A1,8,2'.repeat(800),
  ])
    assert.throws(() => readText('statements', bad));
  assert.throws(() => readText('unknown', table));
  const missing = readText('statements', table.replace(',18,', ',,'));
  assert.match(checkCandidate('statements', missing.found[0]).error, /Collected/);
  assert.deepEqual(
    rows('statements', table.replace(/Atlas/, '"Atlas"').replace('18', '"18"'))[0].fee,
    2000,
  );
});
test('Preserve column order and visual PDF lines, including Arabic labels', () => {
  const span = (str, x, y, w = 10, dir = 'ltr') => ({
    str,
    transform: [1, 0, 0, 1, x, y],
    height: 10,
    width: w,
    dir,
  });
  assert.equal(
    pageText([
      span('A1', 0, 20),
      span('Fee', 90, 40),
      span('2', 90, 21),
      span('Parcel', 0, 40),
      { str: '' },
    ]),
    'Parcel\tFee\nA1\t2',
  );
  assert.equal(
    pageText([span('١٨', 0, 10, 12), span(':', 14, 10, 3), span('المبلغ', 19, 10, 50, 'rtl')]),
    'المبلغ: ١٨',
  );
  assert.equal(
    pageText([span('AC', 1, 30), span('CT', 11, 30), span('name', 24, 30)]),
    'ACCT name',
  );
});
test('UTF-8 decoder accepts text and reports unsupported or oversized files before processing', async () => {
  const file = (input, name = 'sample.csv') => new File([input], name);
  const out = await readDocument(file(demo.deliveries[1]));
  assert.equal(out.method, 'UTF-8 text');
  assert.equal(out.text, demo.deliveries[1]);
  for (const f of [
    file('x', 'a.exe'),
    file(new Uint8Array([0xff, 0xc0])),
    file('x\0y'),
    file(''),
    file('x'.repeat(160001)),
    file('x'.repeat(521000)),
    { name: 'x.png', size: 8 * 1024 * 1024 + 1 },
  ])
    await assert.rejects(readDocument(f));
  await assert.rejects(readDocument(file('hello'), { signal: AbortSignal.abort() }), /cancelled/);
});
test('A pasted row is still subject to the normal ledger validation', () => {
  for (const vals of [
    'Atlas,P1,Q4,20,-1',
    'Atlas,P1,Q4,20,20',
    'Atlas,P1,Q4,20,0.0001',
    'Atlas,=1+1,Q4,20,2',
    'Atlas,,Q4,20,2',
    'Atlas,P1,1234567890,20,2',
  ]) {
    const parsed = readText('statements', columns.statements.join(',') + '\n' + vals).found[0];
    assert.throws(() => readRecord('statements', parsed.values));
    assert(checkCandidate('statements', parsed).error);
  }
});
