// A small bilingual nearest-neighbour model. Only public field names are fitted.
// Unknown or competing headings are left for a person to map, never guessed from a number.
import { columns, field, labels, readRecord } from './records.mjs';

const training = {
  courier:
    'courier|courier name|carrier|carrier name|delivery company|shipping partner|شركة التوصيل|شركة الشحن|شركة النقل|المندوب|الناقل|شركة توصيل|شركة البريد',
  parcel:
    'parcel|parcel ID|order code|order no|order number|order ID|awb|tracking number|shipment|shipment id|tracking code|parcel code|package no|رقم الطلب|الطرد|رقم الطرد|رقم الشحنة|كود الطلب|الطلب|بوليصة الشحن|رقم التتبع',
  ref: 'ref|payout|batch|payout code|reference|bank reference|ref no|batch id|transfer ref|transaction reference|transfer id|settlement ref|payment reference|payout number|رقم المرجع|مرجع|الدفعة|رقم الدفعة|رقم التحويل|مرجع الحوالة|مرجع الدفع|رقم الحوالة|رقم التسوية|رقم الحركة|المرجع',
  gross:
    'gross|cash|collected|amount collected|collected amount|cash collected|gross value|cod|cod amount|collection amount|order value|total cash|التحصيل|المبلغ المحصل|مبلغ التحصيل|المبلغ المستلم|المبلغ الإجمالي|قيمة الطلب|قيمة التحصيل|المحصل|قيمة البضاعة',
  fee: 'fee|fees|charge|charges|delivery fee|delivery charge|shipping fee|courier fee|shipping cost|delivery cost|service fees|الرسوم|رسوم|تكلفة التوصيل|أجرة التوصيل|رسوم التوصيل|أجور التوصيل|رسوم الشحن|كلفة الشحن|بدل التوصيل',
  net: 'net|net payout|net amount|net value|after fees|الصافي|صافي المستحق|صافي المبلغ|صافي التحصيل',
  zone: 'zone|area|destination|delivery area|city|region|district|governorate|المنطقة|منطقة|الوجهة|المدينة|المحافظة|منطقة التوصيل',
  delivered:
    'delivered|attempt date|delivery date|date delivered|date of delivery|delivered on|تاريخ التسليم|تاريخ التوصيل|تاريخ المحاولة',
  due: 'due|payout due|due date|expected date|expected payment date|scheduled date|settlement due|تاريخ الاستحقاق|تاريخ التسوية|موعد الدفع|تاريخ التحويل المتوقع',
  outcome:
    'outcome|result|delivery outcome|delivery status|shipment status|النتيجة|نتيجة التوصيل|حالة الشحنة|حالة التسليم|حالة التوصيل',
  date: 'date|credit date|transaction date|value date|posting date|payment date|posted on|تاريخ القيد|تاريخ التحويل|التاريخ|تاريخ الدفع|تاريخ الحركة',
  amount:
    'amount|credit|credited|deposit|paid amount|credit amount|amount paid|transfer amount|incoming amount|payment amount|المبلغ|قيمة الحوالة|المبلغ المقيد|المبلغ المودع|مبلغ التحويل|مبلغ الدفعة',
  status:
    'status|credit status|transfer status|posting status|payment status|transaction status|الحالة|حالة القيد|حالة الحوالة|حالة الدفعة|حالة التحويل',
  promised:
    'promised|new date|rescheduled|promised date|new due date|deferred until|pay on|carry forward to|مؤجل إلى|موعد الدفع الجديد|تاريخ الدفع الجديد|تاريخ الاستحقاق الجديد|التاريخ الجديد',
};
const clean = (s) =>
  s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064b-\u065f\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ی/g, 'ي')
    .replace(/ک/g, 'ك')
    .replace(/[_\.()#\/-]/g, ' ')
    .trim()
    .replace(/(?:\b(?:jd|jod)\b|د\s*ا)$/gi, '')
    .trim()
    .replace(/\s+/g, ' ');
function grams(s) {
  const features = new Set();
  for (const word of s.split(' ')) {
    const token = '^' + word + '$';
    for (let n = 2; n <= 3; n++)
      for (let i = 0; i + n <= token.length; i++) features.add(token.slice(i, i + n));
  }
  return features;
}
const vocab = new Map(),
  docs = [];
for (const [key, list] of Object.entries(training)) {
  for (const raw of new Set([key, labels[key], ...list.split('|')])) {
    const term = clean(raw);
    if (!term || docs.some((d) => d.term === term && d.key === key)) continue;
    const features = grams(term);
    for (const g of features) vocab.set(g, (vocab.get(g) || 0) + 1);
    docs.push({ key, term, features });
  }
}
const weight = (g) => 1 + Math.log((docs.length + 1) / ((vocab.get(g) || 0) + 1));
const mass = (grams) => Array.from(grams).reduce((s, g) => s + weight(g), 0);
for (const d of docs) d.norm = mass(d.features);
const known = new Map(docs.map((d) => [d.term, d.key]));
// A fragment such as "name" or "total" does not identify a field by itself.
const fragments = new Set(docs.flatMap((d) => d.term.split(' ')));
const remap = (kind, k) => {
  if (kind === 'deliveries' && k === 'status') return 'outcome';
  if (kind === 'credits' && k === 'net') return 'amount';
  if (kind === 'promises' && k === 'due') return 'promised';
  return k;
};
export function heading(raw, kind) {
  if (typeof raw !== 'string' || raw.length > 55 || !Object.hasOwn(columns, kind)) return null;
  const term = clean(raw),
    names = columns[kind];
  const accept = (k) => names.includes(k) || (k === 'net' && names.includes('fee'));
  const result = (key, inferred) => (accept(key) ? { key, inferred } : null);
  if (known.has(term)) return result(remap(kind, known.get(term)), false);
  if (fragments.has(term) || term.length < 4 || /[\d٠-٩]/.test(term)) return null;
  const query = grams(term),
    norm = mass(query),
    scores = new Map();
  for (const d of docs) {
    let shared = 0;
    for (const g of d.features) if (query.has(g)) shared += weight(g);
    const score = shared / Math.sqrt(norm * d.norm),
      key = remap(kind, d.key);
    if (score > (scores.get(key) || 0)) scores.set(key, score);
  }
  const [first, second] = [...scores.entries()].sort((a, b) => b[1] - a[1]);
  if (!first || first[1] < 0.58 || first[1] - (second?.[1] || 0) < 0.115) return null;
  return result(first[0], true);
}
export function checkCandidate(kind, candidate) {
  try {
    const row = readRecord(kind, candidate.values);
    if (
      candidate.values.net !== undefined &&
      field('net', candidate.values.net) !== row.gross - row.fee
    )
      throw Error('The printed net differs from the collected amount less the fee.');
    return { row };
  } catch (e) {
    return { error: e.message };
  }
}
const lineLimit = 800;
const separators = ['\t', '|', ';', ',', '،'];
const rtl = /[\u0600-\u06ff]/;
export function readText(kind, source) {
  if (!Object.hasOwn(columns, kind)) throw Error('Choose a record type.');
  if (typeof source !== 'string' || !source.trim() || source.length > 160000)
    throw Error('Use 1 to 160,000 characters of masked text.');
  const lines = source
    .normalize('NFKC')
    .replace(/^\ufeff/, '')
    .replace(/\r\n?/g, '\n')
    .split('\n')
    .map((raw, i) => ({ raw: raw.trim(), number: i + 1 }))
    .filter((l) => l.raw);
  if (lines.length > 3600 || lines.some((l) => l.raw.length > 2000))
    throw Error('Split this file into smaller batches with one short line per item.');
  if (
    lines.some((l) =>
      /\b(?:usd|eur|gbp|sar|kwd|aed|qar|egp|cad|chf|jpy|omr|bhd|ils)\b|[$€£¥₪]|دولار|يورو|ريال|درهم/i.test(
        l.raw,
      ),
    )
  )
    throw Error('Only JD records are supported. Check the currency in the file.');
  const found = [],
    omitted = [],
    inferred = new Set();
  const results = new Map();
  function name(s) {
    if (!results.has(s)) results.set(s, heading(s, kind));
    const h = results.get(s);
    if (h?.inferred) inferred.add(s + ' → ' + labels[h.key]);
    return h?.key;
  }
  function append(values, lines) {
    if (found.length >= lineLimit) throw Error('Review up to 800 records at once.');
    found.push({
      values,
      source: lines.map((l) => l.raw).join('\n'),
      line: lines[0].number,
      lastLine: lines.at(-1).number,
    });
  }
  const parts = (s, sep) => s.split(sep).map((v) => v.trim().replace(/^"([^"]*)"$/, '$1'));
  // Preserve cells and reject unknown columns, rather than silently shifting money by a column.
  let sep, header, top;
  for (const l of lines.slice(0, 12)) {
    for (const token of separators) {
      if (!l.raw.includes(token) || l.raw.includes(':')) continue;
      const cols = parts(l.raw, token);
      if (cols.length > 22) continue;
      const keys = cols.map(name);
      if (keys.filter(Boolean).length < 2) continue;
      if (keys.includes(undefined) || new Set(keys).size !== keys.length)
        throw Error(
          'Line ' +
            l.number +
            ' has an unknown or repeated heading. Use the example headings and remove any extra columns.',
        );
      sep = token;
      header = keys;
      top = l;
      break;
    }
    if (header) break;
  }
  if (header) {
    for (const l of lines) {
      if (l.number < top.number) {
        omitted.push(l);
        continue;
      }
      if (l === top || l.raw === top.raw) continue;
      const cells = parts(l.raw, sep);
      if (cells.length !== header.length || cells.some((t) => t.includes('"')))
        throw Error(
          'Check the columns on line ' +
            l.number +
            '. Use simple text cells without embedded separators.',
        );
      append(Object.fromEntries(header.map((key, i) => [key, cells[i]])), [l]);
    }
  } else {
    const shared = {},
      context = new Map();
    const mode = kind === 'statements' ? ['courier', 'ref'] : ['courier'];
    let values = {},
      evidence = [];
    function flush() {
      if (Object.keys(values).some((k) => !mode.includes(k)))
        append(
          { ...shared, ...values },
          [...context.values(), ...evidence]
            .sort((a, b) => a.number - b.number)
            .filter((l, i, a) => !i || l !== a[i - 1]),
        );
      values = {};
      evidence = [];
    }
    const classify = (raw) => {
      const match = raw.match(/^(.{1,55}?)\s*[:=：]\s*(.+)$/);
      if (match) {
        const k = name(match[1]);
        if (k) return [k, match[2].trim()];
        if (rtl.test(match[2])) {
          const rk = name(match[2]);
          if (rk) return [rk, match[1].trim()];
        }
        return null;
      }
      // OCR often drops a colon. Only match a complete heading with a separate value.
      const tokens = raw.split(/\s+/);
      for (let n = Math.min(tokens.length - 1, 4); n > 0; n--) {
        const label = tokens.slice(0, n).join(' ');
        if (!known.has(clean(label))) continue;
        const key = name(label);
        if (key) return [key, tokens.slice(n).join(' ')];
      }
      return null;
    };
    for (const l of lines) {
      let skipped = false;
      for (const raw of l.raw
        .split(/[|\t;؛]/)
        .map((t) => t.trim())
        .filter(Boolean)) {
        const pair = classify(raw);
        if (!pair) {
          skipped = true;
          continue;
        }
        const [k, v] = pair;
        if (mode.includes(k)) {
          if (Object.keys(values).length && (k in shared || k === 'courier')) flush();
          if (k === 'courier') {
            delete shared.ref;
            context.delete('ref');
          }
          shared[k] = v;
          context.set(k, l);
        } else {
          if (Object.hasOwn(values, k)) flush();
          values[k] = v;
          evidence.push(l);
        }
      }
      if (skipped) omitted.push(l);
    }
    flush();
  }
  if (!found.length)
    throw Error(
      'No field groups found. Edit the extracted text to match a sample, or enter the record by hand.',
    );

  return { found, omitted, inferred: [...inferred] };
}
