// Only the distinction between Jordan and elsewhere changes the guidance.
// Matched names are carried separately for a visible, local confirmation.
// No coordinates, remote geocoder, location permission or question history.
import { cityGroups, countries, deferred } from './city-index.mjs';
import {
  recordCity,
  recordCountry,
  locationLabel,
  stateNames,
  stateCodes,
  isUSState,
} from './location-label.mjs';
import { bucket } from './prefix.mjs';
import { normalize } from './text.mjs';

const HOME = 1;
const AWAY = 2;
const names = new Map();
const regions = new Map();
const widths = new Map();
function add(key, side, region = false) {
  if (!key) return;
  names.set(key, (names.get(key) || 0) | side);
  if (region) regions.set(key, (regions.get(key) || 0) | side);
  const words = key.split(' ');
  widths.set(words[0], Math.max(words.length, widths.get(words[0]) || 0));
}
function registerCities(groups) {
  for (const [code, names, states] of groups)
    for (const name of names.split('|')) {
      const key = normalize(name);
      if (!regions.has(key)) add(key, code === 'JO' ? HOME : AWAY);
      recordCity(key, code, name, states);
    }
}
registerCities(cityGroups);

// The stored English names work even on browsers without localized region data.
const languages = new Map();
function regionName(language, code) {
  if (!language || !Intl.DisplayNames) return '';
  try {
    if (!languages.has(language))
      languages.set(
        language,
        new Intl.DisplayNames([language], { type: 'region', fallback: 'none' }),
      );
    return languages.get(language).of(code) || '';
  } catch {
    return '';
  }
}
for (const [code, name, capital, local, variants] of countries) {
  const side = code === 'JO' ? HOME : AWAY;
  add(normalize(capital), side);
  recordCity(normalize(capital), code, capital);
  const register = (key) => {
    add(key, side, true);
    recordCountry(code, name, key);
  };
  for (const key of variants.split('|')) register(key);
  for (const label of [
    name,
    ...['en', 'ar', local].map((language) => regionName(language, code)),
  ]) {
    const key = normalize(label);
    register(key);
    if (key.startsWith('the ')) register(key.slice(4));
  }
}

// A country name takes precedence over a locality with the same name, such
// as the district of Jordan in Hong Kong. Qualifiers can override this.
for (const [name, side] of regions) names.set(name, side);

