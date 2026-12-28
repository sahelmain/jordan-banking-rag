import { readFileSync } from 'node:fs';
import { cityGroups, countries } from '../docs/city-index.mjs';
import { normalize } from '../docs/text.mjs';
import { bucket } from '../docs/prefix.mjs';

// Keep Jordan, country names, capitals and prefixes common in the guide
// available in the first search bundle. Every other prefix is checked before answering.
export function splitLocations(knowledge) {
  const familiar = new Set(
    normalize(
      [
        knowledge,
        // These build-time vocabulary hints affect scheduling only.
        // Neither example files nor questions become location records.
        ...[
          'model/examples.txt',
          'model/variations.txt',
          'model/colloquial.txt',
          'docs/everyday.mjs',
          'docs/retrieval.mjs',
        ].map((file) => readFileSync(new URL('../' + file, import.meta.url), 'utf8')),
        'hi hey i im my mine we us u ur you hes her he she they them our someone everybody somebody',
        'hello ok thx pls plz rn actually even tell me about what does do should how when where get got here',
        ...countries.flatMap(([, name, capital]) => [name, capital]),
        'can could should would still wait waiting arrive never know guys they them i sent me my clik click',
        'friend sister brother he she they have nothing didnt got whats im in what why using want abroad outside',
        'texas chicago dallas london dubai jeddah la sydney miami toronto istanbul sao tokyo',
      ].join(' '),
    )
      .split(' ')
      .map(bucket),
  );
  const mask = new Uint8Array(8192);
  const initial = [],
    rest = [];
  for (const [code, names, ...metadata] of cityGroups) {
    const here = [],
      later = [];
    for (const key of names.split('|')) {
      const slot = bucket(normalize(key).split(' ', 1)[0]);
      if (code === 'JO' || familiar.has(slot)) here.push(key);
      else {
        mask[slot >>> 3] |= 1 << (slot & 7);
        later.push(key);
      }
    }
    if (here.length) initial.push([code, here.join('|'), ...metadata]);
    if (later.length) rest.push([code, later.join('|'), ...metadata]);
  }
  const source = [
    'export const countries=' + JSON.stringify(countries) + ';',
    'export const cityGroups=' + JSON.stringify(initial) + ';',
    'export const deferred={mask:atob("' +
      Buffer.from(mask).toString('base64') +
      '"),load:()=>import("./cities.mjs")};',
  ].join('\n');
  const cities =
    '// Adapted GeoNames names, CC BY 4.0. See README.md.\nexport default ' +
    JSON.stringify(rest) +
    ';\n';
  return { source, cities };
}
