// Exercise the complete checked-in place index against the public ask function.
// This detects routing regressions. It cannot verify the underlying geography.
import { readFileSync } from 'node:fs';
import { countries, cityGroups } from '../docs/place-data.mjs';
import { buildIndex, normalize } from '../docs/retrieval.mjs';

const docs = JSON.parse(readFileSync(new URL('../docs/knowledge.json', import.meta.url)));
const ask = buildIndex(docs);
const labels = new Map(countries.map(([code, name]) => [code, name]));
let checks = 0;
let failures = 0;
let entries = 0;
// Compare the words independently of accents, state insertions and
// abbreviation spacing (for example, "D.C." and "DC").
const compact = (value) => normalize(value).replaceAll(' ', '');
function check(question, expected, location) {
  checks++;
  const result = ask(question);
  const ids = result.sources.map((note) => note.id);
  const actual = ids.join('+') || result.title || result.status;
  const label = compact(result.location || '');
  const correctLabel = location
    ? label.includes(compact(location.name)) && label.endsWith(compact(location.country))
    : !label;
  if (
    actual === expected &&
    correctLabel &&
    result.sources.every((note) => result.answer.includes(note.text))
  )
    return;
  if (++failures <= 15) console.error({ question, expected, actual, location: result.location });
}
function probe(name, code, countryOnly = false) {
  const domestic = code === 'JO';
  const country = labels.get(code);
  const place = countryOnly ? name : name + ', ' + country;
  const label = { name, country };
  check('I’m in ' + place + '.', domestic ? 'Payments in Jordan' : 'travel-access', label);
  check(
    'I’m in ' + place + '. Can I use CliQ to pay someone in Amman?',
    domestic ? 'cliq-send' : 'travel-access+cliq-currency',
    domestic ? undefined : label,
  );
  check(
    'Can I send money to a bank in ' + place + ' with CliQ?',
    domestic ? 'cliq-send' : 'cliq-currency',
  );
}

for (const [code, name, capital] of countries) {
  probe(name, code, true);
  if (capital) probe(capital, code);
}
for (const [code, group] of cityGroups) {
  for (const name of group.split('|')) {
    entries++;
    probe(name, code);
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