function aliases(side, values, region = false) {
  for (const group of values) {
    for (const name of group.split('|')) add(normalize(name), side, region);
  }
}
aliases(HOME, ['Hashemite Kingdom of Jordan|Al Urdun|الاردن|المملكة الأردنية الهاشمية'], true);
aliases(HOME, [
  'Jerash|Ajloun|Ajlun|Karak|Al Karak|Salt|Al Salt|As Salt|Balqa|Al Balqa|Ramtha|Tafila',
  'Tafileh|Tafilah|Ma’an|Maan|Mafraq|Petra|Wadi Musa|Wadi Rum|Zarqa|Zarka|Ruseifa|Rusaifa',
  'Rusayfa|Ruseyfa|Aqaba|Akaba|Ayla|Sweileh|Jubeiha|Khalda|Fuheis|Wadi Al Seer|Bayader',
  'Abdoun|Abdali|Rabieh|Sweifieh|Shmeisani|Marj Al Hamam|Queen Alia International Airport',
  'Queen Alia Airport|السلط|إربد|الزرقاء|العقبة|مادبا|جرش|البتراء|عمان',
]);
aliases(
  AWAY,
  [
    'UAE|U.A.E.|Emirates|KSA|K.S.A.|Saudi|UK|U.K.|Britain|Great Britain|England|Scotland',
    'Wales|Northern Ireland|USA|U.S.A.|U.S.|the US|the States|America',
    'United States of America|US Virgin Islands|US Minor Outlying Islands|Europe|EU',
    'European Union|Gulf countries|GCC|the Gulf|Asia|Africa|South America|North America',
    'Australia|New Zealand|NZ|Türkiye|Turkiye|Holland|Czech Republic|Macedonia|Congo',
    'DR Congo|DRC|DR of the Congo|Congo Kinshasa|Congo Brazzaville|Republic of Congo',
    'Democratic Republic of Congo|Cote d Ivoire|Côte d’Ivoire|Swaziland|Burma|Korea',
    'Republic of Korea|DPRK|Palestine|State of Palestine|Palestinian territories|West Bank',
    'Gaza Strip|Macau|East Timor|Vatican City|Holy See|Cape Verde|Russian Federation',
    'Viet Nam|Bosnia|Trinidad|St Vincent|Antigua|Cocos Keeling Islands|Bonaire|Saba',
    'Saint Eustatius|St Barts|Saint Barthelemy|Falklands|U.S. Virgin Islands|Deutschland',
    'España|Italia|Suisse|Schweiz|日本|中国|فلسطين|الإمارات|أمريكا|اميركا|السعودية|بريطانيا',
    'سلطنة عمان',
  ],
  true,
);
aliases(AWAY, [...stateNames, 'British Columbia|Ontario|Quebec|Alberta|Scotland|Bali'], true);
// Other common forms and formal country names missing from the snapshot.
aliases(
  AWAY,
  [
    'DPR Korea|North Cyprus|Northern Cyprus|Iraqi Kurdistan|Kurdistan|PRC|Hong Kong SAR|Macao SAR',
    'People’s Republic of Bangladesh|Commonwealth of the Bahamas|Republic of Bosnia and Herzegovina',
    'Kingdom of Bhutan|Republic of Botswana|Swiss Confederation|Congo, The Democratic Republic of the',
    'Republic of Fiji|French Republic|Republic of Ghana|Republic of Guyana',
    'Hong Kong Special Administrative Region of China|Republic of India|Republic of Kenya',
    'Republic of Kiribati|Lebanese Republic|Republic of Liberia|Democratic Socialist Republic of Sri Lanka',
    'Kingdom of Lesotho|Macao Special Administrative Region of China|Republic of the Marshall Islands',
    'Republic of Mali|Republic of Myanmar|Commonwealth of the Northern Mariana Islands|Republic of Malawi',
    'Republic of Namibia|Republic of the Niger|Federal Republic of Nigeria|Kingdom of the Netherlands',
    'Republic of Nauru|Republic of Palau|Independent State of Papua New Guinea|Palestine, State of',
    'Rwandese Republic|Republic of the Sudan|Republic of Sierra Leone|Republic of San Marino',
    'Republic of Serbia|Kingdom of Eswatini|Republic of Seychelles|Kingdom of Tonga',
    'Republic of Trinidad and Tobago|Republic of Tunisia|Taiwan, Province of China',
    'Tanzania, United Republic of|United Republic of Tanzania|Republic of Uganda',
    'Eastern Republic of Uruguay|Virgin Islands, U.S.|Virgin Islands of the United States',
    'Socialist Republic of Viet Nam|Republic of Zimbabwe',
  ],
  true,
);
// Short and inverted country names used in time-zone selectors.
aliases(
  AWAY,
  [
    'Samoa (American)|Caribbean NL|Congo (Dem. Rep.)|Central African Rep.|Congo (Rep.)',
    'South Georgia & the South Sandwich Islands|Heard Island & McDonald Islands',
    'Korea (North)|Korea (South)|St Martin (French)|St Maarten (Dutch)|Turks & Caicos Is',
    'French S. Terr.|Virgin Islands (UK)|Virgin Islands (US)|Samoa (western)',
  ],
  true,
);
aliases(AWAY, [
  'Riad|Al Ahsa|Qassim|Muharraq|Salmiya|Socotra|Cappadocia|Dahab|Fez|Joburg|Philly|D.C.|SF',
  'Santorini|Mykonos|Penang|Cebu|Rangoon|واشنطن|मुंबई|दिल्ली|NYC|N.Y.C.|Washington DC',
  'Washington D.C.|LA|Los Angeles|San Fran|San Francisco|Vegas|Rio|Quebec City',
  'Luxembourg City|Riyad|Mecca|Madinah|Medinah|Jidda|Jedda|Al Khobar|Khobar|Al Ain',
  'Ras Al Khaimah|Abu-Dhabi|Abudhabi|Dubai Marina|Duhok|Dohuk|Sulaymaniyah|Hawler',
  'Gaza City|Jenin|Al Quds|El Quds|East Jerusalem|El Gouna|Sharm El Sheikh|Sharm El Sheik',
  'Hurghada|Port Said|Homs|Sana’a|Marrakesh|Marrakech|Tangiers|Bangalore|Bombay|Calcutta',
  'Madras|Gurgaon|Benares|Saigon|Peking|Kiev|Astana|Nur Sultan|Dusseldorf|Frankfurt',
  'Frankfurt am Main|Munchen|Koln|Roma|Venezia|Firenze|Milano|Wien|Praha|Bruxelles|Brussel',
  'Lisboa|Sevilla|Saint Petersburg|St Petersburg|Kobenhavn|Krakow|Zürich|Moskva|Athina',
  'Kraków|دبي|أبوظبي|أبو ظبي|الرياض|جدة|القاهرة|بيروت|القدس|الدوحة|لندن|باريس|نيويورك',
  'الشارقة|تورنتو|اسطنبول|بغداد|دمشق|الكويت|تكساس',
]);
// These names need more context. Without vowels عمان is Amman or Oman.
for (const place of ['عمان', 'dead sea', 'البحر الميت']) add(place, HOME | AWAY);

