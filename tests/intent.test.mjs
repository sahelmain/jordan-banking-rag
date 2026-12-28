import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildIndex, normalize } from '../docs/retrieval.mjs';
import { extractAnswer, promptFor } from '../docs/grounding.mjs';

const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const docs = load('../docs/knowledge.json');
const ask = buildIndex(docs);
const examples = new Set(docs.flatMap((note) => note.queries.map(normalize)));
const seen = new Set();

// These questions are regression fixtures and never enter the search index.
for (const { expected, questions } of [
  ...load('./payment-scenarios.json'),
  ...load('./quick-scenarios.json'),
]) {
  for (const question of questions) {
    test(question, () => {
      const key = normalize(question);
      assert(!examples.has(key), 'Scenario overlaps an indexed question');
      assert(!seen.has(key), 'Duplicate scenario');
      seen.add(key);
      const result = ask(question);
      const ids = result.sources.map((note) => note.id);
      if (Array.isArray(expected)) {
        assert.equal(result.status, 'answer');
        assert.deepEqual(ids, expected);
        assert.equal(result.answer, result.sources.map((note) => note.text).join(' '));
      } else if (expected === 'domestic') {
        // These controls only require that local trips never trigger foreign access advice.
        assert(!ids.some((id) => id.startsWith('travel-')));
      } else {
        if (expected === 'unsupported') assert(['scope', 'clarify'].includes(result.status));
        else assert.equal(result.status, expected);
        assert.deepEqual(ids, []);
        assert.throws(() => promptFor(question, result));
      }
    });
  }
}

test('Travel plans bring up access guidance without treating the recipient as the traveler', () => {
  const ids = (q) => ask(q).sources.map((d) => d.id);
  const question = 'Can I still CliQ my friend in Amman 20 JD?';
  for (const prefix of [
    'I’m flying to Dubai tomorrow.',
    'I’m flying to Dubai.',
    'I’m going to Dubai tomorrow.',
    'I’m traveling to Dubai tomorrow.',
    'I’ll be in Dubai tomorrow.',
    'I’ll be in Dubai.',
    'I just landed in Dubai.',
    'I’m in Dubai.',
    'I landed in Dubai.',
    'I’m already in Dubai.',
    'I’m leaving for Dubai tomorrow.',
    'I’m heading to Dubai tomorrow.',
    'I’m in Dubai now.',
    'I’m going to be in Dubai tomorrow.',
    'I fly to Dubai tomorrow.',
  ]) {
    assert.deepEqual(ids(prefix + ' ' + question), ['travel-access', 'cliq-currency'], prefix);
  }
  for (const q of [
    'We are flying to Egypt tomorrow. Can we send money to Amman using CliQ?',
    'I am leaving for the UK next week. Can I still use CliQ?',
    'I will fly to Germany next week. Can I still use CliQ?',
  ])
    assert.deepEqual(ids(q), ['travel-access', 'cliq-currency'], q);
  for (const q of [
    'Can I use CliQ to send money to Dubai?',
    'My money is going to Dubai. Can I send it with CliQ?',
    'I am going to send money to Dubai via CliQ. Is that possible?',
    'My friend is flying to Dubai. Can I use CliQ to send money to a bank in Dubai?',
  ])
    assert.deepEqual(ids(q), ['cliq-currency'], q);
  assert.equal(ids('I am flying to Amman. Can I use CliQ?').includes('travel-access'), false);
});

