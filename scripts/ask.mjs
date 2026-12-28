import { readFileSync } from 'node:fs';
import { buildIndex } from '../docs/retrieval.mjs';
import { references } from '../docs/sources.mjs';
import { promptFor } from '../docs/grounding.mjs';
const docs = JSON.parse(readFileSync(new URL('../docs/knowledge.json', import.meta.url)));
const args = process.argv.slice(2);
const question = args
  .filter((arg) => arg !== '--prompt')
  .join(' ')
  .trim();
if (!question) {
  console.error('Usage: npm run ask -- "Can I use CliQ abroad?" [--prompt]');
  process.exitCode = 1;
} else {
  const result = buildIndex(docs)(question);
  if (result.location) console.log(result.location);
  console.log(result.answer);
  for (const source of result.sources.flatMap(references))
    console.log('\n' + source.source + '\n' + source.url);
  if (result.matches?.length) console.table(result.matches);
  if (args.includes('--prompt') && result.status === 'answer' && !result.omitQuestion) {
    console.log(promptFor(question, result));
  }
}