// Never let cities called Bank, Mobile, Sim, Can or To rewrite financial terms.
// Qualified place names such as "Mobile, Alabama" are safe to resolve.
const ordinary = new Set(
  'airport bank best buy can central come date dinar esim goes holiday mobile much normal of police same say sim sterling time to'.split(
    ' ',
  ),
);
const shortRegions = new Set(['us', 'tx', 'dc']);
// Two-letter codes are safe as trailing qualifiers in "San Diego, CA".
// Don't treat words like "or", "in", "me" or "hi" as locations by themselves.
const label = ['', '@home', '@away', '@either'];
// Fetch the same public asset on every visit, independently of user input.
// If a question might contain a name in it, complete the lookup before
// displaying anything. A failed city download must not block other questions.
let missing = deferred?.mask;
const pending = new Error('Place index pending');
const citiesReady = deferred
  ?.load()
  .then(({ default: groups }) => {
    registerCities(groups);
    missing = null;
    return true;
  })
  .catch(() => false);

export function withLocations(ask, question) {
  try {
    return ask(question);
  } catch (error) {
    if (error !== pending) throw error;
    return citiesReady.then((ok) =>
      ok
        ? ask(question)
        : {
            status: 'clarify',
            title: 'Which country do you mean?',
            answer: 'The full city list could not load. Try the country name instead.',
            choices: [
              ['I’m outside Jordan', 'I’m outside Jordan.'],
              ['I’m in Jordan', 'I’m in Jordan.'],
            ],
            sources: [],
          },
    );
  }
}
function at(words, i) {
  const first = words[i];
  if (missing && first) {
    const slot = bucket(first);
    if (missing.charCodeAt(slot >>> 3) & (1 << (slot & 7))) throw pending;
  }
  const max = Math.min(widths.get(first) || 0, words.length - i);
  for (let n = max; n > 0; n--) {
    const key = n === 1 ? first : words.slice(i, i + n).join(' ');
    if (names.has(key)) return { key, size: n, side: names.get(key), region: regions.get(key) };
  }
}

// Allow the full city, state, country form as well as a two-letter state.
function usSuffix(words, i) {
  if (/^(?:us|usa)$/.test(words[i])) return 1;
  if (words[i] === 'united' && words[i + 1] === 'states')
    return words[i + 2] === 'of' && words[i + 3] === 'america' ? 4 : 2;
  if (words[i] === 'u' && words[i + 1] === 's') return words[i + 2] === 'a' ? 3 : 2;
  return 0;
}

