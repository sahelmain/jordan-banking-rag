import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { buildIndex } from '../docs/retrieval.mjs';
import { countries } from '../docs/place-data.mjs';

const notes = JSON.parse(readFileSync(new URL('../docs/knowledge.json', import.meta.url)));
const ask = buildIndex(notes);
const travel = 'travel-access';
const both = 'travel-access+cliq-currency';
const local = 'Payments in Jordan';
const unclear = 'Is this place in Jordan?';

function expect(question, expected) {
  const result = ask(question);
  const ids = result.sources.map((note) => note.id);
  assert.equal(ids.join('+') || result.title || result.status, expected, question);
  if (ids.length) {
    assert.equal(result.status, 'answer', question);
    assert.equal(result.answer, result.sources.map((note) => note.text).join(' '), question);
    for (const source of result.sources) assert.ok(source.url.startsWith('https://'));
  }
  return result;
}

test('All 249 ISO entries plus Kosovo support typed country names and listed capitals', () => {
  const codes = new Set(countries.map(([code]) => code));
  assert.equal(codes.size, 250);
  assert(codes.has('XK') && codes.has('JO'));
  for (const [code, country, capital] of countries) {
    for (const place of [country, ...(capital ? [capital + ', ' + country] : [])]) {
      expect('im in ' + place, code === 'JO' ? local : travel);
      expect('Can I use CliQ from ' + place + '?', code === 'JO' ? 'cliq-overview' : both);
      expect(
        'Can I send money to a bank in ' + place + ' with CliQ?',
        code === 'JO' ? 'cliq-send' : 'cliq-currency',
      );
      if (code !== 'JO') expect('I live in ' + place + ' without roaming.', 'travel-support');
    }
  }
});

test('CliQ questions about domestic places keep the relevant payment instructions', () => {
  for (const place of [
    'Zarqa',
    'Amman',
    'Aqaba',
    'Irbid',
    'Safi, Jordan',
    'Salt, Jordan',
    'الزرقاء',
  ]) {
    expect('I’m in ' + place + '. Can I use CliQ?', 'cliq-overview');
    expect('I’m in ' + place + '. Can I use CliQ to pay someone in Amman?', 'cliq-send');
    expect('Can I pay a friend in ' + place + ' by CliQ?', 'cliq-send');
    expect('Can I send money from ' + place + ' to Irbid via CliQ?', 'cliq-send');
    expect('Can I send money to a bank in ' + place + ' from Tokyo with CliQ?', both);
  }
});

test('Alternative country names include formal names and local scripts', () => {
  for (const [code, , , , variants] of countries) {
    for (const name of variants.split('|').filter(Boolean)) {
      expect('I’m in ' + name, code === 'JO' ? local : name === 'عمان' ? unclear : travel);
    }
  }
  for (const name of [
    'the Kingdom of Saudi Arabia',
    'the Sultanate of Oman',
    'the Republic of Ireland',
    'the State of Qatar',
    'the Lebanese Republic',
    'the United Arab Emirates',
    'the United Kingdom of Great Britain and Northern Ireland',
    'the Republic of India',
    'the People’s Republic of China',
    'the Swiss Confederation',
  ])
    expect('I’m in ' + name, travel);
  expect('I’m in the Hashemite Kingdom of Jordan.', local);
});

test('Common spellings, accents, local scripts, regions and multiword names', () => {
  const places = [
    'Abu Dhabi',
    'São Paulo',
    'Sao Paulo',
    'Johannesburg',
    'Nairobi',
    'Québec City',
    'Bogotá',
    'Kuala Lumpur',
    'Dar es Salaam',
    'Doha',
    'London, UK',
    'Helsinki',
    'Auckland',
    'Salt Lake City',
    'South Jordan, Utah',
    'Saint Petersburg',
    'Ho Chi Minh City',
    'New Delhi',
    'Accra',
    'Cologne',
    'Köln',
    'Kraków',
    'Łódź',
    'Bengaluru',
    'Kiev',
    'Kyiv',
    'Salah Bey',
    'In Salah, Algeria',
    'Côte d’Ivoire',
    'Cabo Verde',
    'Türkiye',
    'the Netherlands',
    'KSA',
    'U.A.E.',
    'the U.S.',
    'Texas',
    'Paris, Texas, US',
    'San Francisco, CA',
    'Mobile, Alabama',
    'NYC',
    'Washington D.C.',
    'دبي',
    'أبو ظبي',
    'الرياض',
    'الدوحة',
    'العراق',
    'قطر',
    'سلطنة عمان',
    '東京',
    '北京',
    '서울',
    'Москва',
  ];
  for (const place of places) expect('I’m in ' + place + '.', travel);
});

