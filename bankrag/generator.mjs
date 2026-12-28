import { createEngine } from './t5.mjs';

// Greedy text generation. Only a complete generated search phrase that maps
// back to an indexed topic can be used. Reject novel text, never render it.
function rewrite(model, dictionary, question) {
  const next = model.decoder(model.encode('find ' + question));
  let last = 0,
    confidence = 1;
  const sequence = [];
  for (let i = 0; i < 16; i++) {
    const logits = next(last);
    let high = -Infinity;
    for (let k = 0; k < logits.length; k++)
      if (logits[k] > high) {
        last = k;
        high = logits[k];
      }
    let mass = 0;
    for (const score of logits) mass += Math.exp(score - high);
    confidence = Math.min(confidence, 1 / mass);
    sequence.push(last);
    if (last === 1) {
      const id = dictionary.get(sequence.join(','));
      return { id: id && id !== 'other' ? id : null, confidence };
    }
  }
  return { id: null, confidence: 0 };
}

// A model may be confident on a word with multiple meanings. Require
// separate support from terms distinctive to the proposed sentence.
function agrees(words, evidence, index) {
  const scores = evidence.map((terms) =>
    words.reduce((score, w) => score + (Object.hasOwn(terms, w) ? terms[w] : 0), 0),
  );
  return scores.every((score, i) => i === index || score < scores[index]);
}

// Generate a one-based position conditioned on the retrieved passage.
// Decode only positions that exist in this note.
function select(model, { id, prompt, sentences }, question) {
  const evidence = model.support[id];
  if (sentences.length < 2 || evidence?.length !== sentences.length) return null;
  const input = model.encode(prompt);
  if (input.length >= 192) return null;
  const first = model.decoder(input)(0);
  const scores = sentences.map((_, i) => first[model.encode(String(i + 1))[0]]);
  const best = Math.max(...scores);
  const index = scores.indexOf(best);
  const mass = scores.reduce((s, t) => s + Math.exp(t - best), 0);
  const words = [
    ...new Set(
      question
        .normalize('NFKD')
        .toLowerCase()
        .replace(/['’‘ʼʻ]/g, '')
        .match(/[a-z0-9]+/g) || [],
    ),
  ];
  return { index, confidence: 1 / mass, supported: agrees(words, evidence, index) };
}

export async function createGenerator(bytes, wasm) {
  const engine = await createEngine(bytes, wasm);
  const dictionary = new Map(
    Object.entries(engine.phrases).map(([id, phrase]) => [engine.encode(phrase).join(','), id]),
  );
  return {
    backend: engine.backend,
    generate({ question, passages }) {
      const match = rewrite(engine, dictionary, question);
      return {
        match,
        focus: passages.map((p) =>
          p.id === match.id && match.confidence >= 0.6 ? select(engine, p, question) : null,
        ),
      };
    },
  };
}
