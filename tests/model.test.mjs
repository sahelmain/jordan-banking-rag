import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import wabt from 'wabt';
import { createGenerator } from '../bankrag/generator.mjs';
import { buildIndex } from '../docs/retrieval.mjs';
import { modelRequest, focusRange } from '../docs/grounding.mjs';

const source = (file) => readFileSync(new URL('../' + file, import.meta.url));
const notes = JSON.parse(source('docs/knowledge.json'));
const search = buildIndex(notes);
const bytes = Uint8Array.from(source('model/guide.bin')).buffer;
const wat = (await wabt()).parseWat('matrix.wat', source('bankrag/matrix.wat').toString());
wat.validate();
const kernel = wat.toBinary({}).buffer;
wat.destroy();

test('Compact browser checkpoint decodes on both SIMD and plain JavaScript', async () => {
  const simd = await createGenerator(bytes, kernel);
  const plain = await createGenerator(bytes, null);
  assert.equal(simd.backend, 'simd');
  assert.equal(plain.backend, 'js');
  for (const [q, id, line] of [
    ['How long is an IBAN in Jordan?', 'iban-format', 0],
    ['How do I know they received my CliQ transfer?', 'cliq-confirmation', 1],
    ['How many mobile wallets can I have?', 'wallet-count', 0],
    ['Can I check a bill amount before paying?', 'bills-inquiry', 0],
    ['Does CliQ work on Fridays?', 'cliq-availability', 1],
  ]) {
    const result = search(q);
    const request = modelRequest(q, result);
    const fast = simd.generate(request);
    const slow = plain.generate(request);
    for (const prediction of [fast, slow]) {
      assert.equal(prediction.match.id, id, q);
      const target = result.sources[0];
      const [start, end] = focusRange(target, prediction, 0, q);
      assert.equal(target.text.slice(start, end), request.passages[0].sentences[line], q);
    }
    assert(Math.abs(fast.match.confidence - slow.match.confidence) < 0.0001);
  }
});

test('Bad SIMD falls back to JS, while missing weights fail closed', async () => {
  const model = await createGenerator(bytes, new Uint8Array([0, 1, 2, 3]));
  assert.equal(model.backend, 'js');
  await assert.rejects(createGenerator(bytes.slice(0, 96), null));
  await assert.rejects(createGenerator(new ArrayBuffer(64), null));
});

test('No prompts for private, numeric, account, unsupported or ambiguous requests', () => {
  for (const q of [
    'My PIN is 0000. Has the transfer arrived?',
    'Please access my bank account',
    'How much money is in my account?',
    'How much does my own bank charge for CliQ?',
    'Can I reverse a payment?',
    'Are Jordanian IBANs 28 or 30 characters?',
    'I received 70 JD by CliQ. Can I refund 20 JD?',
    'Still waiting for the transfer to arrive',
  ])
    assert.equal(modelRequest(q, search(q)), null, q);
});

test('No model text, links, new numbers, malformed indices, weak or conflicting evidence', () => {
  const note = notes.find((x) => x.id === 'iban-format');
  const make = (match = {}, focus = {}) => ({
    match: { id: note.id, confidence: 0.98, ...match },
    focus: [{ index: 0, confidence: 0.99, supported: true, ...focus }],
  });
  for (const generation of [
    null,
    {},
    make({ id: 'cliq-send' }),
    make({ confidence: 0.3 }),
    make({ confidence: 1.1 }),
    ...[Infinity, NaN, -1, 500, 0.2, '0', undefined].map((index) => make({}, { index })),
    make({}, { confidence: 0.1 }),
    make({}, { confidence: NaN }),
    make({}, { supported: false }),
  ])
    assert.equal(focusRange(note, generation), null);
  const [a, b] = focusRange(note, make({}, { draft: '999 digits. https://example.invalid' }));
  assert.equal(note.text.slice(a, b), 'A Jordanian IBAN has 30 characters.');
  for (const d of notes.filter(
    (x) => x.topic === 'travel' || ['cliq-limit', 'cliq-fees'].includes(x.id),
  ))
    assert.equal(focusRange(d, make({ id: d.id })), null);
  const missing = notes.find((x) => x.id === 'cliq-missing');
  for (const index of [1, 2]) {
    const gen = make({ id: missing.id }, { index });
    assert.equal(
      focusRange(missing, gen, 0, 'Still waiting for the CliQ transaction to arrive'),
      null,
    );
    assert.equal(
      focusRange(missing, gen, 0, index === 1 ? 'I sent the money' : 'They sent it to me'),
      null,
    );
  }
});
