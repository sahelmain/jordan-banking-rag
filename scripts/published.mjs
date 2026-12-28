import { references } from '../docs/sources.mjs';
import { buildIndex, topics, trustedSource } from '../docs/retrieval.mjs';
import {
  makeQuestions,
  previousServiceCards,
  exampleLinks,
  abroadPrompts,
  abroadRelated,
  cliqRelated,
} from '../docs/questions.mjs';

// Prepare exact button text only. A changed question must pass through full
// retrieval again. Keep answers as IDs so there is only one copy of each note.
export function publishedExamples(notes) {
  const { all, quick } = makeQuestions(notes, topics);
  const ask = buildIndex(notes);
  const prompts = new Set([
    ...[...all, ...quick].map(({ question }) => question),
    ...previousServiceCards.flat().map((id) => notes.find((note) => note.id === id).queries[0]),
    ...exampleLinks.map(([, question]) => question),
    ...abroadPrompts,
    ...abroadRelated,
    ...cliqRelated,
  ]);
  const examples = [];
  for (const question of prompts) {
    const result = ask(question);
    if (result.status === 'clarify' && result.choices?.length && !result.sources.length) {
      // A place name can have two meanings. Include its disambiguation
      // buttons and their follow-ups without waiting for the city index.
      for (const [, choice] of result.choices) prompts.add(choice);
      examples.push([question, result]);
      continue;
    }
    if (
      result.status !== 'answer' ||
      result.omitQuestion ||
      !result.sources.length ||
      !result.sources.flatMap(references).every(trustedSource)
    )
      throw Error('Invalid published question: ' + question);
    const entry = [question, result.sources.map((note) => note.id)];
    if (result.location) entry.push(result.location);
    examples.push(entry);
  }
  return examples;
}