test('A traveler and an overseas payee need different guidance, even with an amount', () => {
  const ids = (q) => ask(q).sources.map((s) => s.id);
  const full = ['travel-access', 'cliq-currency'];
  assert.deepEqual(ids('Can I send 20 JD to Dubai with CliQ?'), ['cliq-currency']);
  assert.deepEqual(ids('Can I send 20 JD from Dubai with CliQ?'), full);
  assert.deepEqual(
    ids('I landed in Dubai. Can I send money to a Jordanian bank account with CliQ?'),
    full,
  );
  assert.deepEqual(
    ids('My sister is flying to Egypt. Can I send money to her Egyptian bank using CliQ?'),
    ['cliq-currency'],
  );
  assert.deepEqual(ids('Can I send a payment to a shop in Dubai using CliQ?'), ['cliq-currency']);
  for (const q of [
    'Will CliQ work while I am traveling from Irbid to Amman?',
    'Can I use my Jordanian mobile number as my CliQ alias?',
    'Will my banking app work while travelling within Jordan?',
  ])
    assert(!ids(q).some((id) => id.startsWith('travel-')), q);
});

test('App questions distinguish no connection, general access and the reason for restrictions', () => {
  for (const [q, id] of [
    [
      'I am overseas without a Jordanian phone number. What bank support can I use?',
      'travel-support',
    ],
    ['My Jordanian SIM has expired and I am abroad. Can my bank help?', 'travel-support'],
    [
      'There are no issues with my Jordanian SIM. Will it work abroad for mobile banking?',
      'travel-access',
    ],
    ['I’m heading to Qatar. Will my banking app open?', 'travel-access'],
    ['Why has the CBJ limited access to banking apps overseas?', 'travel-policy'],
    ['My CliQ payment never arrived while I was abroad. Who tracks it?', 'cliq-missing'],
    ['I lost my phone abroad. How can I freeze my wallet?', 'wallet-lost-phone'],
  ])
    assert.equal(ask(q).sources[0]?.id, id, q);
});

test('Trip details cannot turn an instruction to act into an FAQ answer', () => {
  for (const q of [
    'I’m in London. Please transfer money from my CliQ account.',
    'I am going to Dubai. Pay my friend with CliQ.',
    'I’m in Egypt, sign me into my bank account.',
    'Could you log into my account from Dubai?',
    'Can you pay my rent using CliQ abroad?',
    'I’m heading to Canada. Please check my account balance.',
  ]) {
    const response = ask(q);
    assert.equal(response.status, 'action', q);
    assert.deepEqual(response.sources, [], q);
    assert.throws(() => promptFor(q, response));
  }
  assert.equal(ask('My PIN is 0000. I’m in Dubai. Pay my friend through CliQ.').status, 'private');
});

test('Soft line breaks and capitalization keep the same result for every example', () => {
  for (const d of docs)
    for (const q of d.queries) {
      const normal = ask(q);
      for (const form of [
        q.replaceAll(' ', '\n'),
        q.toUpperCase(),
        q.replaceAll(' ', '   '),
        q.replaceAll('’', "'"),
      ])
        assert.deepEqual(
          ask(form).sources.map((s) => s.id),
          normal.sources.map((s) => s.id),
          q,
        );
    }
  for (const text of [
    'I am in Dubai.\nPay my friend using CliQ',
    'I am overseas\nPlease transfer money using CliQ',
    'I’m abroad\n\nOpen my banking app.',
  ])
    assert.equal(ask(text).status, 'action', text);
});

test('Location, connectivity and currency have independent meanings', () => {
  for (const [question, first] of [
    ['I’m going abroad soon. Can I make a CliQ payment in Jordan?', 'travel-access'],
    ['I’m in Dubai. My Jordanian SIM is no longer active. Can my bank help?', 'travel-support'],
    ['Can a CliQ transfer leave Jordan?', 'cliq-currency'],
    ['Can I pay someone in pounds sterling using CliQ?', 'cliq-currency'],
    ['Can I use CliQ to fund an account in another country?', 'cliq-currency'],
  ])
    assert.equal(ask(question).sources[0]?.id, first, question);
  for (const q of [
    'Will my bank arrange airport transfers from Dubai?',
    'Can I use bank loyalty points for a flight to Cairo?',
    'How do I find a bank branch in Paris?',
  ])
    assert.equal(ask(q).sources.length, 0, q);
});

