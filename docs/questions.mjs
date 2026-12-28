import { normalize } from './text.mjs';

// Retain the previous service card prompts for instant lookup when typed.
// The topic filters show each question exactly once, using the catalog below.
export const previousServiceCards = [
  ['cliq-send', 'wallet-lost-phone', 'bills-channels', 'iban-format'],
  ['cliq-return', 'wallet-bank', 'bills-categories', 'iban-name'],
  ['cliq-wrong-recipient', 'wallet-close', 'bills-app', 'iban-purpose'],
  ['cliq-alias', 'wallet-request', 'bills-availability', 'iban-status'],
  ['cliq-unregistered', 'wallet-basic-phone', 'bills-channels', 'iban-format'],
];
export const exampleLinks = [
  ['#outside-jordan', 'I’m outside Jordan.'],
  ['#lubbock-example', 'I’m in Lubbock.'],
  ['#city-example', 'I’m in São Paulo, Brazil.'],
  ['#country-example', 'I’m in Japan. Can I use CliQ to pay someone in Amman?'],
  ['#which-place', 'I’m in Safi.'],
  ['#banking-abroad', 'Can I use CliQ while abroad?'],
  ['#send-abroad', 'Can I send money abroad with CliQ?'],
];
export const abroadPrompts = [
  'What if I don’t have roaming?',
  'Can I use CliQ from abroad to pay in Jordan?',
  'Can I pay a foreign account with CliQ?',
];
export const abroadRelated = [
  'Why did the CBJ restrict access to banking apps abroad?',
  'When will Jordan lift the overseas banking restrictions?',
  'Which currencies does CliQ accept?',
  'What if a CliQ transfer never arrives?',
  'What if I send money to the wrong person?',
  'I lost my phone abroad. How can I freeze my wallet?',
];
export const cliqRelated = [
  'How do I know they received my CliQ transfer?',
  'What if I sent CliQ to the wrong person?',
];

// Each catalogue entry is a real question. Choosing one submits it to the
// same retrieval and safety checks as typing it into the main form.
const labels = {
  'cliq-missing': 'My CliQ transfer hasn’t arrived. What should I do?',
  'cliq-wrong-recipient': 'What if I sent CliQ to the wrong person?',
  'cliq-confirmation': 'How do I know they received my CliQ transfer?',
  'wallet-registration': 'How do I open a mobile wallet online?',
  'iban-purpose': 'What is an IBAN?',
};
const hints = {
  'cliq-missing':
    'waiting delayed late pending stuck missing transaction arrive received receive trace track',
  'cliq-wrong-recipient': 'wrong person mistake accidental',
  'cliq-fees': 'cost commission charge pricing free',
  'cliq-limit': 'maximum limit max amount cap ceiling',
  'cliq-send': 'send transfer money friend someone',
  'cliq-registration': 'started setup register',
  'cliq-currency': 'overseas international foreign cross border country currency',
  'cliq-availability': 'weekend hours time',
  'bills-categories': 'water electricity telecom utilities',
  'wallet-lost-phone': 'stolen lost phone',
  'wallet-count': 'two many wallets number maximum',
  'wallet-cardless-atm': 'atm cardless cash machine',
  'iban-format': 'jo length digits letters bank branch',
  'wallet-transfer-help': 'delayed pending waiting missing transaction wrong account',
  'wallet-registration': 'create register',
  'travel-access': 'travel abroad overseas outside Jordan login',
  'travel-support': 'roaming sim support',
};

export function makeQuestions(docs, topics) {
  const order = Object.keys(topics);
  const all = docs.map(({ id, topic, queries, title }) => {
    const question = labels[id] || queries.find((q) => q.endsWith('?')) || title;
    const lead = normalize([question, topics[topic]].join(' '));
    const words = normalize([title, ...queries].join(' '));
    return {
      id,
      topic,
      question,
      normalized: normalize(question),
      lead: lead.split(' '),
      words: words.split(' '),
      tags: hints[id]?.split(' ') || [],
    };
  });
  all.sort((a, b) => order.indexOf(a.topic) - order.indexOf(b.topic));
  const byId = new Map(all.map((item) => [item.id, item]));
  const quick = [
    byId.get('cliq-missing'),
    byId.get('cliq-wrong-recipient'),
    { topic: 'travel', question: 'Can I use CliQ while abroad?' },
    byId.get('wallet-registration'),
    byId.get('bills-categories'),
    byId.get('iban-purpose'),
  ];
  return { all, quick };
}

// Prefixes support partial words while typing. This ranks buttons only.
// It never decides which source to show as an answer.
export function findQuestions(items, input) {
  const query = normalize(input).replace(/\b(?:cli q|clik|click)\b/g, 'cliq');
  const terms = new Set(
    query
      .split(' ')
      .filter(
        (word) =>
          word.length >= 2 &&
          !/^(?:a|an|the|any|can|could|should|would|my|to|from|in|of|on|for|and|it|that|with|this|me|is|are|did|do|does|how|what|if|when|where|why|im|have|has|still)$/.test(
            word,
          ),
      ),
  );
  if (!terms.size) return items;
  return items
    .map((item) => {
      if (item.normalized === query) return { item, score: Number.MAX_SAFE_INTEGER };
      let score = 0;
      for (const term of terms) {
        if (item.tags.some((word) => word.startsWith(term))) score += 4;
        else if (item.lead.some((word) => word.startsWith(term))) score += 3;
        else if (item.words.some((word) => word.startsWith(term))) score++;
      }
      return { item, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .map(({ item }) => item);
}
