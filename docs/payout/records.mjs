// Seller inputs never leave this module as HTML. Monetary values are integer fils.
import { num, western } from './walkthrough.mjs';
import { key } from '../order-check/check.mjs';

export const columns = {
  deliveries: ['courier', 'parcel', 'zone', 'delivered', 'due', 'gross', 'fee', 'outcome'],
  statements: ['courier', 'ref', 'parcel', 'gross', 'fee'],
  credits: ['courier', 'ref', 'date', 'amount', 'status'],
  promises: ['courier', 'parcel', 'promised'],
};
export const kinds = Object.keys(columns);
export const labels = {
  deliveries: 'Deliveries',
  statements: 'Statements',
  credits: 'Credits',
  promises: 'Promises',
  courier: 'Courier',
  parcel: 'Parcel ID',
  ref: 'Payout ref',
  zone: 'Area',
  delivered: 'Attempt date',
  due: 'Due date',
  gross: 'Collected',
  fee: 'Fee',
  outcome: 'Outcome',
  date: 'Credit date',
  amount: 'Amount',
  status: 'Credit status',
  promised: 'New due date',
  net: 'Net',
};
export const maxRows = 2000;
export const blankLedger = () => Object.fromEntries(kinds.map((k) => [k, []]));
export const dayMS = 86400000;
export const days = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / dayMS);
export const shift = (date, n) => new Date(Date.parse(date) + n * dayMS).toISOString().slice(0, 10);
const ammanDay = new Intl.DateTimeFormat('en-US', {
  timeZone: 'Asia/Amman',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
export function localDay(now = new Date()) {
  const parts = ammanDay.formatToParts(now);
  const d = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return d.year + '-' + d.month + '-' + d.day;
}
export function validDate(v) {
  const day = western(v).trim();
  if (
    !/^(19[7-9]\d|20\d\d|21[0-9]\d)-\d\d-\d\d$/.test(day) ||
    !Number.isFinite(Date.parse(day)) ||
    shift(day, 0) !== day
  )
    throw Error('Use an actual date in YYYY-MM-DD format.');
  return day;
}
export function fils(v, zero = false) {
  const val = western(v)
    .trim()
    .replace(/^(?:JOD|JD|د\.?أ\.?|دينار)\s*/i, '')
    .replace(/\s*(?:JOD|JD|د\.?أ\.?|دينار)$/i, '')
    .trim();
  if (!/^(0|[1-9]\d{0,5})(\.\d{1,3})?$/.test(val))
    throw Error('Use JD with up to three decimals and no separators for thousands.');
  const [whole, part = ''] = val.split('.');
  const value = Number(whole) * 1000 + Number(part.padEnd(3, '0'));
  if (!zero && !value) throw Error('Enter an amount above zero.');
  return value;
}
const allowed = {
  outcome: {
    delivered: 'delivered',
    failed: 'failed',
    returned: 'returned',
    'تم التسليم': 'delivered',
    تسليم: 'delivered',
    'تم التوصيل': 'delivered',
    مرتجع: 'returned',
    معاد: 'returned',
    فشل: 'failed',
    'تعذر التسليم': 'failed',
    'لم يتم التسليم': 'failed',
  },
  status: {
    posted: 'posted',
    pending: 'pending',
    reversed: 'reversed',
    مقيد: 'posted',
    مكتمل: 'posted',
    مكتملة: 'posted',
    مودع: 'posted',
    'قيد الانتظار': 'pending',
    معلق: 'pending',
    معلقة: 'pending',
    معكوس: 'reversed',
    ملغى: 'reversed',
    معكوسة: 'reversed',
  },
};
export function field(name, raw) {
  if (
    typeof raw !== 'string' ||
    raw.length > 90 ||
    /[\x00-\x1f\x7f\u061c\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(raw)
  )
    throw Error('Use short, plain values only.');
  const v = western(raw.normalize('NFKC').trim()).replace(/ +/g, ' ');
  if (name === 'courier' || name === 'zone') {
    if (!/^[\p{L}0-9][\p{L}\p{M}0-9 _-]{0,28}$/u.test(v) || /\d{7}/.test(v) || !/\p{L}/u.test(v))
      throw Error('Use a short courier alias or area with letters. Leave out personal details.');
    return v;
  }
  if (name === 'ref' || name === 'parcel') return key(v).toUpperCase();
  if (name === 'gross' || name === 'fee' || name === 'amount' || name === 'net')
    return fils(v, name !== 'amount');
  if (name === 'outcome' || name === 'status') {
    const map = allowed[name],
      txt = v.toLowerCase();
    if (Object.hasOwn(map, txt)) return map[txt];
    throw Error(
      name === 'outcome'
        ? 'Use delivered, failed or returned.'
        : 'Use posted, pending or reversed.',
    );
  }
  return validDate(v);
}
export function readRecord(kind, record) {
  if (!kinds.includes(kind) || !record || typeof record !== 'object' || Array.isArray(record))
    throw Error('Choose one record type.');
  const row = {};
  for (const name of columns[kind]) {
    try {
      row[name] = field(name, record[name]);
    } catch (e) {
      throw Error(labels[name] + ' — ' + e.message);
    }
  }
  if (kind === 'deliveries') {
    if (row.due < row.delivered) throw Error('The due date precedes the delivery attempt.');
    if (row.outcome !== 'delivered' && (row.gross || row.fee))
      throw Error(
        'Use zero cash and fee for failed or returned attempts. Keep return charges separate.',
      );
  }
  if (kind === 'statements' || (kind === 'deliveries' && row.outcome === 'delivered')) {
    if (!row.gross || row.fee >= row.gross)
      throw Error('The delivered parcel must have a positive net amount.');
  }
  return row;
}
export function formatRecord(kind, row) {
  return Object.fromEntries(
    columns[kind].map((c) => [c, typeof row[c] === 'number' ? num(row[c]) : row[c]]),
  );
}
export const keyOf = (courier, value) => courier.toLowerCase() + '|' + value;
export const byParcel = (row) => keyOf(row.courier, row.parcel);
export function checkLedger(source) {
  if (
    !source ||
    typeof source !== 'object' ||
    Array.isArray(source) ||
    Object.keys(source).length !== kinds.length
  )
    throw Error('Use all four record lists.');
  const result = blankLedger();
  for (const k of kinds) {
    if (!Array.isArray(source[k]) || source[k].length > maxRows)
      throw Error(labels[k] + ' must be a list of up to ' + maxRows + ' rows.');
    result[k] = source[k].map((row, i) => {
      try {
        if (
          !row ||
          Object.keys(row).length !== columns[k].length ||
          columns[k].some((name) => !Object.hasOwn(row, name))
        )
          throw Error('Unexpected fields.');
        const clean = readRecord(k, formatRecord(k, row));
        if (columns[k].some((name) => clean[name] !== row[name]))
          throw Error('Record format changed.');
        return clean;
      } catch (e) {
        throw Error(labels[k] + ' · row ' + (i + 1) + ' — ' + e.message);
      }
    });
  }
  return result;
}
export const rowCount = (book) => kinds.reduce((n, k) => n + book[k].length, 0);
export function saveBook(book, demo) {
  return JSON.stringify(
    { format: 'Jordan Pay Guide / payouts / 1', fictional: demo, records: checkLedger(book) },
    null,
    1,
  );
}
export function restoreBook(text) {
  const invalid = 'Choose a valid Payout Check ledger file.';
  if (typeof text !== 'string' || text.length > 3000000) throw Error(invalid);
  let doc;
  try {
    doc = JSON.parse(text);
  } catch {
    throw Error(invalid);
  }
  if (
    doc?.format !== 'Jordan Pay Guide / payouts / 1' ||
    typeof doc.fictional !== 'boolean' ||
    Object.keys(doc).length !== 3
  )
    throw Error(invalid);
  return { demo: doc.fictional, book: checkLedger(doc.records) };
}
export function toCSV(kind, rows) {
  const cols = columns[kind];
  return (
    [
      cols.join(','),
      ...rows.map((r) => {
        const data = formatRecord(kind, r);
        return cols.map((name) => data[name]).join(',');
      }),
    ].join('\r\n') + '\r\n'
  );
}
export function applyRows(book, kind, rows, mode = 'append') {
  if (
    !kinds.includes(kind) ||
    !['append', 'replace'].includes(mode) ||
    !Array.isArray(rows) ||
    !rows.length
  )
    throw Error('Check at least one record.');
  const next = mode === 'append' ? book[kind].concat(rows) : rows;
  return checkLedger({ ...book, [kind]: next });
}
