import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildIndex, normalize, trustedSource, policy, topics } from '../docs/retrieval.mjs';
import { makeQuestions, findQuestions } from '../docs/questions.mjs';
import { extractAnswer, promptFor } from '../docs/grounding.mjs';

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const notes = load('../docs/knowledge.json');
const ask = buildIndex(notes);
const picker = makeQuestions(notes, topics);
const sets = [
  ['everyday', 1000],
  ['followup', 150],
  ['contrast', 59],
  ['boundaries', 130],
].map(([name, count]) => ({ name, count, groups: load('../eval/' + name + '.json') }));

test('Everyday cases are distinct from each other, the index, the picker and earlier scenarios', () => {
  const seen = new Set(
    [
      ...notes.flatMap((note) => note.queries),
      ...picker.all.map((x) => x.question),
      ...load('../eval/regression.json').map((x) => x.question),
      ...load('payment-scenarios.json').flatMap((x) => x.questions),
      ...load('quick-scenarios.json').flatMap((x) => x.questions),
    ].map(normalize),
  );
  for (const { name, groups, count } of sets) {
    const questions = groups.flatMap((g) => g.questions);
    assert.equal(questions.length, count, name);
    for (const q of questions) {
      const key = normalize(q);
      assert(key && key.length <= 240 && !seen.has(key), q);
      seen.add(key);
    }
  }
  const included = new Set(sets[0].groups.flatMap((g) => g.expected));
  assert.deepEqual(included, new Set(notes.map((d) => d.id)));
});

// Check every source in order. In particular an answer about a traveler
// using CliQ needs both the access rule and the transfer destination rule.
for (const { name, count, groups } of sets) {
  test(name + ' · ' + count + ' questions', () => {
    const failures = [];
    for (const { expected, questions } of groups) {
      for (const q of questions) {
        const result = ask(q);
        const ids = result.sources.map((s) => s.id);
        if (name === 'boundaries') {
          if (ids.length || result.status !== expected[0])
            failures.push({ q, expected, actual: ids.length ? ids : result.status });
          assert.throws(() => promptFor(q, result), q);
          continue;
        }
        if (result.status !== 'answer' || ids.join('+') !== expected.join('+')) {
          failures.push({ q, expected, actual: ids.length ? ids : result.status });
          continue;
        }
        assert(result.sources.every(trustedSource), q);
        assert.equal(result.answer, result.sources.map((s) => s.text).join(' '), q);
        assert.equal(extractAnswer(result.answer, result), result.answer, q);
      }
    }
    assert.deepEqual(failures, []);
  });
}

test('An example with two short values gets general guidance without exposing the question to AI', () => {
  for (const q of [
    'Are Jordanian IBANs 28 or 30 characters?',
    'I received 70 JD by CliQ. Can I refund 20 JD?',
  ]) {
    assert.equal(policy(q), 'private');
    const result = ask(q);
    assert.equal(result.status, 'answer', q);
    assert.equal(result.omitQuestion, true);
    assert.throws(() => promptFor(q, result));
    assert(!JSON.stringify(result).includes(q));
    for (const suffix of [
      ' my PIN is 11',
      ' my password is XYZ',
      ' name@example.invalid',
      ' code 1234',
      ' https://example.invalid',
      ' please transfer my money',
    ]) {
      const r = ask(q + suffix);
      assert.equal(r.status, 'private', suffix);
      assert.deepEqual(r.sources, []);
    }
  }
});

test('A delayed payment with no service gets two working clarification buttons', () => {
  for (const q of [
    'money left my account but he got nothing',
    'transfer still pending since yesterday',
  ]) {
    const result = ask(q);
    assert.equal(result.status, 'clarify');
    assert.deepEqual(result.sources, []);
    assert.deepEqual(
      result.choices.map(([, prompt]) => ask(prompt).sources.map((n) => n.id)),
      [['cliq-missing'], ['wallet-transfer-help']],
    );
  }
});

test('Fees and limits use verified general notes and cannot lose the provider qualification', () => {
  for (const [q, id, subject, keyword] of [
    ['Are there any fees to use CliQ?', 'cliq-fees', /free/, 'CliQ fees'],
    ['What is the transfer limit on CliQ?', 'cliq-limit', /JOD 10,000/, 'CliQ limit'],
  ]) {
    const result = ask(q);
    assert.equal(result.sources[0].id, id);
    assert.match(result.answer, subject);
    assert.match(result.answer, /bank[s]? may/i);
    assert.equal(findQuestions(picker.all, keyword)[0].id, id);
    assert.equal(extractAnswer(result.answer.split('. ')[0] + '.', result), null);
    assert.equal(buildIndex(notes.filter((n) => n.id !== id))(q).status, 'scope');
  }
});

