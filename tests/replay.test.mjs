import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { atPace, report, replay, startScene, stories, describeEnding } from '../docs/replay.mjs';
import { storyLinks } from '../docs/practice.mjs';
import { createSearch } from '../docs/search.mjs';

const notes = JSON.parse(readFileSync(new URL('../docs/knowledge.json', import.meta.url)));
const search = createSearch(notes);
const amounts = Array.from({ length: 24 }, (_, i) => (i + 1) * 5);

test('Scenarios have distinct public links and approved starting notes', async () => {
  assert.equal(storyLinks.size, 3);
  for (const story of stories) {
    assert.equal(storyLinks.get('#practice-' + story.id), story.id);
    const note = notes.find((n) => n.id === story.note);
    assert.equal((await search(note.queries[0])).sources[0].id, story.note);
    assert.equal(replay(startScene(story.id)).story, story);
  }
});

function run(state) {
  const copy = structuredClone(state);
  const result = replay(state);
  assert.deepEqual(state, copy);
  assert.deepEqual(result, replay(state));
  const { balances, entries, change, current } = result;
  assert.equal(balances[0] + balances[1], 360);
  assert.equal(change[0] + change[1], 0);
  assert(balances.every((v) => v >= 0 && Number.isSafeInteger(v)));
  let mine = 140;
  for (const e of entries) {
    assert.notEqual(e.from, e.to);
    mine += e.from === 0 ? -e.amount : e.amount;
    if (e.reference !== null) {
      const parent = entries.find((other) => other.id === e.reference);
      assert(parent && parent.id < e.id);
      assert.equal(parent.from, e.to);
      assert.equal(parent.to, e.from);
      assert.equal(parent.amount, e.amount);
    }
  }
  assert.equal(mine, balances[0]);
  if (current) assert.equal(change[0], current.from === 0 ? -current.amount : current.amount);
  else assert.deepEqual(change, [0, 0]);
  return result;
}

test('A request does not move money. Accepting always pays the requester, even if the user expected a credit', () => {
  for (const amount of amounts)
    for (const buying of [false, true]) {
      const state = { ...startScene('sale'), amount, buying };
      assert.deepEqual(run(state).balances, [140, 220]);
      for (const action of ['accept', 'decline']) {
        const finished = { ...state, action, step: 2 };
        const { entries, balances } = run(finished);
        assert.equal(entries.length, action === 'accept' ? 1 : 0);
        assert.deepEqual(balances, action === 'accept' ? [140 - amount, 220 + amount] : [140, 220]);
        if (action === 'accept')
          assert.match(describeEnding(finished).title, buying ? /paid Rana/ : /paid the buyer/);
        for (const step of [0, 1, 0, 1])
          assert.deepEqual(run({ ...finished, step }).balances, [140, 220]);
        assert.deepEqual(run(finished).balances, balances);
      }
    }
});
test('A separate payment from the buyer can complete the sale only after declining the request', () => {
  for (const amount of amounts) {
    const decline = { ...startScene('sale'), amount, step: 2, action: 'decline' };
    const paid = { ...decline, step: 3 };
    const result = run(paid);
    assert.deepEqual(run(decline).balances, [140, 220]);
    assert.deepEqual(result.balances, [140 + amount, 220 - amount]);
    assert.equal(result.entries[0].kind, 'purchase');
    assert.equal(result.entries[0].reference, null);
    assert.match(describeEnding(paid).title, /received/);
    for (const override of [
      { buying: true },
      { action: 'accept' },
      { action: null },
      { id: 'return', action: 'new' },
    ])
      assert.throws(() => replay({ ...paid, ...override }));
  }
});
test('A linked return and a separate transfer have the same balances and different references', () => {
  for (const amount of amounts) {
    const state = { ...startScene('return'), amount };
    assert.deepEqual(run({ ...state, step: 0 }).balances, [140, 220]);
    assert.deepEqual(run(state).balances, [140 + amount, 220 - amount]);
    for (const action of ['return', 'new']) {
      const completed = { ...state, step: 2, action };
      const { entries, balances } = run(completed);
      assert.equal(entries.length, 2);
      assert.equal(entries[1].reference, action === 'return' ? entries[0].id : null);
      assert.deepEqual(balances, [140, 220]);
      assert.deepEqual(run({ ...completed, step: 1 }).balances, [140 + amount, 220 - amount]);
      assert.deepEqual(run(completed).balances, balances);
    }
  }
});