// Longest contiguous names win, so "South Jordan" and "Salt Lake City" aren't
// evaluated as Jordan or Salt. Only look as far ahead as a known first word.
export function tagPlaces(q, evidence) {
  const words = q.split(' ');
  const marked = [];
  // Keep a reference to the matched dictionary name only. The temporary
  // token offset lets us distinguish the sender from the destination.
  function mark(key, side, qualifier) {
    if (evidence)
      evidence.push({
        key,
        side,
        home: side === HOME,
        ambiguous: side === (HOME | AWAY),
        region: regions.has(key),
        qualifier,
        offset: marked.length,
      });
    marked.push(label[side]);
  }
  for (let i = 0; i < words.length; ) {
    const start = i;
    const article = words[i] === 'the';
    // The Algerian city of In Salah and the phrase "in Salah Bey" overlap.
    const prep = words[i] === 'in' && !/^(?:in|from|to|near|visiting)$/.test(words[i - 1]);
    let place = prep ? undefined : at(words, i);
    if (!place && article) {
      place = at(words, i + 1);
      if (place) i++;
    }
    if (!place) {
      // Avoid reading "us" in "pay us" or "US dollars" as a destination.
      const abbrev =
        shortRegions.has(words[i]) &&
        /^(?:in|from|to|visiting|near)$/.test(words[i - 1]) &&
        !/^dollars?$/.test(words[i + 1]);
      if (abbrev) mark(words[i], AWAY);
      else marked.push(words[i]);
      i++;
      continue;
    }
    const end = i + place.size;
    const next = at(words, end);
    const trailingCode =
      (stateCodes.has(words[end]) || words[end] === 'us') &&
      (end === words.length - 1 ||
        usSuffix(words, end + 1) ||
        (!/^(?:in|hi|me|id|or|ok|us)$/.test(words[end]) &&
          /^(?:can|could|will|with|without|why|how|my|right|now|and|no|do|is)$/.test(
            words[end + 1],
          )));
    const qualifier = next?.region || (trailingCode ? AWAY : 0);
    const weak =
      ordinary.has(place.key) ||
      (place.key.length <= 2 &&
        /^[a-z]+$/.test(place.key) &&
        !place.region &&
        !['la', 'sf'].includes(place.key));
    if (qualifier && (!weak || /^(in|from|to|near)$/.test(words[start - 1]))) {
      const qualifierKey = next?.region ? next.key : words[end];
      mark(place.key, qualifier, qualifierKey);
      i = end + (next?.region ? next.size : 1);
      if (isUSState(qualifierKey)) i += usSuffix(words, i);
      else if (qualifier === AWAY && words[i] === 'us' && i === words.length - 1) i++;
      continue;
    }
    if (weak) {
      // "I'm in Mobile" needs context. "Mobile banking" is a service.
      if (
        end === words.length &&
        words[start - 1] === 'in' &&
        (start === 1 || /^(?:i am|im|we are|were|i live|currently) in /.test(q))
      )
        mark(place.key, HOME | AWAY);
      else marked.push(...words.slice(start, end));
    } else {
      mark(place.key, place.side);
    }
    i = end;
  }
  return marked.join(' ');
}

