// These labels are presentation only. A GeoNames match never establishes the
// reader's GPS position, network, bank, or entitlement to a service.
import { normalize } from './text.mjs';

const states = new Map(
  [
    'AL Alabama',
    'AK Alaska',
    'AZ Arizona',
    'AR Arkansas',
    'CA California',
    'CO Colorado',
    'CT Connecticut',
    'DE Delaware',
    'FL Florida',
    'GA Georgia',
    'HI Hawaii',
    'ID Idaho',
    'IL Illinois',
    'IN Indiana',
    'IA Iowa',
    'KS Kansas',
    'KY Kentucky',
    'LA Louisiana',
    'ME Maine',
    'MD Maryland',
    'MA Massachusetts',
    'MI Michigan',
    'MN Minnesota',
    'MS Mississippi',
    'MO Missouri',
    'MT Montana',
    'NE Nebraska',
    'NV Nevada',
    'NH New Hampshire',
    'NJ New Jersey',
    'NM New Mexico',
    'NY New York',
    'NC North Carolina',
    'ND North Dakota',
    'OH Ohio',
    'OK Oklahoma',
    'OR Oregon',
    'PA Pennsylvania',
    'RI Rhode Island',
    'SC South Carolina',
    'SD South Dakota',
    'TN Tennessee',
    'TX Texas',
    'UT Utah',
    'VT Vermont',
    'VA Virginia',
    'WA Washington',
    'WV West Virginia',
    'WI Wisconsin',
    'WY Wyoming',
    'DC District of Columbia',
  ].map((row) => [row.slice(0, 2), row.slice(3)]),
);
export const stateNames = [...states.values()];
export const stateCodes = new Set([...states.keys()].map((s) => s.toLowerCase()));
const byState = new Map(stateNames.map((name) => [normalize(name), name]));
for (const [code, name] of states) byState.set(code.toLowerCase(), name);

export const isUSState = (key) => byState.has(key);
const countryNames = new Map();
const countryKeys = new Map();
const localities = new Map();
const spellings = new Map();
const stateKeys = new Map();
const title = (name) => name.replace(/(^| )\p{L}/gu, (s) => s.toUpperCase());
const aliases = new Map();
for (const [code, names] of [
  ['US', 'us|u s|usa|u s a|the us|the states|america|united states of america'],
  ['GB', 'uk|u k|britain|great britain'],
  ['AE', 'uae|u a e|emirates'],
  ['SA', 'ksa|k s a|saudi'],
  ['NZ', 'nz'],
  ['JO', 'hashemite kingdom of jordan|al urdun'],
])
  for (const key of names.split('|')) aliases.set(key, code);
// Recognized subnational names can also qualify a shared city name.
const subdivisions = new Map([
  ['england', 'GB'],
  ['scotland', 'GB'],
  ['wales', 'GB'],
  ['northern ireland', 'GB'],
  ['ontario', 'CA'],
  ['quebec', 'CA'],
  ['british columbia', 'CA'],
  ['alberta', 'CA'],
  ['bali', 'ID'],
]);
const familiar = new Map([
  ['dc', 'Washington, DC, United States'],
  ['d c', 'Washington, DC, United States'],
  ['nyc', 'New York City, New York, United States'],
  ['n y c', 'New York City, New York, United States'],
  ['sf', 'San Francisco, California, United States'],
  ['washington dc', 'Washington, DC, United States'],
  ['washington d c', 'Washington, DC, United States'],
  ['philly', 'Philadelphia, Pennsylvania, United States'],
  ['san fran', 'San Francisco, California, United States'],
  ['la', 'LA'],
  ['england', 'England, United Kingdom'],
  ['scotland', 'Scotland, United Kingdom'],
  ['wales', 'Wales, United Kingdom'],
  ['northern ireland', 'Northern Ireland, United Kingdom'],
  ['eu', 'European Union'],
  ['gcc', 'GCC'],
  ['the gulf', 'The Gulf'],
]);

export function recordCountry(code, name, key) {
  countryNames.set(code, name);
  if (!key) return;
  if (!countryKeys.has(key)) countryKeys.set(key, code);
  else if (countryKeys.get(key) !== code) countryKeys.set(key, null);
}

export function recordCity(key, code, display, states) {
  if (!key) return;
  const current = localities.get(key);
  if (!current) localities.set(key, code);
  else if (current !== code && !current.split(' ').includes(code))
    localities.set(key, current + ' ' + code);
  if (display !== key) spellings.set(code + '|' + key, display);
  if (states) stateKeys.set(key, states);
}

function countryCode(key) {
  return aliases.get(key) || countryKeys.get(key);
}
function regionLabel(key) {
  const code = countryCode(key);
  const state = byState.get(key);
  if (state && code) return title(key); // Georgia can mean a state or a country.
  if (code) return countryNames.get(code);
  if (state) return state + ', United States';
  return familiar.get(key) || title(key);
}

export function locationLabel({ key, region, qualifier, home, ambiguous }) {
  if (!key) return;
  if (ambiguous) return title(key);
  const cityCodes = localities.get(key)?.split(' ') || [];
  const country = countryCode(qualifier) || subdivisions.get(qualifier);
  // Georgia is both a US state and a country. Use the city to distinguish
  // Atlanta, Georgia from Tbilisi, Georgia when that evidence is available.
  const state = country && cityCodes.includes(country) ? undefined : byState.get(qualifier);
  const qualified = state ? 'US' : country;
  if ((!qualified || qualified === 'US') && familiar.has(key)) return familiar.get(key);
  if (!qualifier && (region || aliases.has(key) || key === 'tx')) return regionLabel(key);
  if (region && !cityCodes.length) {
    if (qualified === 'US' && byState.has(key)) return byState.get(key) + ', United States';
    return regionLabel(key);
  }
  // With no qualifier, retain the shared name rather than guessing which
  // country the reader meant (e.g. London or Paris).
  if (!qualified && cityCodes.length > 1) return title(key);
  if (qualified && cityCodes.length && !cityCodes.includes(qualified))
    return regionLabel(qualifier);
  const code = qualified || cityCodes[0] || (home ? 'JO' : null);
  const city = spellings.get(code + '|' + key) || title(key);
  if (!code) return familiar.get(key) || city;
  const parts = [city];
  if (code === 'US') {
    const candidates =
      stateKeys
        .get(key)
        ?.split(' ')
        .map((k) => states.get(k)) || [];
    const chosen = state || (candidates.length === 1 ? candidates[0] : null);
    if (chosen && candidates.length && !candidates.includes(chosen)) return;
    if (chosen && chosen !== city) parts.push(chosen);
  }
  const nation = countryNames.get(code);
  if (nation && nation !== city) parts.push(nation);
  return parts.join(', ');
}
