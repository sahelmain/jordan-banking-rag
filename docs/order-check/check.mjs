// Independent, offline comparison of a seller's own masked records.
// Keep amounts as integer fils. No payment execution or bank connection.
export const sample = Object.freeze({
  orders:
    'order_id,jod,reference\nAM-101,18.500,BK-401\nAM-102,9.750,BK-402\nAM-103,14.250,BK-403\nAM-104,27.500,BK-404\nAM-105,25.000,BK-405\nAM-106,25.000,BK-405',
  credits:
    'reference,jod,status,order_note\nBK-401,18.500,posted,AM-101\nBK-402,9.750,posted,AM-102\nBK-403,14.250,posted,AM-103\nBK-404,27.500,posted,AM-104\nBK-405,25.000,posted,AM-105\nBK-406,25.000,posted,AM-106',
  history: '',
});
export const blank = Object.freeze({
  orders: 'order_id,jod,reference',
  credits: 'reference,jod,status,order_note',
  history: 'reference,order_id',
});
export const money = (value) => {
  if (!Number.isSafeInteger(value)) throw Error('Invalid fils');
  return (
    (value < 0 ? '−' : '') +
    Math.floor(Math.abs(value) / 1000).toLocaleString('en-US') +
    '.' +
    String(Math.abs(value) % 1000).padStart(3, '0')
  );
};
function digits(str) {
  return str.replace(/[٠-٩۰-۹]/g, (c) => String(c.charCodeAt(0) & 15)).replace(/٫/g, '.');
}
function amount(raw) {
  const value = digits(raw);
  if (!/^\d{1,7}(\.\d{1,3})?$/.test(value))
    throw Error(
      'Use a positive JOD amount with at most three decimals and no currency sign or thousands separator.',
    );
  const [main, dec = ''] = value.split('.');
  const number = Number(main) * 1000 + Number(dec.padEnd(3, '0'));
  if (number === 0) throw Error('Zero is not a valid amount.');
  return number;
}
export function key(raw, optional = false) {
  if (!raw && optional) return '';
  const id = digits(raw);
  if (!/^[A-Za-z0-9][a-zA-Z0-9_-]{0,23}$/.test(id) || /\d{9}/.test(id))
    throw Error(
      'Use a masked code of 1–24 letters, digits, dashes or underscores. Start with a letter or digit and avoid long numbers.',
    );
  return id;
}
function fields(line, sep) {
  // Fields are short codes only. Quoted delimiters, embedded newlines
  // and free-form statement descriptions are deliberately unsupported.
  return line.split(sep).map((cell) => {
    const v = cell.trim();
    if (v.includes('"') && !/^"[^"]*"$/.test(v))
      throw Error('Use simple cells without embedded quotes or delimiters.');
    return v.replace(/^"([^"]*)"$/, '$1').trim();
  });
}
function parse(kind, src) {
  const names = { orders: 'Orders', credits: 'Deposits', history: 'Past use' };
  const label = names[kind];
  if (typeof src !== 'string' || src.length > 200000)
    throw Error(label + ' must be text under 200 KB.');
  if (!src.trim() && kind === 'history') return [];
  const lines = src.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const cols = blank[kind].split(',');
  const sep = lines[0].includes('\t') ? '\t' : ',';
  const header = fields(lines[0], sep).map((s) => s.toLowerCase());
  const shorter = kind !== 'history' && header.length === cols.length - 1;
  if (header.join() !== cols.slice(0, shorter ? -1 : cols.length).join())
    throw Error(label + ' needs this first row — ' + blank[kind] + '.');
  const rows = [],
    seen = new Set(),
    pastIds = new Set();
  for (let i = 1; i < lines.length; i++) {
    if (!lines[i].trim()) continue;
    try {
      if (rows.length >= 1000) throw Error('Check at most 1,000 rows per list.');
      const parts = fields(lines[i], sep);
      if (
        parts.length !== header.length &&
        !(parts.length === cols.length - 1 && kind !== 'history' && !shorter)
      )
        throw Error('Check the column count.');
      const [first, second, third = '', fourth = ''] = parts;
      const code = key(first);
      if (seen.has(code.toUpperCase()))
        throw Error(
          'Repeated ' +
            (kind === 'orders' ? 'order ID' : 'deposit reference') +
            ' in this list. Check the source before continuing.',
        );
      seen.add(code.toUpperCase());
      if (kind === 'orders') rows.push({ id: code, amount: amount(second), ref: key(third, true) });
      else if (kind === 'credits') {
        const status = third.toLowerCase();
        if (!['posted', 'pending', 'reversed'].includes(status))
          throw Error('Use posted, pending or reversed for incoming credits only.');
        rows.push({ ref: code, amount: amount(second), status, note: key(fourth, true) });
      } else {
        const id = key(second);
        if (pastIds.has(id.toUpperCase())) throw Error('Repeated order ID in past use.');
        pastIds.add(id.toUpperCase());
        rows.push({ ref: code, id });
      }
    } catch (e) {
      throw Error(label + ' · row ' + (i + 1) + ' — ' + e.message);
    }
  }
  if (kind === 'orders' && !rows.length) throw Error('Add at least one order below the header.');
  return rows;
}
export function readBatch(input) {
  return {
    orders: parse('orders', input.orders),
    credits: parse('credits', input.credits),
    history: parse('history', input.history ?? ''),
  };
}
function sums(list) {
  return list.reduce((s, t) => s + t.amount, 0);
}
export function compare(batch) {
  const { orders, credits, history } = batch;
  const ledger = new Map(credits.map((c) => [c.ref, c]));
  const previously = new Map(history.map((c) => [c.ref.toUpperCase(), c.id]));
  const pastIds = new Set(history.map((c) => c.id.toUpperCase()));
  const claims = new Map(),
    notes = new Map();
  for (const item of orders) {
    if (item.ref) {
      const k = item.ref.toUpperCase();
      if (!claims.has(k)) claims.set(k, []);
      claims.get(k).push(item.id);
    }
  }
  const posted = credits.filter((c) => c.status === 'posted');
  for (const item of posted)
    if (item.note) {
      const k = item.note.toUpperCase();
      if (!notes.has(k)) notes.set(k, []);
      notes.get(k).push(item.ref);
    }
  const result = orders.map((o) => {
    const credit = ledger.get(o.ref);
    const others = (claims.get(o.ref.toUpperCase()) || []).filter((x) => x !== o.id);
    const problems = [];
    const flag = (tag, help) => problems.push({ tag, help });
    if (pastIds.has(o.id.toUpperCase()))
      flag(
        'Order used before',
        'This order ID appears in the imported packing history. Check the earlier batch.',
      );
    if (previously.has(o.ref.toUpperCase()))
      flag(
        'Used before',
        o.ref +
          ' was already used for ' +
          previously.get(o.ref.toUpperCase()) +
          ' in the history you loaded.',
      );
    if (others.length)
      flag(
        'Shared reference',
        o.ref +
          ' also appears on ' +
          others.slice(0, 3).join(', ') +
          (others.length > 3 ? ' and other orders' : '') +
          '. One deposit cannot cover two orders in this check.',
      );
    if (!o.ref)
      flag(
        'No reference',
        'Find a common reference in the order and the incoming bank entry. The amount alone can’t identify a payment.',
      );
    else if (!credit)
      flag(
        'No entry',
        'No incoming record in this file has that exact reference. Check the source and date range.',
      );
    else {
      if (credit.status !== 'posted')
        flag(
          credit.status === 'pending' ? 'Pending' : 'Reversed',
          'The entry is marked ' + credit.status + '. Check the latest status in your own account.',
        );
      if (credit.amount !== o.amount)
        flag(
          'Amount differs',
          'The amounts differ by ' +
            money(Math.abs(o.amount - credit.amount)) +
            ' JOD. Check the payment, fees or split tender separately.',
        );
      if (credit.note && credit.note !== o.id)
        flag(
          'Different order',
          'The deposit note points to ' + credit.note + '. Check the original order and credit.',
        );
    }
    const notesForId = notes.get(o.id.toUpperCase()) || [];
    if (notesForId.length > 1)
      flag(
        'Multiple deposits',
        'More than one posted deposit mentions this order. Review the entries before using a reference.',
      );
    else if (notesForId.length === 1 && notesForId[0] !== o.ref)
      flag(
        'Other deposit',
        'A different posted deposit mentions this order. Inspect the note and confirm the link.',
      );
    const candidate = notesForId.length === 1 ? ledger.get(notesForId[0]) : null;
    const hint =
      candidate &&
      candidate.note === o.id &&
      candidate.ref !== o.ref &&
      !previously.has(candidate.ref.toUpperCase()) &&
      !claims.has(candidate.ref.toUpperCase()) &&
      !pastIds.has(o.id.toUpperCase()) &&
      candidate.amount === o.amount
        ? candidate
        : null;
    return { ...o, credit, problems, hint, clear: !problems.length };
  });
  return {
    rows: result,
    total: sums(orders),
    deposits: sums(posted),
    posted: posted.length,
    loose: posted.filter((c) => !claims.has(c.ref.toUpperCase())),
    held: result.filter((o) => !o.clear),
  };
}
export function snapshot(batch, checked, demo) {
  const review = compare(batch);
  const rows = review.rows.map((o) => ({ id: o.id, release: o.clear && checked.has(o.id) }));
  const packing =
    (demo ? 'SAMPLE · ' : '') +
    'Packing review\n' +
    rows.map((r) => r.id + ' | ' + (r.release ? 'CHECKED' : 'HOLD')).join('\n') +
    '\nInternal snapshot only. Confirm with the owner before dispatch.';
  const released = review.rows.filter((o) => o.clear && checked.has(o.id));
  if (batch.history.length + released.length > 1000)
    return { packing, history: null, released: released.length };
  const history =
    [blank.history, ...[...batch.history, ...released].map((o) => o.ref + ',' + o.id)].join(
      '\r\n',
    ) + '\r\n';
  return { packing, history, released: released.length };
}
export function serialize(batch) {
  return {
    orders: [
      blank.orders,
      ...batch.orders.map((o) => [o.id, money(o.amount).replaceAll(',', ''), o.ref].join(',')),
    ].join('\n'),
    credits: [
      blank.credits,
      ...batch.credits.map((c) =>
        [c.ref, money(c.amount).replaceAll(',', ''), c.status, c.note].join(','),
      ),
    ].join('\n'),
    history: [blank.history, ...batch.history.map((c) => [c.ref, c.id].join(','))].join('\n'),
  };
}