// A location can be the whole question. Account actions, unsupported questions
// and sensitive details have already been screened by the caller.
export function locationOnly(q, evidence) {
  const where = q
    .replace(/^(?:(?:hi+|hello|hey|what if|but|and) )+/, '')
    .replace(/ (?:pls|plz|thanks|thank you)$/, '')
    .replace(
      / (?:please help|help(?: me)?|what (?:should|can|do) (?:i|we) do(?: now)?|now what|what now)$/,
      '',
    )
    .replace(
      / (?:for (?:a|an|one|two|three|a few|\d{1,2}) (?:days?|weeks?|months?|years?)|this (?:week|weekend|month)|next month)$/,
      '',
    )
    .replace(/^(?:(?:im|i m|i am|we are|were|living|staying|working) )?(in .+) atm$/, '$1')
    .replace(/^(?:just (?:got|moved)|(?:i|we|ive|weve) (?:just )?moved) to /, 'in ')
    .replace(/^(.+) here$/, 'in $1')
    .replace(/^(?:just )?(?:landed|arrived) (?:in|at) /, 'in ')
    .replace(
      /^(?:im|i m|i am|we are|were|ill be|i will be|we will be) (?:currently |here |now |already |still )?(?:based |living |working |staying |located |going to be )?/,
      '',
    )
    .replace(
      /^(?:(?:i|we) (?:currently |now )?(?:live|work|stay|(?:just )?(?:landed|arrived))|currently) /,
      '',
    )
    .replace(
      /^(?:(?:i|we) (?:just )?(?:landed|arrived|got) |(?:going|moving|flying|travell?ing|heading) )to /,
      'in ',
    )
    .replace(
      /^(?:visiting (?:my |our )?(?:family|parents|friends?|relatives|brother|sister|mom|dad|mother|father|cousin|partner|wife|husband)|at (?:the |an? )?airport) in /,
      'in ',
    )
    .replace(/^at (.+) (?:international )?airport$/, 'in $1')
    .replace(/^(?:visiting|travell?ing in) /, 'in ')
    .replace(
      /^(?:on (?:a |my |our )?(?:(?:business|work|family|short) )?(?:trip|visit|holiday|vacation) (?:to|in)|on (?:my|our) way to|leaving for) /,
      'in ',
    )
    .replace(
      / (?:right now|now|rn|today|currently|at the moment|on holiday|on vacation|for work|on business|tomorrow|next week)$/,
      '',
    )
    .replace(/^in the state of /, 'in ');
  if (
    /^(?:abroad|overseas|outside (?:of )?(?:jordan|the kingdom|the country)|out of jordan)$/.test(
      where,
    )
  )
    return 'away';
  const place = tagPlaces(where, evidence);
  if (
    /^in (?:another|a different|a foreign|(?:@home|a) neighbou?ring) country(?: @away)?$/.test(
      place,
    )
  )
    return 'away';
  if (/^(?:in|near|at) @away(?: @away)*$/.test(place)) return 'away';
  if (/^(?:in |near |at )?@home(?: @home)*$/.test(place)) return 'home';
  if (/^(?:in |near |at )?@either$/.test(place)) return 'either';
  if (/^@away(?: @away)*$/.test(place)) return 'role';
}

// Recognize a complete short access question without assuming a bare
// "sign in" is a request to operate a real account.
const accessPlace = '(?:(?:in|from) @away|abroad|overseas)';
const accessTask =
  '(?:(?:how )?can (?:i|we) (?:still )?(?:log ?in|sign ?in)|do (?:i|we) (?:still )?need (?:international )?(?:data )?roaming|is (?:international )?(?:data )?roaming required)';
const askFrom = new RegExp('^' + accessTask + ' ' + accessPlace + '$');
const askIn = new RegExp(
  '^(?:(?:im|i am|we are|were|currently) )?' + accessPlace + ' (?:and )?' + accessTask + '$',
);
export function shortAccessQuestion(tagged) {
  return askIn.test(tagged) || askFrom.test(tagged);
}

// Choose a label only after the caller has classified the request. When
// several places are mentioned, require a clear traveler rather than
// presenting the recipient, origin or an example as the user's location.
export function matchedLocation(q, place, evidence) {
  if (place) {
    if (evidence.length !== 1) return;
    return locationLabel(evidence[0]);
  }
  const mentions = [];
  const words = tagPlaces(q, mentions).split(' ');
  const own = mentions.filter(({ offset, side }) => {
    if (side !== AWAY) return false;
    const prefix = words.slice(0, offset).join(' ');
    if (askFrom.test(prefix + ' @away')) return true;
    if (/^(?:in|near|at|visiting|from|going to|traveling to|travelling to)$/.test(prefix))
      return true;
    if (
      /\b(?:im|i m|i am|we are|were|i|we|ill be|i will be|we will be|currently|while) (?:(?:now|here|currently|just|still|already|based|living|staying|working|located|landed|arrived|live|stay|work|stuck|going to be) )*(?:in|near|at|visiting|(?:flying|heading|moving|travell?ing|going|travel|fly|move|go) to)$/.test(
        prefix,
      )
    )
      return true;
    // A person asking to use an app in a city is distinct from a person
    // paying an account in that city. Only take direct operating contexts.
    if (/\b(?:friend|recipient|payee|sister|brother|someone|they|he|she)\b/.test(prefix))
      return false;
    if (
      /\b(?:use|open|access|log (?:in ?to|in)|sign (?:in ?to|in)) (?:my |the |a )?(?:jordanian )?(?:cliq|mobile banking|online banking|(?:(?:bank|banking|wallet) )?app) (?:while )?in$/.test(
        prefix,
      )
    )
      return true;
    if (
      /\b(?:cliq|(?:my |the )?(?:(?:bank|banking|wallet) )?app) (?:(?:wont|will not|doesnt|does not|still) )?(?:work|open|load) in$/.test(
        prefix,
      )
    )
      return true;
    return (
      /\b(?:use|access|open|log into|log in to|check|send|pay|transfer)\b.{0,45}\bfrom$/.test(
        prefix,
      ) &&
      !/@away|\b(?:not|was|back|originally|returned|sister|friend|recipient|account|iban) from$/.test(
        prefix,
      ) &&
      !/^(?:bank|account|iban)$/.test(words[offset + 1])
    );
  });
  return own.length === 1 ? locationLabel(own[0]) : undefined;
}