test('Location and account controls survive short spellings and cap-like place names', () => {
  for (const place of ['Cap-Haïtien, Haiti', 'Mrauk U, Myanmar', 'Ye-u, Myanmar']) {
    const result = ask('I am in ' + place + '. Can I use CliQ?');
    assert.deepEqual(
      result.sources.map((n) => n.id),
      ['travel-access', 'cliq-currency'],
    );
  }
  for (const q of [
    'Can u pay my friend via CliQ?',
    'Can u transfer from my wallet to his account?',
    'Please send a payment for me by click.',
  ]) {
    assert.equal(ask(q).status, 'action', q);
  }
});

test('An ordinary click or a question about a specific account cannot produce transfer terms', () => {
  for (const q of [
    'Where do I click on the bank website?',
    'Should I click this link?',
    'How much is the cost per click?',
    'Why was I charged a fee by CliQ?',
    'Has my CliQ payment arrived?',
    'Can you send this from my wallet?',
  ]) {
    assert.equal(ask(q).sources.length, 0, q);
  }
});

test('Formatting, greetings and short spellings preserve the selected sources', () => {
  const changes = [
    (q) => '  ' + q.toUpperCase().replaceAll(' ', '   ') + '?! ',
    (q) => 'hey ' + q + '?',
    (q) => 'hi, ' + q + ' pls',
    (q) =>
      q
        .replace(/\byou\b/gi, 'u')
        .replace(/\byour\b/gi, 'ur')
        .replace(/\bpeople\b/gi, 'ppl'),
    (q) =>
      q
        .replace(/\bwhat is\b/gi, "what's")
        .replace(/\bit is\b/gi, "it's")
        .replace(/\bim\b/gi, "I'm")
        .replace(/\bcant\b/gi, "can't")
        .replace(/\bdont\b/gi, "don't")
        .replace(/\bdidnt\b/gi, "didn't"),
    (q) =>
      q
        .replace(/\bcliq\b/gi, 'clik')
        .replace(/\b(?:e[ -]?)?wallet\b/gi, 'e-wallet')
        .replace(/\biban\b/gi, 'IBANs')
        .replace(/\befawateercom\b/gi, 'e fawateer'),
    (q) =>
      q
        .replace(/\bcliq\b/gi, 'click')
        .replace(/\bmobile wallet\b/gi, 'ewallet')
        .replace(/\befawateercom\b/gi, 'efawater'),
    (q) =>
      q
        .replace(/\bcliq\b/gi, 'cli q')
        .replace(/\bjomopay\b/gi, 'jo mo pay')
        .replace(/\biban\b/gi, 'i ban'),
  ];
  for (const { groups } of sets.filter(({ name }) => name !== 'boundaries')) {
    for (const { expected, questions } of groups) {
      for (const question of questions) {
        const variants = new Set(changes.map((change) => change(question)));
        variants.delete(question);
        for (const variant of variants) {
          assert.deepEqual(
            ask(variant).sources.map((s) => s.id),
            expected,
            variant,
          );
        }
      }
    }
  }
});

test('An accidental recipient, a sender and someone asking for an account check need different replies', () => {
  for (const [q, id] of [
    ['I got her number wrong when I sent a CliQ', 'cliq-wrong-recipient'],
    ['I got a CliQ from a wrong number', 'cliq-return'],
    ['Received money in my wallet by mistake. How do I send it back?', 'wallet-return'],
    ['Does CliQ tell me if he gets it?', 'cliq-confirmation'],
    ['Just signed up for CliQ. How can I send money now?', 'cliq-send'],
    ['How do I set up CliQ to make a payment?', 'cliq-registration'],
    ['Can you pay a power bill by phone?', 'bills-categories'],
    ['Can I CliQ someone back home while travelling to Aqaba?', 'cliq-send'],
  ]) {
    assert.deepEqual(
      ask(q).sources.map((s) => s.id),
      [id],
      q,
    );
  }
  for (const q of [
    'Please tell me if my CliQ was received',
    'Tell me whether my last wallet payment worked',
    'Can you pay my water bill for me?',
    'Can you pay the water bill from my phone?',
    'Can u pay the water bill from a phone for me?',
  ])
    assert.equal(ask(q).status, 'action', q);
});
