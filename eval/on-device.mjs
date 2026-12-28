// Separate end-to-end source selection, the model's independent topic
// prediction, and whether an emphasized sentence answers the question.
// These are development examples. A score measures this set only.
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import wabt from 'wabt';
import { createGenerator } from '../bankrag/generator.mjs';
import { buildIndex } from '../docs/retrieval.mjs';
import { modelRequest, focusRange } from '../docs/grounding.mjs';

const read = (name) => readFileSync(new URL(name, import.meta.url));
const notes = JSON.parse(read('../docs/knowledge.json'));
const ask = buildIndex(notes);
const wat = (await wabt()).parseWat('matrix.wat', read('../bankrag/matrix.wat').toString());
wat.validate();
const kernel = wat.toBinary({}).buffer;
wat.destroy();
// A developer can review a new checkpoint without replacing the one served by Pages.
const weights = Uint8Array.from(
  process.argv[2] ? readFileSync(process.argv[2]) : read('../model/guide.bin'),
).buffer;
const model = await createGenerator(weights, kernel);
console.log('Model', weights.byteLength, 'bytes ·', model.backend);

for (const name of ['everyday', 'followup', 'contrast', 'boundaries']) {
  let total = 0,
    correct = 0,
    generated = 0,
    agreed = 0,
    marked = 0;
  for (const { expected, questions } of JSON.parse(read(name + '.json'))) {
    for (const q of questions) {
      const result = ask(q);
      const ids = result.sources.map((d) => d.id);
      total++;
      if ((ids.join('+') || result.status) === expected.join('+')) correct++;
      const request = modelRequest(q, result);
      if (!request) {
        assert(result.status !== 'answer' || result.omitQuestion);
        continue;
      }
      const gen = model.generate(request);
      generated++;
      if (gen.match.id === expected[0]) agreed++;
      let highlighted = false;
      for (const [i, note] of result.sources.entries()) {
        const range = focusRange(note, gen, i, q);
        if (!range) continue;
        const sentence = note.text.slice(...range);
        assert(request.passages[i].sentences.includes(sentence));
        assert.equal(gen.match.id, note.id);
        assert(gen.focus[i].supported);
        assert(!highlighted);
        highlighted = true;
        marked++;
      }
      assert.equal(result.answer, result.sources.map((d) => d.text).join(' '));
    }
  }
  console.log(name, { total, correct, generated, agreed, marked });
  assert.equal(correct, total);
  if (name === 'boundaries') assert.equal(generated, 0);
  if (name === 'everyday') assert(agreed > 0 && marked > 0);
}

// Isolate sentence selection by supplying each note directly. A separate
// retrieval count is exact ID agreement and does not award partial credit.
let reviewed = 0,
  target = 0,
  shown = 0,
  relevant = 0;
for (const row of read('sentences.txt').toString().split(/\r?\n/)) {
  if (!row || row.startsWith('#')) continue;
  const [id, allowed, ...words] = row.split(' ');
  const question = words.join(' ');
  const note = notes.find((n) => n.id === id);
  const request = modelRequest(question, { status: 'answer', sources: [note] });
  const gen = model.generate(request);
  reviewed++;
  if (ask(question).sources[0]?.id === id) target++;
  if (focusRange(note, gen, 0, question)) {
    shown++;
    if (allowed.includes(String(1 + gen.focus[0].index))) relevant++;
    else console.log('Review emphasis', question);
  }
}
console.log('Sentence checks', { reviewed, target, shown, relevant });
assert(shown > 0);
assert.equal(relevant, shown, 'Review highlighted sentences before publishing');
