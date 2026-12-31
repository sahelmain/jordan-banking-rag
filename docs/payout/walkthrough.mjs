// All values are integer fils. The walkthrough uses fictional prices and codes.
import { key } from '../order-check/check.mjs';
export const parcels = Object.freeze(
  [41500, 36500, 9500, 9500, 9500, 13500].map((gross, i) =>
    Object.freeze({
      code: 'AM-' + (101 + i),
      gross,
      fee: 1500,
      day: i === 5 ? 2 : 1,
      net: gross - 1500,
    }),
  ),
);
export const total = (rows, key = 'net') => rows.reduce((s, p) => s + p[key], 0);
export const num = (n) => {
  if (!Number.isSafeInteger(n)) throw Error('Use integer fils.');
  const abs = Math.abs(n);
  return (
    (n < 0 ? '−' : '') +
    Math.floor(abs / 1000) +
    (abs % 1000
      ? '.' +
        String(abs % 1000)
          .padStart(3, '0')
          .replace(/0+$/, '')
      : '')
  );
};
export const jd = (n) => num(n) + ' JD';
export function western(s) {
  return String(s)
    .replace(/[٠-٩۰-۹]/g, (v) => String(v.charCodeAt(0) - (v.charCodeAt(0) >= 1776 ? 1776 : 1632)))
    .replace(/٫/g, '.');
}
export function money(text) {
  const match = /^(0|[1-9]\d{0,5})(?:\.(\d{1,3}))?$/.exec(western(text).trim());
  if (!match) throw Error('Use a positive amount with up to three decimal places, like 91.250.');
  const value = Number(match[1]) * 1000 + Number((match[2] || '').padEnd(3, '0'));
  if (value < 1) throw Error('Enter more than zero.');
  return value;
}
export function explain(rows, amount) {
  if (!Array.isArray(rows) || rows.length > 18 || !Number.isSafeInteger(amount) || amount < 0)
    throw Error('Use up to 18 whole parcels and a nonnegative total in fils.');
  const ids = new Set();
  for (const row of rows) {
    if (
      typeof row?.code !== 'string' ||
      key(row.code) !== row.code ||
      ids.has(row.code) ||
      !Number.isSafeInteger(row.net) ||
      row.net <= 0 ||
      row.net > 999999999
    )
      throw Error('Check parcel IDs and amounts.');
    ids.add(row.code);
  }
  const maskCount = new Array(rows.length).fill(0),
    examples = [];
  let count = 0;
  function visit(i, left, mask) {
    if (!left) {
      count++;
      const selected = rows.filter((r, j) => {
        if (mask & (1 << j)) {
          maskCount[j]++;
          return true;
        }
        return false;
      });
      if (examples.length < 6) examples.push(selected.map((r) => r.code));
      return;
    }
    if (i === rows.length || left < 0) return;
    visit(i + 1, left - rows[i].net, mask | (1 << i));
    visit(i + 1, left, mask);
  }
  visit(0, amount, 0);
  const pick = (fn) => (count ? rows.filter((_, i) => fn(maskCount[i])).map((r) => r.code) : []);
  return {
    count,
    examples,
    always: pick((k) => k === count),
    maybe: pick((k) => k > 0 && k < count),
    absent: pick((k) => !k),
  };
}
export function scenario(stage, carry = 'AM-104', choice = 'short') {
  if (
    ![0, 1, 2, 3].includes(stage) ||
    !['AM-103', 'AM-104', 'AM-105'].includes(carry) ||
    !['short', 'all', 'pending'].includes(choice)
  )
    throw Error('Unknown demo state.');
  const first = parcels.filter((p) => p.day === 1),
    later = parcels.filter((p) => p.day === 2);
  const carried = first.find((p) => p.code === carry);
  const due = stage < 2 ? first : [carried, ...later];
  const transfers = [{ ref: 'P-081', amount: 91000, posted: true }];
  if (stage >= 2)
    transfers.push({
      ref: 'P-082',
      amount: choice === 'short' ? 12000 : 20000,
      posted: choice !== 'pending',
    });
  if (stage === 3 && choice === 'short')
    transfers.push({ ref: 'P-083', amount: 8000, posted: true });
  if (stage === 3 && choice === 'pending') transfers[1].posted = true;
  const credits = stage < 2 ? transfers : transfers.slice(1),
    posted = total(
      credits.filter((c) => c.posted),
      'amount',
    );
  const pending = total(
    credits.filter((c) => !c.posted),
    'amount',
  );
  const delta = total(due) - posted;
  return {
    stage,
    carry,
    choice,
    due,
    first,
    later,
    carried,
    credits,
    transfers,
    gross: total(parcels, 'gross'),
    fees: total(parcels, 'fee'),
    dueTotal: total(due),
    laterTotal: total(later),
    posted,
    pending,
    delta,
    net: total(parcels),
    toDate: total(
      transfers.filter((c) => c.posted),
      'amount',
    ),
    solutions: explain(due, posted),
    complete: stage >= 2 && delta === 0,
  };
}
export function slip(credit, included, later = [], ar = false) {
  const join = (ids) => (ids.length ? ids.join(ar ? '، ' : ', ') : '—');
  if (ar) {
    return [
      'الدفعة: ' + credit.ref,
      'الصافي: ' +
        num(credit.amount)
          .replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)])
          .replace('.', '٫') +
        ' د.أ',
      'يشمل: ' + join(included),
      'مؤجل للغد: ' + join(later),
    ].join('\n');
  }
  return [
    'Payout: ' + credit.ref,
    'Net: ' + jd(credit.amount),
    'Includes: ' + join(included),
    'Due tomorrow: ' + join(later),
  ].join('\n');
}
export function sampleDoc(carry = 'AM-104', ar = false) {
  const { first, credits } = scenario(0, carry);
  return slip(
    credits[0],
    first.filter((p) => p.code !== carry).map((p) => p.code),
    [carry],
    ar,
  );
}
// Strict two-language template only. Resolve a first-day document against the known credit.
// Reject extra fields, unlinked payouts and duplicate assignments. No arbitrary prose inference.
export function readDoc(raw) {
  if (
    typeof raw !== 'string' ||
    raw.length > 480 ||
    /[\u0000-\u0009\u000b\u000c\u000e-\u001f\u007f\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(
      raw,
    )
  )
    throw Error('Keep the four sample lines and use plain text.');
  const lines = western(raw)
    .trim()
    .split(/\r?\n/)
    .map((s) => s.trim());
  const ar = lines[0].startsWith('الدفعة');
  const labels = ar
    ? ['الدفعة', 'الصافي', 'يشمل', 'مؤجل للغد']
    : ['Payout', 'Net', 'Includes', 'Due tomorrow'];
  if (lines.length !== 4 || !lines.every((s, i) => s.startsWith(labels[i] + ':')))
    throw Error('Keep all four headings in the sample format.');
  const [ref, rawAmount, lineA, lineB] = lines.map((l, i) => l.slice(labels[i].length + 1).trim());
  const s = scenario(0);
  if (ref !== s.credits[0].ref)
    throw Error('The reference must match the P-081 credit. Check the payout before continuing.');
  const unit = ar ? ' د.أ' : ' JD';
  if (!rawAmount.endsWith(unit)) throw Error('Use the same currency as the sample.');
  const value = money(rawAmount.slice(0, -unit.length));
  if (value !== s.posted)
    throw Error('The statement total and the 91 JD credit differ. Ask for a corrected statement.');
  const codes = (l) => (l === '—' ? [] : l.split(/[,،]/).map((x) => x.trim()));
  const paid = codes(lineA),
    later = codes(lineB),
    all = paid.concat(later);
  if (all.some((x) => !s.first.some((p) => p.code === x)))
    throw Error('Only AM-101 through AM-105 are due in this batch.');
  if (new Set(all).size !== all.length)
    throw Error('A parcel appears twice. Ask which entry is correct.');
  if (all.length !== s.first.length)
    throw Error('The reply leaves a parcel unexplained. Ask for the full breakdown.');
  if (total(s.first.filter((p) => paid.includes(p.code))) !== value || later.length !== 1)
    throw Error('The listed parcels do not add up to 91 JD after fees. Check the IDs.');
  return { ref, value, paid, carry: later[0], ar };
}
// Only a tiny versioned summary is portable. Never re-render imported text or trust totals in a file.
export function saveCase(s) {
  if (s.stage === 0) throw Error('Review a statement first.');
  return JSON.stringify(
    { version: 'JPG-DEMO-1', stage: s.stage, carry: s.carry, choice: s.choice },
    null,
    2,
  );
}
export function loadCase(text) {
  const bad = 'Choose a Payout Check sample file saved from this demo.';
  if (typeof text !== 'string' || text.length > 300) throw Error(bad);
  let c;
  try {
    c = JSON.parse(text);
  } catch {
    throw Error(bad);
  }
  if (
    !c ||
    typeof c !== 'object' ||
    c.version !== 'JPG-DEMO-1' ||
    !Object.keys(c)
      .sort()
      .every((v, i) => ['carry', 'choice', 'stage', 'version'][i] === v) ||
    Object.keys(c).length !== 4 ||
    ![1, 2, 3].includes(c.stage) ||
    !['short', 'all', 'pending'].includes(c.choice) ||
    !['AM-103', 'AM-104', 'AM-105'].includes(c.carry) ||
    (c.stage === 1 && c.choice !== 'short') ||
    (c.stage === 3 && c.choice === 'all')
  )
    throw Error(bad);
  return scenario(c.stage, c.carry, c.choice);
}
export function batch(input) {
  if (typeof input !== 'string' || !input.trim() || input.length > 240)
    throw Error('Enter between 1 and 18 net amounts.');
  const parts = input.trim().split(/\s+/);
  if (parts.length > 18) throw Error('Use up to 18 amounts in this small batch.');
  return parts.map((v, i) => ({ code: 'AM-' + String(i + 1).padStart(3, '0'), net: money(v) }));
}
