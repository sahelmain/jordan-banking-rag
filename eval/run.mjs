import { readFileSync } from 'node:fs';
import { strict as assert } from 'node:assert';
import { buildIndex, normalize } from '../docs/retrieval.mjs';
const load = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const corpus = load('../docs/knowledge.json');
const tests = load('./regression.json');
const ids = new Set(corpus.map((d) => d.id));
const examples = new Set(corpus.flatMap((d) => d.queries.map(normalize)));
const ask = buildIndex(corpus);
const results = [];
for (const { question, expected } of tests) {
  assert(expected === 'abstain' || ids.has(expected), expected);
  const result = ask(question);
  const actual = result.sources[0]?.id ?? 'abstain';
  results.push({
    question,
    expected,
    actual,
    match: expected === actual,
    example: examples.has(normalize(question)),
  });
}
const positives = results.filter((x) => x.expected !== 'abstain');
const negatives = results.filter((x) => x.expected === 'abstain');
const correct = positives.filter((x) => x.match).length;
const answered = positives.filter((x) => x.actual !== 'abstain').length;
const rejected = negatives.filter((x) => x.match).length;
const overlaps = results.filter((x) => x.example);
console.log('Correct first source', correct, 'of', positives.length);
console.log('Wrong source', answered - correct, '· Unanswered in scope', positives.length - answered);
console.log('Correct abstentions', rejected, 'of', negatives.length);
console.log('Normalized prompts shared with indexed examples', overlaps.length);
for (const x of results.filter((r) => !r.match || r.example))
  console.log(x.question, '| expected', x.expected, '| got', x.actual, x.example ? '(overlap)' : '');
if (process.argv.includes('--check')) {
  assert.equal(rejected, negatives.length, 'Unsupported question got a source');
  assert(correct / positives.length >= 0.8, 'Retrieval below the project regression floor');
}
