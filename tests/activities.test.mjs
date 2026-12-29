import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStudy, fareResult, labels } from '../docs/activities.mjs';
import { page, styles } from '../scripts/page.mjs';

test('Both taxi directions conserve the actual 65 JOD and score all 32 prediction pairs', () => {
  let cases = 0;
  for (const requester of [0, 1]) {
    // The expected balances are determined by who requested, independently of
    // what either player guessed. Leen has paid the fare before this point.
    const actual = requester === 0 ? [49, 16] : [31, 34];
    for (const leen of [31, 40, 49, null])
      for (const zaid of [16, 25, 34, null]) {
        const picks = [leen === null ? null : leen - 40, zaid === null ? null : zaid - 25];
        const result = fareResult(Object.freeze(picks), requester);
        assert.deepEqual(result.balances, actual);
        assert.equal(result.balances[0] + result.balances[1], 65);
        assert.equal(result.changes[0] + result.changes[1], 0);
        const hits = [leen === actual[0], zaid === actual[1]];
        assert.deepEqual(result.matches, hits);
        const total = leen === null || zaid === null ? null : leen + zaid;
        assert.equal(result.predicted, total);
        assert.match(result.math, new RegExp((total ?? 65) + ' JOD'));
        assert.equal(result.title === 'You both got it right.', hits.every(Boolean));
        assert.equal(result.title === 'Follow the 9 JOD.', total === null);
        assert.equal(
          result.title === 'Right total. Wrong direction.',
          total === 65 && leen !== 40 && !hits.some(Boolean),
        );
        if (result.title === 'One of you got it right.')
          assert.equal(hits.filter(Boolean).length, 1);
        if (result.title === 'Both balances changed differently.')
          assert.equal(hits.filter(Boolean).length, 0);
        cases++;
      }
  }
  assert.equal(cases, 32);
});
test('A balanced guess can still put money in the wrong account', () => {
  assert.match(fareResult([9, -9], 1).title, /Wrong direction/);
  const both = fareResult([9, 9], 1);
  assert.equal(both.predicted, 83);
  assert.match(both.math, /18 JOD more/);
  assert.match(fareResult([-9, -9], 1).math, /18 JOD less/);
  for (const [a, b] of [
    [9, 0],
    [0, -9],
  ]) {
    const r = fareResult([a, b], 1);
    assert.deepEqual(r.matches, [false, false]);
    assert.doesNotMatch(r.title, /got it right/);
  }
  for (const picks of [
    null,
    1,
    [],
    [9],
    [9, 9, 9],
    ['9', 9],
    [1, 0],
    [undefined, 0],
    Array(2),
    [NaN, 0],
  ])
    assert.throws(() => fareResult(picks, 0), RangeError);
  for (const i of [null, 2, -1, '0', true]) assert.throws(() => fareResult([9, 0], i), RangeError);
});

test('All 24 shuffle paths allocate each role and label once, in a different order', () => {
  const orders = new Set();
  for (let a = 0; a < 4; a++)
    for (let b = 0; b < 3; b++)
      for (let c = 0; c < 2; c++) {
        const draws = [a / 4, b / 3, c / 2],
          study = createStudy(() => draws.shift());
        const block = [];
        for (let turn = 0; turn < 4; turn++) {
          const { seller, label } = study.begin();
          assert(labels.includes(label));
          block.push((seller ? 'S' : 'B') + labels.indexOf(label));
          assert.equal(study.begin(), null, 'a participant must see a single version');
          study.record('pay');
          assert.equal(study.record('pay'), null, 'a double click cannot add a second result');
        }
        orders.add(block.join(' '));
        assert.deepEqual(block.sort(), ['B0', 'B1', 'S0', 'S1']);
        assert.deepEqual(
          study.rows().map((r) => r.total),
          [1, 1, 1, 1],
        );
        assert.equal(draws.length, 0);
      }
  assert.equal(orders.size, 24);
});
test('Study results belong only to one tab, with no result for incomplete turns', () => {
  const study = createStudy(),
    separate = createStudy();
  const empty = study.csv();
  assert.equal(study.record('pay'), null);
  study.begin();
  study.leave();
  assert.equal(study.record('pay'), null);
  assert.equal(study.csv(), empty);
  study.begin();
  for (const invalid of ['anything', 'approve', null, '__proto__', 1])
    assert.equal(study.record(invalid), null);
  assert.equal(study.csv(), empty);
  study.record('decline');
  assert.notEqual(study.csv(), empty);
  assert.equal(separate.csv(), empty);
  const rows = study.rows();
  rows[0].pay = 300;
  assert.notEqual(study.rows()[0].pay, 300, 'the summary cannot change results');
  study.begin();
  study.reset();
  assert.equal(study.csv(), empty);
  assert.equal(study.record('pay'), null);
});
test('The debrief follows the role and the same outgoing payment in every variation', () => {
  for (const choice of ['pay', 'decline', 'unsure']) {
    const study = createStudy();
    for (let n = 0; n < 4; n++) {
      const { seller } = study.begin();
      const result = study.record(choice);
      assert.equal(result.opening, 140);
      assert.equal(result.closing, choice === 'pay' ? 55 : 140);
      if (choice === 'pay') {
        assert.match(result.title, /paid Rana/);
        assert.match(result.detail, seller ? /collect/ : /intended/);
      } else {
        assert.match(result.detail, seller ? /owes/ : /unpaid/);
        assert.match(result.title, choice === 'decline' ? /declined/ : /paused/);
      }
    }
  }
});
test('Rates include unsure, and exported data contains only the four aggregate rows', () => {
  const study = createStudy();
  assert(study.rows().every((r) => r.percent === '—'));
  for (const choice of ['decline', 'pay', 'unsure'])
    for (let i = 0; i < 4; i++) {
      study.begin();
      study.record(choice);
    }
  assert(study.rows().every((r) => r.percent === '33%' && r.total === 3));
  assert.deepEqual(study.csv().split('\r\n'), [
    'role,button,paid,declined,unsure,total',
    'Seller,Accept request,1,1,1,3',
    'Seller,Pay Rana 85 JOD,1,1,1,3',
    'Buyer,Accept request,1,1,1,3',
    'Buyer,Pay Rana 85 JOD,1,1,1,3',
    '',
  ]);
});

test('The five guide sections share one shell, one set of drawings and complete control labels', async () => {
  const html = await page(),
    css = await styles();
  const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual(
    ids.filter((id, i) => ids.indexOf(id) !== i),
    [],
  );
  for (const key of [
    'practice',
    'orders-view',
    'orders-template',
    'fare',
    'study-view',
    'guide',
    'taxi-car',
    'camera-icon',
    'camera-print',
    'study-clear',
    'study-export',
    'fare-start',
    'story-heading',
    'answer',
  ])
    assert(ids.includes(key), key);
  for (const hash of ['practice-sale', 'order-check', 'split-the-fare', 'study', 'questions'])
    assert(html.includes('href="#' + hash + '"'));
  assert(!html.includes('<iframe'));
  for (const match of html.matchAll(
    /(?:aria-labelledby|aria-controls|aria-describedby|for)="([^"]+)"/g,
  )) {
    for (const id of match[1].split(' ')) assert(ids.includes(id), id + ' must have an element');
  }
  for (const match of html.matchAll(/<use[^>]*href="#([^"]+)"/g))
    assert(ids.includes(match[1]), match[1]);
  for (const selector of ['.activity-intro', '#fare-options', '#study-tables', '.scene-bar'])
    assert(css.includes(selector), selector);
});