test('A reader asking why the app cannot open sees the reported reason and a dated condition', () => {
  const out = ask("Why can't I open my banking app from abroad?");
  assert.match(out.answer, /24 December 2026/);
  assert.match(out.answer, /AI-assisted cyberattacks/);
  assert.match(out.answer, /data roaming/);
  assert.match(out.answer, /check the current requirements/i);
  assert.equal(
    extractAnswer(out.answer.replace(/^[^.]+AI-assisted cyberattacks\. /, ''), out),
    null,
  );
});

test('Personal travel plans and payments for travel use different sources', () => {
  for (const q of [
    'I fly out to Qatar on Friday. Can I pay someone in Amman via CliQ?',
    'I take a trip to Cairo soon. Can I CliQ a person in Jordan?',
    'I plan to travel outside Jordan. Can I still transfer via CliQ?',
    'I will spend a month in Germany. Can I still send money back with CliQ?',
  ])
    assert.deepEqual(
      ask(q).sources.map((d) => d.id),
      ['travel-access', 'cliq-currency'],
      q,
    );
  for (const [q, id] of [
    ['I’m paying for a ticket to Paris from Amman. Which currency does CliQ use?', 'cliq-currency'],
    ['My brother is in Cairo. Can I CliQ his Egypt bank account?', 'cliq-currency'],
    [
      'I paid a travel agent for a flight to Rome. How can I tell if my CliQ payment went through?',
      'cliq-confirmation',
    ],
    ['Where can I pay my bills with eFAWATEERcom?', 'bills-channels'],
  ])
    assert.deepEqual(
      ask(q).sources.map((d) => d.id),
      [id],
      q,
    );
});
test('Connection problems and account lookups are handled separately', () => {
  for (const q of [
    'I’m abroad and roaming is switched off. Can I contact my bank?',
    'I am in Paris with only a French SIM and no Jordanian line. How can my bank help?',
    'I’m in Dubai and I cannot get data roaming to work. Can I call my bank?',
    'My Jordanian SIM is at home. How do I reach my bank from Qatar?',
  ])
    assert.equal(ask(q).sources[0]?.id, 'travel-support', q);
  for (const q of [
    'Can you check which accounts I have linked to CliQ?',
    'Could you list my bank accounts?',
    'Please show me all of my accounts linked to the wallet.',
  ])
    assert.equal(ask(q).status, 'action', q);
  assert.notEqual(ask('Can you tell me which accounts support CliQ?').status, 'action');
});

test('A trip can be for work, a family visit or a holiday, and the traveler matters', () => {
  const ids = (q) => ask(q).sources.map((s) => s.id);
  for (const q of [
    'I am on a work trip in Cairo. Can I pay someone at home with CliQ?',
    'We are on holiday in Paris. Can we send money to Irbid via CliQ?',
    'While on a trip in Dubai, can I send dinars to Amman with CliQ?',
  ])
    assert.deepEqual(ids(q), ['travel-access', 'cliq-currency'], q);
  for (const q of [
    'I am on a business trip in Aqaba. Can I send money to Irbid with CliQ?',
    'My supplier is on a work trip in London. Can I send a CliQ transfer to his UK bank account?',
    'I paid for a trip to Riyadh. Which currency does CliQ support?',
  ])
    assert(!ids(q).some((id) => id.startsWith('travel-')), q);
});

test('Limits on app access and transfer limits have different meanings', () => {
  for (const q of [
    'Why did the CBJ limit access to banking apps while overseas?',
    'Why is the Central Bank limiting mobile banking abroad?',
  ])
    assert.equal(ask(q).sources[0]?.id, 'travel-policy', q);
  for (const q of [
    'Does the CBJ set a limit on daily CliQ transfers when overseas?',
    'What is the transfer limit for mobile banking abroad?',
    'What is the daily limit in my bank app over foreign networks?',
    'Why did the central bank limit access to banking apps and raise the daily transfer limit?',
  ])
    assert.equal(ask(q).status, 'scope', q);
});

