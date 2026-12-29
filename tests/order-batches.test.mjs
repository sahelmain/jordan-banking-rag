import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readBatch, compare, snapshot } from '../docs/order-check/check.mjs';

const trialFile = (name) =>
  readFileSync(new URL('./order-batches/' + name + '.csv', import.meta.url), 'utf8');
const key = trialFile('Organizer-only')
  .trim()
  .split(/\r?\n/)
  .slice(1)
  .map((row) => row.split(','));
for (const group of ['A', 'B']) {
  test('Seller trial ' + group + ' agrees with the organizer key and packing list', () => {
    const batch = readBatch(
      Object.fromEntries(
        ['orders', 'credits', 'history'].map((list) => [
          list,
          trialFile('Batch-' + group + '/' + list),
        ]),
      ),
    );
    const expected = new Map(
      key.filter(([label]) => label === group).map(([, id, value]) => [id, value]),
    );
    const report = compare(batch);
    assert.equal(expected.size, 12);
    assert.equal(report.rows.length, 12);
    assert.equal(report.held.length, 6);
    const initial = snapshot(batch, new Set(), false);
    assert.equal(initial.released, 0);
    const checked = new Set(report.rows.filter((row) => row.clear).map((row) => row.id));
    const result = snapshot(batch, checked, false);
    assert.equal(result.released, 6);
    const lines = new Set(result.packing.split('\n'));
    for (const row of report.rows) {
      assert.equal(expected.get(row.id), row.clear ? 'CHECKABLE' : 'HOLD', row.id);
      assert.ok(lines.has(row.id + ' | ' + (row.clear ? 'CHECKED' : 'HOLD')), row.id);
    }
    assert.ok(!/JOD|posted|pending|reversed|F-|L-/.test(result.packing));
    const replay = readBatch({
      orders: trialFile('Batch-' + group + '/orders'),
      credits: trialFile('Batch-' + group + '/credits'),
      history: result.history,
    });
    assert.equal(compare(replay).held.length, 12);
  });
}