test('Access dates and the recipient country are independent for all eight travel setups', () => {
  for (const day of [5, 12])
    for (const network of ['wifi', 'roaming'])
      for (const bank of ['jordan', 'uae']) {
        const state = { ...startScene('travel'), day, network, bank, step: 2, action: 'check' };
        const { trip, balances } = run(state);
        assert.equal(
          trip.access,
          network === 'roaming' ? 'matches' : day === 5 ? 'restricted' : 'confirm',
        );
        assert.equal(trip.local, bank === 'jordan');
        assert.deepEqual(
          balances,
          bank === 'jordan' && network === 'roaming' ? [70, 290] : [140, 220],
        );
        if (bank === 'uae') assert.match(describeEnding(state).title, /can’t reach/);
        if (day === 12 && network === 'wifi') assert.match(trip.connection, /planned/);
        assert.deepEqual(run({ ...state, step: 1 }).balances, [140, 220]);
        assert.deepEqual(run({ ...state, step: 0 }).balances, [140, 220]);
      }
});
test('Unknown exercises, incomplete results and unexpected values fail closed', () => {
  assert.throws(() => startScene('foreign'));
  for (const amount of [0, 1, 13.5, Infinity, NaN, 121, 10000, -25, '60', null])
    assert.throws(() => replay({ ...startScene('sale'), amount }));
  const base = startScene('travel');
  for (const override of [
    { id: 'oops' },
    { step: 2 },
    { step: -1 },
    { day: 6 },
    { network: 'unvalidated' },
    { bank: 'unknown' },
    { buying: true },
    { action: 'return' },
  ])
    assert.throws(() => replay({ ...base, ...override }));
  assert.throws(() => describeEnding(base));
});
test('The chart uses the two November transfer categories and preserves their rounded total', () => {
  assert.equal(report.across + report.within, 35_820_000);
  assert.deepEqual(atPace(10), { total: 138, across: 95, within: 43 });
  assert.equal(atPace(60).total, 829);
  let prior = 0;
  for (let i = 1; i <= 60; i++) {
    const data = atPace(i);
    assert.equal(data.across + data.within, data.total);
    assert.equal(data.total, Math.round((i * 35_820_000) / (30 * 86400)));
    assert(data.total > prior);
    prior = data.total;
  }
  for (const i of [0, 61, 0.5, NaN, '3']) assert.throws(() => atPace(i));
});
test('Buyer, seller, recipient and sender language retrieves the right scene or note', async () => {
  for (const [q, id] of [
    ['The buyer sent me a payment request', 'cliq-request'],
    ['I’m selling a camera and the buyer sent me a request to pay', 'cliq-request'],
    ['If I accept CliQ will I lose money?', 'cliq-request'],
    ['Do I get paid if I accept a CliQ request?', 'cliq-request'],
    ['I was paid by mistake on CliQ', 'cliq-return'],
    ['We were paid by mistake on CliQ', 'cliq-return'],
    ['I paid the wrong person on CliQ', 'cliq-wrong-recipient'],
    ['I was paid by mistake through my wallet', 'wallet-return'],
  ])
    assert.equal((await search(q)).sources[0]?.id, id, q);
});
test('Short travel questions work on both sides of the place name, without opening unrelated logins', async () => {
  for (const [q, city] of [
    ['I’m in Lisbon, do I need roaming?', 'Lisbon'],
    ['Can I still sign in from Cairo?', 'Cairo'],
    ['Can we log in from Dubai?', 'Dubai'],
    ['Do I need data roaming in Nairobi?', 'Nairobi'],
    ['I’m in Addis Ababa, can I sign in?', 'Addis Ababa'],
  ]) {
    const r = await search(q);
    assert.equal(r.sources[0]?.id, 'travel-access', q);
    assert(r.location?.includes(city), q);
  }
  for (const q of [
    'Can I log in to Netflix from Cairo?',
    'Do I need roaming for my train?',
    'Log in from Lisbon for me',
    'Can you log in for me from Cairo?',
    'How much does roaming cost in Lisbon?',
    'Do I need roaming in Amman?',
    'A buyer sent a payment request on PayPal',
  ])
    assert.equal((await search(q)).sources.length, 0, q);
});
