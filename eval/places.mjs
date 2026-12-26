// Exercise the complete checked-in place index against the public ask function.
// This detects routing regressions. It cannot verify the underlying geography.
import { readFileSync } from 'node:fs';
import { countries, cityGroups } from '../docs/place-data.mjs';
import { buildIndex } from '../docs/retrieval.mjs';

const docs = JSON.parse(readFileSync(new URL('../docs/knowledge.json', import.meta.url)));
const ask = buildIndex(docs);
const labels = new Map(countries.map(([code, name]) => [code, name]));
let checks = 0;
let failures = 0;
let entries = 0;
function check(question, expected) {
  checks++;
  const result = ask(question);
  const ids = result.sources.map((note) => note.id);
  const actual = ids.join('+') || result.title || result.status;
  if (actual === expected && result.sources.every((note) => result.answer.includes(note.text)))
    return;
  if (++failures <= 15) console.error({ question, expected, actual });
}
function probe(place, domestic) {
  check('I’m in ' + place + '.', domestic ? 'Payments in Jordan' : 'travel-access');
  check(
    'I’m in ' + place + '. Can I use CliQ to pay someone in Amman?',
    domestic ? 'cliq-send' : 'travel-access+cliq-currency',
  );
  check(
    'Can I send money to a bank in ' + place + ' with CliQ?',
    domestic ? 'cliq-send' : 'cliq-currency',
  );
}

for (const [code, name, capital] of countries) {
  probe(name, code === 'JO');
  if (capital) probe(capital + ', ' + name, code === 'JO');
}
for (const [code, group] of cityGroups) {
  for (const name of group.split('|')) {
    entries++;
    probe(name + ', ' + labels.get(code), code === 'JO');
  }
}
console.log(
  labels.size,
  'country and territory entries,',
  entries,
  'locality-name and country pairs',
);
console.log(checks - failures, 'of', checks, 'location checks passed');
if (failures) process.exitCode = 1;
