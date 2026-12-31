// Smoke-test what Pages actually receives, including the compiled SIMD
// kernel, versioned assets and the independently fingerprinted checkpoint.
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { checkSnapshot } from './check-snapshot.mjs';
import { init } from '../dist/worker.mjs';
import { createSearch } from '../dist/search.mjs';
import { modelRequest, focusRange } from '../docs/grounding.mjs';
const text = (path) => readFile('dist/' + path, 'utf8');
const html = await text('index.html');
const start = await text('start.mjs');
const search = await text('search.mjs');
const version = html.match(/name="guide-version" content="([a-f0-9]{12})"/)?.[1];
assert(version);
await checkSnapshot(version);
// Confirm the deployed file contains every activity, including the shared
// artwork and UI that the templates supply at build time.
for (const target of [
  'practice-sale',
  'order-check',
  'payout-check',
  'split-the-fare',
  'study',
  'questions',
])
  assert(html.includes('href="#' + target + '"'), 'Missing guide link ' + target);
for (const id of [
  'first-decision',
  'fare-start',
  'study-begin',
  'study-export',
  'question',
  'taxi-car',
])
  assert.equal(html.split('id="' + id + '"').length - 1, 1, 'Expected one ' + id);
for (const id of ['orders-view', 'orders-template', 'editor', 'inspector', 'pack', 'history'])
  assert.equal(html.split('id="' + id + '"').length - 1, 1, 'Expected one ' + id);
assert(!/<!-- (?:practice|fare|study|drawings|order-check) -->|<iframe/i.test(html));
assert(html.includes('.activity-intro') && html.includes('.scene-bar'));
assert(html.includes('<script type="module" async src="start.mjs?v=' + version + '"'));
assert(html.includes(await text('app.mjs')));
assert(html.includes('search.mjs?v=' + version));
assert(html.includes('payout.mjs?v=' + version));
const payout = await text('payout.mjs');
for (const page of ['check', 'tracker', 'reader', 'issues', 'couriers', 'forecast'])
  assert(payout.includes('#payout-' + page), 'Missing Payout Check view ' + page);
assert(
  !/tesseract-core-|pdf\.worker\.mjs|\.traineddata\.gz/.test(html),
  'Keep document models off the initial guide',
);
assert(
  !/localStorage|sessionStorage|indexedDB|sendBeacon|XMLHttpRequest/.test(payout),
  'Keep seller records in this tab only',
);
assert(search.includes('cities.mjs?v=' + version));
assert(start.includes('worker.mjs?v=' + version));
assert(
  !/huggingface\.co|wllama|qwen3|id="enable"/i.test(html + start + (await text('worker.mjs'))),
);
const model = Uint8Array.from(await readFile('dist/guide.bin')).buffer;
const hash = createHash('sha256').update(new Uint8Array(model)).digest('hex');
assert(start.includes(hash) && start.includes(String(model.byteLength)));
const card = await readFile('model/README.md', 'utf8');
assert(card.includes(hash), 'The model documentation must describe the deployed weights');
assert(card.includes(model.byteLength.toLocaleString('en-US') + ' bytes'));
const engine = await init(model);
const ask = createSearch(JSON.parse(await text('knowledge.json')));
for (const [q, key, place] of [
  ['I’m in Bandung', 'travel-access'],
  ['Still waiting for the cliq transaction to arrive', 'cliq-missing'],
  ['im in texas', 'travel-access', 'Texas, United States'],
  ['im in lubbock', 'travel-access', 'Lubbock, Texas, United States'],
  ['I’m in São Paulo, Brazil.', 'travel-access', 'São Paulo, Brazil'],
  ['How long is an IBAN in Jordan?', 'iban-format'],
]) {
  const result = await ask(q);
  assert.equal(result.sources[0].id, key, q);
  if (place) assert.equal(result.location, place, q);
  const prediction = engine.generate(modelRequest(q, result));
  const offset = focusRange(result.sources[0], prediction, 0, q);
  if (key === 'iban-format')
    assert.equal(result.sources[0].text.slice(...offset), 'A Jordanian IBAN has 30 characters.');
  if (key === 'travel-access') assert.equal(offset, null);
}
console.log('Compiled guide, model and offline cache passed', version);
