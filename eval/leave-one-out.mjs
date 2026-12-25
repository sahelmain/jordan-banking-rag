import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { buildIndex, normalize } from '../docs/retrieval.mjs';

// Remove the test phrasing from the document before both indexing and ranking.
// Rebuild the index so the test question cannot influence term frequencies.
const docs = JSON.parse(readFileSync(new URL('../docs/knowledge.json', import.meta.url)));
const totals = { correct: 0, abstained: 0, incorrect: 0 };
for (const doc of docs) {
  for (const question of doc.queries) {
    const corpus = docs.map((d) => ({
      ...d,
      queries: d.queries.filter((q) => normalize(q) !== normalize(question)),
    }));
    const result = buildIndex(corpus)(question);
    const found = result.sources[0]?.id;
    const outcome = found === doc.id ? 'correct' : found ? 'incorrect' : 'abstained';
    totals[outcome]++;
    if (process.argv.includes('--verbose') && outcome !== 'correct')
      console.log(doc.id, question, '→', found ?? result.status);
  }
}
const count = Object.values(totals).reduce((a, b) => a + b, 0);
console.log('Phrasing holdbacks:', count, totals);
console.log('Top source accuracy:', ((totals.correct * 100) / count).toFixed(1) + '%');
if (process.argv.includes('--check')) {
  assert(totals.correct / count >= 0.85, 'Review the withheld examples before publishing.');
  assert(totals.incorrect / count <= 0.05, 'Wrong sources exceeded the project threshold.');
}