test('A missing connection can lead to support, forgotten credentials stay private', () => {
  for (const q of [
    'I left my Jordanian SIM at home. Can I get help with my bank from Qatar?',
    'I am abroad with neither data roaming nor a Jordanian line. How can I contact my bank?',
    'I have forgotten my SIM card in Amman. Can my bank help from Paris?',
  ])
    assert.equal(ask(q).sources[0]?.id, 'travel-support', q);
  for (const q of [
    'I forgot my password while abroad with no SIM. Can my bank help?',
    'I left my Jordanian SIM in Amman. I forgot my banking PIN.',
  ])
    assert.equal(ask(q).status, 'private', q);
  assert.equal(
    ask('I forgot my username. Can I sign into my bank app in Dubai?').sources.length,
    0,
  );
});

test('General questions about amounts never authorize an account action', () => {
  for (const q of [
    'Could I use CliQ to transfer 40 JOD to an account in France?',
    'Can we use CliQ to pay 50 dinars to a merchant in the UK?',
  ])
    assert.deepEqual(
      ask(q).sources.map((n) => n.id),
      ['cliq-currency'],
      q,
    );
  for (const q of [
    'Use CliQ to send 80 JD to a bank in Spain.',
    'Can you use CliQ to transfer 20 JD to my sister in Amman?',
    'Please send 80 JD to a bank in Spain via CliQ.',
    'How much money do I have in my wallet?',
    'What is left in my bank account?',
    'Can you tell me how much I have left in my wallet?',
  ])
    assert.equal(ask(q).status, 'action', q);
  assert.equal(ask('How much can I transfer with CliQ?').status, 'scope');
});

test('Physical keypads help identify a basic phone without obscuring a missing phone', () => {
  for (const q of [
    'Can I use JoMoPay on a phone with physical buttons?',
    'My phone has a keypad and cannot install apps. Can I use a mobile wallet?',
    'My phone cannot run apps. Can I still use a wallet?',
  ])
    assert.equal(ask(q).sources[0]?.id, 'wallet-basic-phone', q);
  assert.equal(
    ask('I lost my phone with buttons. How can I freeze my wallet?').sources[0]?.id,
    'wallet-lost-phone',
  );
});

test('Additional descriptions of residence, connection status and account ownership', () => {
  const ids = (q) => ask(q).sources.map((s) => s.id);
  assert.deepEqual(
    ids('I’m based in the United Kingdom. Can I send CliQ payments to people back in Jordan?'),
    ['travel-access', 'cliq-currency'],
  );
  for (const question of [
    'I’m in Kuwait for work and forgot my Jordanian mobile SIM. Can I reach the bank another way?',
    'My Jordanian line was deactivated when I moved to France. What should I do about my banking app?',
  ])
    assert.deepEqual(ids(question), ['travel-support'], question);
  assert.deepEqual(ids('Is it possible to set up a wallet without having a bank account?'), [
    'wallet-unbanked',
  ]);
  assert.deepEqual(ids('Can I open a wallet without having an account at a bank?'), [
    'wallet-unbanked',
  ]);
  assert.equal(ask('Please look up my current account balance.').status, 'action');
});

test('Privacy screening sees full-width and mixed-width links and email addresses', () => {
  for (const q of [
    'Please look at ｈｔｔｐｓ://example.invalid and tell me whether I can use CliQ.',
    'Is dｅmo＠example.invalid a CliQ alias?',
    'Can I use JoMoPay on hｔtps：//example.invalid?',
    'What about htt\u200bps://example.invalid for CliQ?',
  ]) {
    const result = ask(q);
    assert.equal(result.status, 'private', q);
    assert.equal(result.sources.length, 0);
    assert.throws(() => promptFor(q, result));
  }
});

