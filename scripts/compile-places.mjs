// Run manually with the extracted GeoNames files. Neither CI nor visitors
// need the original files or an external service. See the README for provenance.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createReadStream, readFileSync, writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join } from 'node:path';
import { normalize } from '../docs/text.mjs';

const dir = process.argv[2];
if (!dir)
  throw Error(
    'Provide a directory with countryInfo.txt, cities15000.txt, JO.txt and alternateNamesV2.txt',
  );
const credits = [
  '// Generated with scripts/compile-places.mjs. Do not edit by hand.',
  '// Adapted names only from GeoNames, https://download.geonames.org/export/dump/',
  '// CC BY 4.0, https://creativecommons.org/licenses/by/4.0/',
];
function records(name) {
  const file = readFileSync(join(dir, name));
  credits.push('// ' + name + ' SHA-256 ' + createHash('sha256').update(file).digest('hex'));
  return file
    .toString('utf8')
    .split(/\r?\n/)
    .filter((row) => row && !row.startsWith('#'))
    .map((row) => row.split('\t'));
}

// Ignore the two retired country codes still present in this export.
const current = records('countryInfo.txt').filter(([code]) => !['CS', 'AN'].includes(code));
const countryIDs = new Map(current.map((row) => [row[16], row[0]]));
const countryNames = new Map(current.map((row) => [row[0], new Set()]));
const countries = current
  .map((row) => [row[0], row[4].trim(), row[5].trim(), row[15].split(/[-,]/)[0]])
  .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
const byCountry = new Map(countries.map(([code]) => [code, new Set()]));
assert.equal(byCountry.size, 250);
const cities = records('cities15000.txt');
const jordan = records('JO.txt').filter(
  (row) => row[6] === 'P' && !['PPLH', 'PPLQ'].includes(row[7]),
);
assert(cities.length > 30000 && jordan.length > 1500);
let excluded = 0;
const citiesById = new Map();
const languages = new Map(countries.map(([code, , , language]) => [code, language]));
function add(country, name) {
  const key = normalize(name);
  if (key && !/(?:\d\D*){4}/u.test(key) && key.length <= 88) byCountry.get(country).add(key);
}
for (const row of [...cities, ...jordan]) {
  const [, name, ascii, aliases, , , , type, country] = row;
  assert(byCountry.has(country) && name);
  // Some snapshots contain a duplicate marker with a URL instead of a name.
  if (/https?:|duplicate of/i.test(name + ' ' + ascii)) {
    excluded++;
    continue;
  }
  citiesById.set(row[0], row);
  add(country, name);
  add(country, ascii);
  // Include local script variants in Jordan and the region. For larger cities
  // and capitals elsewhere, keep native spellings alongside the Latin names.
  const local = [
    'JO',
    'PS',
    'LB',
    'SY',
    'IQ',
    'SA',
    'AE',
    'QA',
    'OM',
    'KW',
    'BH',
    'EG',
    'YE',
  ].includes(country);
  if (local || type === 'PPLC' || Number(row[14]) >= 100000) {
    for (const alias of aliases.split(',')) {
      if (alias.length < 2 || alias.length > 65) continue;
      if (
        /^[\p{Script=Arabic} \p{M}’-]+$/u.test(alias) ||
        (!local &&
          /^[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]+$/u.test(alias))
      )
        add(country, alias);
    }
  }
}

// English exonyms (e.g. Cologne for Köln) and the main local language of
// larger cities are often absent from the ASCII field. Stream the full export
// once at compile time and discard everything except matching place names.
const source = 'alternateNamesV2.txt';
const input = createReadStream(join(dir, source));
const digest = createHash('sha256');
input.on('data', (chunk) => digest.update(chunk));
for await (const line of createInterface({ input, crlfDelay: Infinity })) {
  const start = line.indexOf('\t') + 1;
  const id = line.slice(start, line.indexOf('\t', start));
  const row = citiesById.get(id);
  const code = countryIDs.get(id);
  if (!row && !code) continue;
  const [, , lang, name, , , colloquial, historic] = line.split('\t');
  if (colloquial || historic || !name || name.length > 65 || /https?:|duplicate of/i.test(name))
    continue;
  if (code) {
    // Keep common, formal and local country names, not postal or web codes.
    if (lang && ['en', 'ar', languages.get(code)].includes(lang) && !/[0-9/@]/.test(name)) {
      const key = normalize(name);
      if (key && !(key.length <= 3 && /^[a-z]+$/.test(key))) countryNames.get(code).add(key);
    }
    continue;
  }
  const large = row[7] === 'PPLC' || Number(row[14]) >= 100000;
  if (lang !== 'en' && !(large && lang && lang === languages.get(row[8]))) continue;
  if (name.length < 3 && /^[a-z. ]+$/i.test(name)) continue;
  add(row[8], name);
}
credits.push('// ' + source + ' SHA-256 ' + digest.digest('hex'));
const sorted = [...byCountry].map(([code, names]) => [code, [...names].sort()]);
const metadata = { cityRows: cities.length, excluded, jordanRows: jordan.length };
const lines = [
  ...credits,
  'export const placeStats = ' + JSON.stringify(metadata) + ';',
  'export const countries = [',
  ...countries.map(
    (row) => '  ' + JSON.stringify([...row, [...countryNames.get(row[0])].sort().join('|')]) + ',',
  ),
  '];',
  'export const cityGroups = [',
];
for (const [code, names] of sorted) {
  // Bounded lines make diffs reviewable and avoid a huge regex at runtime.
  for (let i = 0; i < names.length; i += 36)
    lines.push('  ' + JSON.stringify([code, names.slice(i, i + 36).join('|')]) + ',');
}
lines.push('];', '');
writeFileSync(new URL('../docs/place-data.mjs', import.meta.url), lines.join('\n'));
console.log({
  countries: countries.length,
  ...metadata,
  names: sorted.reduce((n, group) => n + group[1].length, 0),
});
