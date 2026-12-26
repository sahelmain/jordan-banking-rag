// Keep punctuation for the privacy screen. The index and its offline build use
// the same normalization, including for questions like "I'm in São Paulo".
export function canonicalText(s) {
  return s.normalize('NFKC').replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '');
}

export function normalize(s) {
  return canonicalText(s)
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\p{M}\u0640]+/gu, '')
    .replace(/['’]s\b/g, '')
    .replace(/['’‘ʼʻ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/ø/g, 'o')
    .replace(/ł/g, 'l')
    .replace(/[đð]/g, 'd')
    .replace(/æ/g, 'ae')
    .replace(/œ/g, 'oe')
    .replace(/[^\p{L}0-9]+/gu, ' ')
    .trim();
}