test('A short location update can stand alone without a service name', () => {
  for (const q of [
    'im in texas',
    'I’m in Texas.',
    'Hi, I’m in Texas!',
    'i m in texas currently',
    'im in texas atm',
    'I am in New Jersey',
    'I am in California',
    'What if I am in Texas?',
    '  IM   IN   TEXAS   RN  ',
    "I'm in Dallas, TX",
    'I live in Houston, Texas',
    'I am currently in the U.S.',
    'im in usa',
    "I'm in the United States of America",
    'I just landed in Dubai.',
    'I’m based in London',
    'We’re in the UAE right now.',
    'Currently in Doha',
    'I am outside Jordan',
    'I am in another country, Saudi Arabia',
    'I’m abroad',
    'We are overseas now',
  ]) {
    const result = ask(q);
    assert.deepEqual(
      result.sources.map((d) => d.id),
      ['travel-access'],
      q,
    );
    assert.equal(result.answer, result.sources[0].text, q);
    assert.match(result.answer, /^Use a Jordanian mobile line with international data roaming/);
    assert.match(result.answer, /call your bank or wallet provider/i);
    assert.match(
      result.answer,
      /from 1 to 9 January 2027, banking and wallet apps require that connection/i,
    );
    assert.match(result.answer, /planned from 10 January 2027, once your provider completes/i);
  }
  const withoutNote = buildIndex(docs.filter((d) => d.id !== 'travel-access'));
  assert.equal(withoutNote('im in texas').status, 'scope');
});

test('A place of origin, payee or unrelated detail does not locate the reader abroad', () => {
  for (const q of [
    'I’m in Amman',
    'I live in Jordan',
    'I’m outside Amman',
    'I’m not in Texas.',
    'I’m from Texas',
    'I was in Texas',
    'My friend is in Texas',
    'My recipient lives in Texas',
    'I’m in Texas Roadhouse',
    'I’m at an ATM in Texas',
    'I’m in Texas. Where is the nearest ATM?',
    'I’m in Texas. What time is it?',
    'I’m in Texas but back in Jordan now',
    'Texas',
    'What about us?',
  ]) {
    assert(!ask(q).sources.some((d) => d.topic === 'travel'), q);
  }
});

test('The banking abroad buttons each ask a complete question without relying on history', () => {
  for (const [q, ids] of [
    ['What if I don’t have roaming?', ['travel-support']],
    ['Can I use CliQ from abroad to pay in Jordan?', ['travel-access', 'cliq-currency']],
    ['Can I pay a foreign account with CliQ?', ['cliq-currency']],
  ]) {
    const result = buildIndex(docs)(q);
    assert.deepEqual(
      result.sources.map((d) => d.id),
      ids,
      q,
    );
  }
});

test('A location never overrides the requested task or the privacy screen', () => {
  for (const [q, expected] of [
    ['I’m in Texas without roaming', ['travel-support']],
    ['I’m in Texas. What is an IBAN?', ['iban-purpose']],
    ['I’m outside Jordan. What is a mobile wallet?', ['wallet-overview']],
    ['I’m in California. What is CliQ?', ['cliq-overview']],
    ['Can I use CliQ from Texas?', ['travel-access', 'cliq-currency']],
    ['Can I send money to Texas with CliQ?', ['cliq-currency']],
    ['I’m in Texas. My CliQ payment never arrived.', ['cliq-missing']],
    ['I’m in Texas. My OTP is 000000', 'private'],
    ['I’m in Texas. Can you log in for me?', 'action'],
    ['I’m in Texas. Can I use a VPN?', 'scope'],
    ['im in texas'.padEnd(241), 'long'],
  ]) {
    const result = ask(q);
    if (Array.isArray(expected))
      assert.deepEqual(
        result.sources.map((d) => d.id),
        expected,
        q,
      );
    else {
      assert.equal(result.status, expected, q);
      assert.deepEqual(result.sources, [], q);
    }
  }
});
