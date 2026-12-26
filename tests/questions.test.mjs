import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildIndex, topics, trustedSource } from '../docs/retrieval.mjs';
import { makeQuestions, findQuestions } from '../docs/questions.mjs';

const docs = JSON.parse(readFileSync(new URL('../docs/knowledge.json', import.meta.url)));
const ask = buildIndex(docs);
const { all, quick } = makeQuestions(docs, topics);

test('Each note has one searchable, shareable question that retrieves it', () => {
  assert.equal(all.length, docs.length);
  assert.equal(new Set(all.map((q) => q.question)).size, docs.length);
  assert.equal(new Set(all.map((q) => q.id)).size, docs.length);
  for (const { id, question } of all) {
    assert.match(id, /^[a-z0-9-]+$/);
    assert.equal(findQuestions(all, question)[0].id, id);
    const result = ask(question);
    assert.equal(result.status, 'answer', question);
    assert.deepEqual(
      result.sources.map((d) => d.id),
      [id],
      question,
    );
    assert(result.sources.every(trustedSource));
    for (const { handbook } of result.sources) {
      if (handbook) assert(trustedSource(handbook), handbook.url);
    }
  }
});

test('The six starter questions cover all five topics, with both sources for CliQ abroad', () => {
  assert.deepEqual(new Set(quick.map((q) => q.topic)), new Set(Object.keys(topics)));
  assert.deepEqual(
    quick.map(({ question }) => ask(question).sources.map((d) => d.id)),
    [
      ['cliq-missing'],
      ['cliq-wrong-recipient'],
      ['travel-access', 'cliq-currency'],
      ['wallet-registration'],
      ['bills-categories'],
      ['iban-purpose'],
    ],
  );
});

test('Problem descriptions and partial words suggest a useful, prewritten question', () => {
  for (const [term, expected] of [
    ['waiting', 'cliq-missing'],
    ['pending', 'cliq-missing'],
    ['Still waiting for the cliq transaction to arrive', 'cliq-missing'],
    ['transfer not received', 'cliq-missing'],
    ['wrong', 'cliq-wrong-recipient'],
    ['clik', 'cliq-overview'],
    ['send money', 'cliq-send'],
    ['lost phone', 'wallet-lost-phone'],
    ['electr', 'bills-categories'],
    ['IBAN', 'iban-purpose'],
    ['banking abroad', 'travel-access'],
    ['roam', 'travel-support'],
  ])
    assert.equal(findQuestions(all, term)[0].id, expected, term);
  const wallets = all.filter((q) => q.topic === 'wallet');
  assert.deepEqual(findQuestions(wallets, ' '), wallets);
  assert.deepEqual(findQuestions(wallets, 'electricity'), []);
  assert.deepEqual(findQuestions(all, 'xyzzy'), []);
});

test('A missing or untrusted CliQ source can never produce an answer', () => {
  const without = docs.filter((d) => d.id !== 'cliq-missing');
  const example = 'Still waiting for the cliq transaction to arrive';
  assert.equal(buildIndex(without)(example).sources.length, 0);
  assert(
    !trustedSource({ ...docs.find((d) => d.id === 'cliq-missing'), url: 'https://example.org/' }),
  );
});
