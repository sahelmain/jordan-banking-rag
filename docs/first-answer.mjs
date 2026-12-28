// The build runs the same retrieval and safety checks on every published
// question. Exact public examples can answer from the first HTML response.
// New user text always goes through the full index. It is never saved here.
export function firstAnswer(notes, examples, load) {
  const ids = new Map(notes.map((note) => [note.id, note]));
  const known = new Map(
    examples.map(([q, keys]) => {
      if (keys.status === 'clarify') return [q, keys];
      const sources = keys.map((key) => ids.get(key));
      return [q, { status: 'answer', sources, answer: sources.map((note) => note.text).join(' ') }];
    }),
  );
  let search;
  const ready = load()
    .then((module) => {
      search = module.createSearch(notes);
      return search;
    })
    .catch(() => null);
  return (question) => {
    if (known.has(question)) return known.get(question);
    return search ? search(question) : ready.then((find) => find?.(question));
  };
}
