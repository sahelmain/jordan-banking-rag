import { buildIndex } from './retrieval.mjs';
import { withLocations } from './places.mjs';

export function createSearch(notes) {
  const search = buildIndex(notes);
  return (question) => withLocations(search, question);
}
