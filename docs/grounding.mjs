// The guide owns the wording and source links. Only send supported
// questions and their retrieved notes to the browser model.
const passagePrompt = (question, note) => 'passage ' + note.text + ' question ' + question;
export function promptFor(question, result) {
  if (result.status !== 'answer' || result.omitQuestion || !result.sources.length)
    throw Error('Evidence required');
  return result.sources.map((note) => passagePrompt(question, note)).join('\n');
}

const splitNote = (text) => text.split(/(?<=[.!?])\s+/);
export function modelRequest(question, result) {
  if (result.status !== 'answer' || result.omitQuestion || !result.sources.length) return null;
  return {
    question,
    passages: result.sources.map((note) => ({
      id: note.id,
      prompt: passagePrompt(question, note),
      sentences: splitNote(note.text),
    })),
  };
}

// Select an offset in a trusted string, never a model-written string. Keep
// both sides of a comparison and every condition, date, and warning in view.
export function focusRange(note, generation, position = 0, question = '') {
  const match = generation?.match;
  const focus = generation?.focus?.[position];
  if (note.topic === 'travel' || ['cliq-limit', 'cliq-fees'].includes(note.id)) return null;
  if (
    match?.id !== note.id ||
    !Number.isFinite(match.confidence) ||
    !(match.confidence >= 0.6 && match.confidence <= 1)
  )
    return null;
  if (
    focus?.supported !== true ||
    !Number.isFinite(focus.confidence) ||
    !Number.isInteger(focus.index) ||
    !(focus.confidence >= 0.7 && focus.confidence <= 1)
  )
    return null;
  const lines = splitNote(note.text);
  if (lines.length < 2 || focus.index < 0 || focus.index >= lines.length) return null;
  // For delayed transfers the sender and recipient have different next
  // steps. Never infer which role someone has from an ambiguous delay.
  if (note.id === 'cliq-missing' && focus.index !== 0) {
    const sent =
      /\b(?:i (?:sent|paid|transferred|cliqed)|i(?:'m| am) the sender|left my account|my account was debited)\b/i.test(
        question,
      );
    const received =
      /\b(?:sent (?:it )?to me|sent me|i (?:didn['’]?t|never|haven['’]?t) (?:get|receive|got|received)|i(?:'m| am) the recipient)\b/i.test(
        question,
      );
    if (sent === received || (sent ? focus.index !== 2 : focus.index !== 1)) return null;
  }
  const line = lines[focus.index];
  const start = note.text.indexOf(line);
  return [start, start + line.length];
}

// Utility for validating complete excerpts and evaluating source coverage.
// Accept complete sentences in source order with only whitespace or smart-quote
// differences. A clause, reordered words or a new number cannot pass this check.
const canonical = (value) => value.trim().replace(/\s+/g, ' ').replace(/[’‘]/g, "'");
const sentences = (value) => canonical(value).split(/(?<=[.!?])\s+/);
const condition =
  /\b(?:no|not|never|cannot|without|before|after|only|unless|may|might|some|eligible|participating|participates|if|consent|guaranteed|must|require|requires)\b/i;

export function extractAnswer(draft, result) {
  if (
    result.status !== 'answer' ||
    typeof draft !== 'string' ||
    !draft.trim() ||
    draft.length > result.answer.length + 16
  )
    return null;
  const proposed = sentences(draft);
  const accepted = [];
  for (const note of result.sources) {
    const original = note.text.split(/(?<=[.!?])\s+/);
    const start = accepted.length;
    for (const line of original) {
      if (canonical(line) === proposed[accepted.length]) accepted.push(line);
      else if (condition.test(line)) return null;
    }
    // Keep dates, amounts and bank qualifications with their guidance.
    if (
      (note.topic === 'travel' || ['cliq-fees', 'cliq-limit'].includes(note.id)) &&
      accepted.length - start !== original.length
    )
      return null;
    // Do not lose one of the services in a comparison.
    if (accepted.length === start) return null;
  }
  if (accepted.length !== proposed.length) return null;
  return accepted.join(' ');
}
export const supported = (draft, result) => extractAnswer(draft, result) !== null;
