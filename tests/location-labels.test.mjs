import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildIndex } from '../docs/retrieval.mjs';
import { firstAnswer } from '../docs/first-answer.mjs';
import { publishedExamples } from '../scripts/published.mjs';
import { exampleLinks } from '../docs/questions.mjs';
import { references, trustedSource } from '../docs/sources.mjs';

const docs = JSON.parse(readFileSync(new URL('../docs/knowledge.json', import.meta.url)));
const ask = buildIndex(docs);
const lubbock = 'Lubbock, Texas, United States';

test('Typed locations give an immediate practical step, dated conditions and both reports', () => {
  for (const q of [
    'im in lubbock',
    'I’m in Lubbock, TX.',
    'im in lubbock tx usa',
    'im in lubbock tx united states',
    'I am in Lubbock, Texas, USA',
    'in lubbock rn',
    'I just arrived in Lubbock',
    'just landed in Lubbock',
    'im in lubbock my app wont open',
    'my app won’t open in Lubbock',
    'im in lubbock tx can i still open my app',
    'Can I use my bank app in Lubbock?',
    'I’m in Lubbock. Can I sign in?',
  ]) {
    const result = ask(q);
    assert.equal(result.location, lubbock, q);
    assert.equal(result.sources[0]?.id, 'travel-access', q);
    assert.match(
      result.answer,
      /^Use a Jordanian mobile line with international data roaming\. No roaming\? Call your bank or wallet provider\./,
    );
    assert.match(
      result.answer,
      /from 10 January 2027, once your provider completes its security upgrades/i,
    );
    const sources = references(result.sources[0]);
    assert.equal(sources.length, 2);
    assert(sources.every(trustedSource));
    assert.deepEqual(
      sources.map((d) => new URL(d.url).hostname),
      ['www.petra.gov.jo', 'en.royanews.com'],
    );
  }
});

test('Use explicit qualifiers and avoid guessing a country or state for shared names', () => {
  for (const [q, expected] of [
    ['im in texas', 'Texas, United States'],
    ['im in TX', 'Texas, United States'],
    ['I’m in Washington, D.C.', 'Washington, DC, United States'],
    ['im in Chicago', 'Chicago, Illinois, United States'],
    ['im in Springfield', 'Springfield, United States'],
    ['im in Paris', 'Paris'],
    ['im in Paris, France', 'Paris, France'],
    ['im in Paris, TX', 'Paris, Texas, United States'],
    ['I’m in London', 'London'],
    ['im in London England', 'London, United Kingdom'],
    ['im in London Ontario', 'London, Canada'],
    ['im in Tbilisi, Georgia', 'Tbilisi, Georgia'],
    ['im in Atlanta Georgia', 'Atlanta, Georgia, United States'],
    ['im in Dubai UAE', 'Dubai, United Arab Emirates'],
    ['I’m in Abu Dhabi', 'Abu Dhabi, United Arab Emirates'],
    ['im in Riyadh', 'Riyadh, Saudi Arabia'],
    ['I live in São Paulo, Brazil', 'São Paulo, Brazil'],
    ['im in Tokyo', 'Tokyo, Japan'],
    ['im in Japan', 'Japan'],
    ['im in the uk', 'United Kingdom'],
    ['im in Amman', 'Amman, Jordan'],
    ['im in Aqaba', 'Aqaba, Jordan'],
    ['I’m in Safi', 'Safi'],
    ['im in Mobile', 'Mobile'],
  ])
    assert.equal(ask(q).location, expected, q);
  assert.equal(ask('im in Safi').status, 'clarify');
  assert.equal(ask('Lubbock').status, 'clarify');
  assert.equal(ask('Lubbock').location, lubbock);
});

test('Keep the place on app and travel answers, separate from recipient locations', () => {
  for (const q of [
    'Can I use CliQ in Lubbock?',
    'Does CliQ work in Lubbock?',
    'Can I use CliQ from Lubbock to pay a friend in Dubai?',
    'I was in Dubai now im in Lubbock can i use cliq',
    'im in Lubbock and my friend is in Dubai can I use CliQ',
  ]) {
    const result = ask(q);
    assert.equal(result.location, lubbock, q);
    assert.deepEqual(
      result.sources.map((d) => d.id),
      ['travel-access', 'cliq-currency'],
      q,
    );
  }
  for (const q of [
    'im in Lubbock without roaming',
    'im in lubbock w/o roaming',
    'im in lubbock tx no jordanian sim',
  ]) {
    const result = ask(q);
    assert.equal(result.location, lubbock, q);
    assert.equal(result.sources[0].id, 'travel-support', q);
    assert.match(result.answer, /^Call your bank or wallet provider/);
  }
  const destination = ask('Can I use CliQ to pay someone in Lubbock?');
  assert.deepEqual(
    destination.sources.map((d) => d.id),
    ['cliq-currency'],
  );
  assert.equal(destination.location, undefined);
  assert.equal(
    ask('I’m in Dubai. Can I send money to Amman via CliQ?').location,
    'Dubai, United Arab Emirates',
  );
});

test('Never show a stale, private, unrecognized or unrelated place', () => {
  for (const q of [
    'im abroad',
    'im outside Jordan',
    'im in lubbockville',
    'My friend is in Lubbock',
    'I am from Lubbock',
    'I am not in Lubbock',
    'I used to live in Lubbock, can I use my bank app abroad?',
    'Can my sister open her bank app in Lubbock?',
    'Send to Lubbock',
    'Lubbock and Paris',
    'I’m in Lubbock. What is an IBAN?',
    'Still waiting for the cliq transaction to arrive',
    'my code is 123456 im in lubbock',
    'What is my balance in Lubbock?',
  ]) {
    assert.equal(ask(q).location, undefined, q);
  }
  assert.equal(ask('my code is 123456 im in lubbock').status, 'private');
});

test('Shared examples show the same location even with search still loading', () => {
  const early = firstAnswer(docs, publishedExamples(docs), () => new Promise(() => {}));
  const byLink = new Map(exampleLinks);
  for (const [hash, label] of [
    ['#lubbock-example', lubbock],
    ['#city-example', 'São Paulo, Brazil'],
    ['#country-example', 'Japan'],
    ['#which-place', 'Safi'],
    ['#outside-jordan', undefined],
  ]) {
    const result = early(byLink.get(hash));
    assert(!(result instanceof Promise));
    assert.equal(result.location, label, hash);
  }
});