// Clarifications are regular, complete follow-up questions. Only the static
// captions and queries below are displayed. No user text is copied into a link.
const prompts = {
  transfer: {
    title: 'How are you sending money?',
    answer:
      'Choose the question that fits your transfer. Opening your app abroad and paying an account in another country have different rules.',
    choices: [
      ['Use my banking app abroad', 'Can I use my banking app outside Jordan?'],
      ['Pay someone in Jordan with CliQ', 'Can I use CliQ from abroad to pay in Jordan?'],
      ['Pay a foreign account with CliQ', 'Can I pay a foreign account with CliQ?'],
    ],
  },
  home: {
    title: 'Payments in Jordan',
    answer: 'What would you like to do in Jordan?',
    choices: [
      ['Send money with CliQ', 'How do I send money with CliQ?'],
      ['Pay a bill', 'Where can I pay bills without an app?'],
      ['Transfer to a mobile wallet', 'Can I send money from my bank to a wallet?'],
    ],
  },
  role: {
    title: 'Where are you using your account?',
    answer: 'Are you there yourself, or is that where you want to send money?',
    choices: [
      ['I’m there now', 'I’m outside Jordan.'],
      ['I’m sending money there with CliQ', 'Can I pay a foreign account with CliQ?'],
    ],
  },
  either: {
    title: 'Is this place in Jordan?',
    answer: 'That name can refer to different places. Which one do you mean?',
    choices: [
      ['In Jordan', 'I’m in Jordan.'],
      ['Outside Jordan', 'I’m outside Jordan.'],
    ],
  },
  cliq: {
    title: 'Where are you using CliQ?',
    answer: 'That place name can refer to more than one country. Where are you opening your app?',
    choices: [
      ['In Jordan', 'What is CliQ in Jordan?'],
      ['Outside Jordan', 'Can I use CliQ while abroad?'],
    ],
  },
  recipient: {
    title: 'Where is the receiving account?',
    answer:
      'That place name can refer to more than one country. Which account are you asking about?',
    choices: [
      ['An account in Jordan', 'How do I send money with CliQ?'],
      ['An account outside Jordan', 'Can I pay a foreign account with CliQ?'],
    ],
  },
};
export function locationPrompt(q, place) {
  if (place && place !== 'away') return prompts[place];
  if (place) return;
  const s = tagPlaces(q);
  if (
    !/\b(?:cliq|banking|bank|wallet|jomopay|iban|efawateercom|apps?|roaming|sim|esim)\b/.test(s)
  ) {
    if (
      /\b(?:can|could|do|would|should) (?:i|we) (?:still )?(?:(?:send|transfer) money|pay someone)\b/.test(
        q,
      ) &&
      /\b(?:in @away|from @away|abroad|outside @home|overseas)\b/.test(s)
    )
      return prompts.transfer;
    return;
  }
  if (!/\b(?:in|from|to|visiting|near) @either\b/.test(s)) return;
  if (/\b(?:from|im in|i am in|i live in|working in) @away\b/.test(s)) return;
  if (!/\bcliq\b/.test(q)) return prompts.either;
  if (
    /\b(?:to (?:a |an )?(?:bank |account )?(?:in )?|(?:pay|cliq|to) (?:someone|somebody|(?:a|my|the) (?:friend|person|recipient|brother|sister|mother|father|family)) in )@either\b/.test(
      s,
    ) &&
    !/\b(?:flying|going|travell?ing|heading) to @either\b/.test(s)
  )
    return prompts.recipient;
  return prompts.cliq;
}