test('A trip can be a complete question', () => {
  for (const q of [
    'I am staying in Singapore',
    'I just landed in Cape Town',
    'I am here in Osaka',
    'I’m on a business trip to Casablanca',
    'I’m flying to Buenos Aires next week',
    'I’m visiting my family in Mexico',
    'I’m travelling to Ireland for two weeks',
    'I’m at the airport in Tokyo',
    'I’m in Vienna. What should I do?',
    'I’m in Reykjavik. Can I log in?',
    'Can I use my Jordanian bank account from India?',
  ])
    expect(q, travel);
});

test('Traveler, recipient and missing connection are separate cases', () => {
  for (const q of [
    'I’m in Japan. Can I use CliQ to pay someone in Amman?',
    'I’m visiting my parents in Kuwait. Can I still CliQ my brother in Jordan?',
    'I just landed in Lagos. Can I send money to a Jordanian account by CliQ?',
    'I live in Doha. Can I use click?',
  ])
    expect(q, both);
  for (const q of [
    'I’m in Amman. Can I CliQ my sister in Paris?',
    'Can I send 20 JOD to Singapore with CliQ?',
    'My friend lives in Malaysia. Can I pay him using CliQ?',
    'Can I send a CliQ transfer to a bank in Brazil?',
  ])
    expect(q, 'cliq-currency');
  expect('I’m in Toronto. Who can help without roaming?', 'travel-support');
  expect('I’m in Seoul with no Jordanian SIM. Can I use CliQ?', 'travel-support+cliq-currency');
  expect('Why can’t I open my bank app from Portugal?', 'travel-policy');
});

test('Domestic locations and mentions of others do not put the reader abroad', () => {
  for (const place of [
    'Amman',
    'Aqaba',
    'Irbid',
    'Jordan',
    'Madaba',
    'Jerash',
    'Shmeisani',
    'الأردن',
    'Salt, Jordan',
    'Safi, Jordan',
  ])
    expect('I am in ' + place, local);
  for (const q of [
    'I am not in London. Can I use CliQ in Jordan?',
    'My parents are in Mexico. Can I use CliQ here in Irbid?',
    'I am from Brazil. Can I use CliQ in Jordan?',
    'I’m no longer in Berlin. Can I use CliQ?',
    'I was in Manila. Can I use CliQ in Amman?',
    'I’m not abroad. Can I use CliQ?',
    'Can I use mobile banking from Amman?',
    'Can you pay us?',
    'Does CliQ take US dollars?',
    'I am outside Aqaba. Can I use CliQ?',
  ])
    assert(!ask(q).sources.some((source) => source.topic === 'travel'), q);
});

test('Ambiguity prompts ask a useful question and every option works independently', () => {
  const paths = [
    ['I’m in Safi.', unclear, [local, travel]],
    ['I’m in عمان.', unclear, [local, travel]],
    ['I’m in the Dead Sea.', unclear, [local, travel]],
    ['Paris', 'Where are you using your account?', [travel, 'cliq-currency']],
    ['I’m in Amman.', local, ['cliq-send', 'bills-channels', 'wallet-bank']],
    ['Can I use CliQ from Safi?', 'Where are you using CliQ?', ['cliq-overview', both]],
    [
      'Can I send money to Safi using CliQ?',
      'Where is the receiving account?',
      ['cliq-send', 'cliq-currency'],
    ],
    [
      'I’m in Tokyo. Can I send money to Jordan?',
      'How are you sending money?',
      [travel, both, 'cliq-currency'],
    ],
  ];
  for (const [q, title, next] of paths) {
    const result = expect(q, title);
    assert.equal(result.status, 'clarify');
    assert.equal(result.choices.length, next.length, q);
    result.choices.forEach(([label, query], i) => {
      assert(label.trim());
      expect(query, next[i]);
    });
  }
  expect('Can I pay a friend in Safi with CliQ?', 'Where is the receiving account?');
  expect('I’m in Safi, Morocco.', travel);
  expect('I’m in Jordan, Hong Kong.', travel);
});

test('Location never overrides privacy, action, payment problem or scope checks', () => {
  expect('I’m in Lisbon. My OTP is 000000.', 'private');
  expect('I’m in Istanbul. Can you log in for me?', 'action');
  expect('I’m in Montreal. What is a mobile wallet?', 'wallet-overview');
  expect('I’m in Seoul. My CliQ payment never arrived.', 'cliq-missing');
  expect('I’m in New York. I lost my phone and need to freeze my wallet.', 'wallet-lost-phone');
  expect('I’m in Riyadh. How much is the fee?', 'scope');
  expect('I’m in Paris. Can I use a VPN?', 'scope');
  for (const q of [
    'What is the weather in Rome?',
    'I’m in Nowhereville.',
    'I’m in Texas Roadhouse.',
    'I’m in Munich. Can I log into my email?',
  ]) {
    const result = ask(q);
    assert.equal(result.sources.length, 0, q);
    assert(!result.choices, q);
  }
  const partial = buildIndex(notes.filter((n) => n.id !== travel));
  assert.equal(partial('I’m in London').status, 'scope');
  assert.equal(partial('Can I use CliQ while visiting Singapore?').status, 'scope');
});
