import { byParcel, days, localDay, shift, validDate } from './records.mjs';
import { jd, explain } from './walkthrough.mjs';

function group(items, get) {
  const result = new Map();
  for (const row of items) {
    const key = get(row);
    if (!result.has(key)) result.set(key, []);
    result.get(key).push(row);
  }
  return result;
}
export const sum = (rows, get) => rows.reduce((value, row) => value + get(row), 0);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const byRef = (r) => r.ref;
const net = (r) => r.gross - r.fee;

// Inputs have passed readRecord/checkLedger. A payout is indivisible when evidence conflicts.
// Group globally on masked bank references to prevent a reuse across two carrier aliases.
export function reconcile(book, today = localDay()) {
  validDate(today);
  const deliveries = group(book.deliveries, byParcel),
    lines = group(book.statements, byParcel);
  const manifests = group(book.statements, byRef),
    payments = group(book.credits, byRef);
  const promises = group(book.promises, byParcel);
  const issues = [],
    payouts = new Map(),
    holds = new Set(),
    dates = new Map();
  function issue(type, r, title, detail, impact = null) {
    issues.push({
      type,
      courier: r.courier,
      parcel: r.parcel || '',
      ref: r.ref || '',
      title,
      detail,
      impact,
    });
  }
  for (const [id, rows] of deliveries) {
    const d = rows[0];
    if (rows.length > 1) {
      holds.add(id);
      issue(
        'duplicate',
        d,
        'Repeated delivery',
        'Check the ' + rows.length + ' rows for this parcel. Its amount is excluded from totals.',
      );
    }
    if (d.delivered > today) {
      holds.add(id);
      issue(
        'date',
        d,
        'Future delivery date',
        'Check the delivery attempt date before including it.',
      );
    }
  }
  for (const [id, rows] of promises) {
    const p = rows[0],
      d = deliveries.get(id)?.[0];
    const badDate = d && rows.some((t) => t.promised < d.due);
    if (!d || d.outcome !== 'delivered' || badDate || rows.length > 1) {
      holds.add(id);
      issue(
        'promise',
        p,
        'Check the promised date',
        !d || d.outcome !== 'delivered'
          ? 'Link this promise to one delivered parcel.'
          : badDate
            ? 'The promise precedes the original due date.'
            : 'Keep one current promise per parcel.',
      );
    } else dates.set(id, p.promised);
  }
  for (const [id, rows] of lines) {
    const line = rows[0],
      d = deliveries.get(id)?.[0];
    if (rows.length > 1) {
      holds.add(id);
      issue(
        'duplicate',
        line,
        'Parcel listed more than once',
        'Check for a repeated fee or a split payment across ' +
          rows.length +
          ' statement lines. Review each reference before clearing it.',
      );
    }
    if (!d || d.outcome !== 'delivered') {
      holds.add(id);
      issue(
        'parcel',
        line,
        'Unmatched statement line',
        'Find the delivered parcel in this courier’s records.',
      );
    } else if (rows.length === 1 && deliveries.get(id).length === 1) {
      if (line.fee !== d.fee) {
        holds.add(id);
        issue(
          'fee',
          line,
          'Fee differs by ' + jd(Math.abs(line.fee - d.fee)),
          'Agreed ' +
            jd(d.fee) +
            '. The statement lists ' +
            jd(line.fee) +
            '. Check for an adjustment.',
          line.fee - d.fee,
        );
      }
      if (line.gross !== d.gross) {
        holds.add(id);
        issue(
          'gross',
          line,
          'Collection amount differs',
          'Expected ' + jd(d.gross) + '. The statement lists ' + jd(line.gross) + '.',
          d.gross - line.gross,
        );
      }
    }
  }
  for (const ref of new Set([...manifests.keys(), ...payments.keys()])) {
    const items = manifests.get(ref) || [],
      credits = payments.get(ref) || [];
    const credit = credits.length === 1 ? credits[0] : null;
    const owner = items[0] || credits[0],
      expected = sum(items, net);
    let blocked = items.some((l) => holds.has(byParcel(l)));
    if (new Set([...items, ...credits].map((l) => l.courier.toLowerCase())).size > 1) {
      blocked = true;
      issue(
        'duplicate',
        owner,
        'Reference shared by couriers',
        'Use separate, consistent payout references for each courier.',
      );
    }
    if (credits.length > 1) {
      blocked = true;
      issue(
        'duplicate',
        owner,
        'Repeated credit reference',
        'Check the ' + credits.length + ' entries. Edit the original when a pending credit posts.',
      );
    }
    if (!items.length) {
      blocked = true;
      issue(
        'statement',
        owner,
        'Statement needed',
        'A credit alone cannot identify parcels. Add the courier’s breakdown.',
      );
    }
    if (credit) {
      if (
        credit.date > today ||
        items.some((l) => deliveries.get(byParcel(l))?.[0]?.delivered > credit.date)
      ) {
        blocked = true;
        issue(
          'date',
          credit,
          'Check the credit date',
          'It is in the future or before a listed delivery.',
        );
      }
      if (credit.status === 'reversed') {
        blocked = true;
        issue(
          'reversed',
          credit,
          'Credit reversed',
          'No funds counted from this entry. Check the replacement credit with your provider.',
        );
      }
      if (
        items.length &&
        credit.amount !== expected &&
        items.every((i) => lines.get(byParcel(i)).length === 1)
      ) {
        blocked = true;
        issue(
          'amount',
          credit,
          'Payout differs by ' + jd(Math.abs(expected - credit.amount)),
          'The statement totals ' +
            jd(expected) +
            '. The credit shows ' +
            jd(credit.amount) +
            '. Review the whole payout.',
          expected - credit.amount,
        );
      }
    }
    const state = blocked
      ? 'review'
      : credit?.status === 'posted'
        ? 'matched'
        : credit?.status === 'pending'
          ? 'pending'
          : 'awaiting';
    payouts.set(ref, { ref, courier: owner.courier, items, credits, expected, credit, state });
  }
  // A posted or pending deposit without a manifest could already cover an
  // unlinked delivery. Do not project the same cash a second time.
  const unlisted = new Map();
  for (const { items, credits } of payouts.values())
    if (!items.length) {
      for (const c of credits) {
        if (c.date > today || c.status === 'reversed') continue;
        const carrier = c.courier.toLowerCase();
        if (!unlisted.has(carrier) || unlisted.get(carrier).date < c.date) unlisted.set(carrier, c);
      }
    }
  const rows = [];
  for (const [id, list] of deliveries) {
    const d = list[0],
      items = lines.get(id) || [],
      statement = items[0],
      payout = statement ? payouts.get(statement.ref) : null;
    const moved = dates.get(id),
      due = moved || d.due;
    const record = {
      ...d,
      id,
      originalDue: d.due,
      due,
      carried: !!moved,
      ref: statement?.ref || '',
      net: net(d),
      included: list.length === 1 && d.delivered <= today && d.outcome === 'delivered',
      creditDate: '',
      lag: null,
    };
    const possible = unlisted.get(d.courier.toLowerCase());
    if (record.included && !statement && !holds.has(id) && possible?.date >= d.delivered)
      record.unlisted = possible.ref;
    if (
      list.length > 1 ||
      d.delivered > today ||
      holds.has(id) ||
      record.unlisted ||
      payout?.state === 'review'
    )
      record.state = 'review';
    else if (!record.included) record.state = 'unsold';
    else if (payout?.state === 'matched') {
      record.state = 'matched';
      record.creditDate = payout.credit.date;
      record.lag = days(record.creditDate, d.delivered);
    } else {
      record.state =
        payout?.state === 'pending'
          ? 'pending'
          : due < today
            ? 'late'
            : due === today
              ? 'today'
              : moved
                ? 'promised'
                : 'scheduled';
      if (due < today) {
        issue(
          'late',
          record,
          moved ? 'Promised payment overdue' : 'Past the due date',
          jd(record.net) +
            ' was due ' +
            due +
            '. ' +
            (record.state === 'pending'
              ? 'The credit is still pending.'
              : statement
                ? 'Check whether a credit has posted.'
                : 'Request the itemised statement.'),
          record.net,
        );
      } else if (due === today && moved && !statement) {
        issue(
          'promise',
          record,
          'Check today’s promise',
          jd(record.net) + ' was carried forward. Confirm which payout includes it.',
        );
      }
    }
    rows.push(record);
  }
  const eligible = rows.filter((r) => r.included),
    open = eligible.filter((r) => r.state !== 'matched');
  const matched = eligible.filter((r) => r.state === 'matched');
  const unresolved = open.filter((r) => r.state === 'review');
  const free = Array.from(payouts.values()).filter(
    (p) => p.state !== 'matched' && p.credit?.status === 'posted' && p.credit.date <= today,
  );
  return {
    today,
    rows,
    payouts,
    issues,
    totals: {
      expected: sum(eligible, (r) => r.net),
      matched: sum(matched, (r) => r.net),
      open: sum(open, (r) => r.net),
      unallocated: sum(free, (p) => p.credit.amount),
      held: sum(unresolved, (r) => r.net),
      late: sum(
        open.filter((r) => r.due < today && r.state !== 'review'),
        (r) => r.net,
      ),
      pending: sum(
        open.filter((r) => r.state === 'pending'),
        (r) => r.net,
      ),
    },
  };
}

// A sum can suggest a question to ask, never authorize a match.
// Search only a single posted credit and unlinked parcels due by its date.
export function possibleParcels(report, ref) {
  const payout = report.payouts.get(ref),
    payment = payout?.credit;
  if (!payment || payout.items.length || payment.status !== 'posted' || payment.date > report.today)
    return null;
  const pool = report.rows.filter(
    (r) =>
      r.unlisted &&
      same(r.courier, payment.courier) &&
      r.delivered <= payment.date &&
      r.due <= payment.date &&
      r.net <= payment.amount,
  );
  const result = { amount: payment.amount, date: payment.date, eligible: pool.length };
  if (pool.length > 18) return { ...result, limit: true };
  return {
    ...result,
    ...explain(
      pool.map((r) => ({ code: r.parcel, net: r.net })),
      payment.amount,
    ),
  };
}
export function requestText(issue, ar = false) {
  const ids = [issue.parcel, issue.ref].filter(Boolean).join(' / ');
  if (ar)
    return (
      'مرحبا، ممكن تراجعوا ' +
      ids +
      ' وتبعتولي تفاصيل التحصيل والرسوم وموعد التحويل؟ يعطيكم العافية.'
    );
  const ask = {
    fee: 'the agreed fee and any adjustments',
    gross: 'the amount collected at delivery',
    amount: 'the breakdown of the payout and any adjustments',
    duplicate: 'which entries belong to this payout',
    late: 'the expected payment date and reference',
    promise: 'the payout that will include this parcel',
    statement: 'the parcel IDs and deductions for this payout',
    reversed: 'the replacement payment reference',
  };
  return (
    'Hi, could you check ' +
    ids +
    ' and confirm ' +
    (ask[issue.type] || 'the parcel details and payout date') +
    '? Thank you.'
  );
}

const median = (a) => {
  const ordered = a.slice().sort((x, y) => x - y),
    half = Math.floor(ordered.length / 2);
  return !ordered.length
    ? null
    : ordered.length % 2
      ? ordered[half]
      : (ordered[half - 1] + ordered[half]) / 2;
};
const recent = (row, today) => days(today, row.delivered) >= 0 && days(today, row.delivered) < 90;
const unique = (rows) => new Set(rows.map((r) => r.ref)).size;
// Estimate historical cash by a chosen horizon per *attempt*, using only
// deliveries with a complete observation window. Unresolved attempts stay in the denominator.
export function compareCouriers(report, { zone, price = 30000, horizon = 3 }) {
  if (
    !zone ||
    !Number.isSafeInteger(price) ||
    price < 1 ||
    price > 999999999 ||
    ![1, 3, 7, 14].includes(horizon)
  )
    throw Error('Check the area, price and payment window.');
  const valid = report.rows.filter(
    (r) =>
      same(r.zone, zone) && recent(r, report.today) && days(report.today, r.delivered) >= horizon,
  );
  const groups = group(valid, (r) => r.courier.toLowerCase());
  const rows = [];
  for (const attempts of groups.values()) {
    const delivered = attempts.filter((r) => r.outcome === 'delivered');
    const cleared = delivered.filter((r) => r.state === 'matched');
    const quick = cleared.filter((r) => r.lag <= horizon);
    const score = Math.round(sum(quick, (r) => Math.max(0, price - r.fee)) / attempts.length);
    const count = unique(cleared);
    const reason = attempts.some((r) => r.state === 'review')
      ? 'Resolve flagged records'
      : attempts.length < 5
        ? 'Need 5 attempts'
        : count < 3
          ? 'Need 3 matched payouts'
          : delivered.some((r) => r.fee >= price)
            ? 'Check parcel value'
            : '';
    rows.push({
      courier: attempts[0].courier,
      attempts: attempts.length,
      delivered: delivered.length,
      paid: cleared.length,
      within: quick.length,
      refs: count,
      medianDays: median(cleared.map((r) => r.lag)),
      fee: delivered.length ? Math.round(sum(delivered, (r) => r.fee) / delivered.length) : null,
      deliveryRate: delivered.length / attempts.length,
      reason,
      score,
    });
  }
  rows.sort(
    (a, b) =>
      Number(!!a.reason) - Number(!!b.reason) ||
      b.score - a.score ||
      a.courier.localeCompare(b.courier),
  );
  const ready = rows.filter((r) => !r.reason);
  return {
    rows,
    best: ready.length >= 2 && ready[0].score > ready[1].score ? ready[0] : null,
    tie: ready.length >= 2 && ready[0].score === ready[1].score,
  };
}

// Use one observation per matched transfer. A batch with 40 parcels gets
// the same weight as one small payout. Promises and pending entries do not train the estimator.
export function forecast(report, extra = 0) {
  if (![0, 1, 2, 3, 7].includes(extra)) throw Error('Invalid delay.');
  const history = group(
    report.rows.filter((r) => r.state === 'matched' && recent(r, report.today) && !r.carried),
    (r) => r.courier.toLowerCase(),
  );
  const delays = new Map();
  for (const [name, rows] of history) {
    const payouts = group(rows, (r) => r.ref);
    const offsets = [...payouts.values()].map((list) =>
      median(list.map((r) => days(r.creditDate, r.originalDue))),
    );
    delays.set(name, {
      samples: offsets.length,
      delay: offsets.length >= 3 ? Math.max(0, Math.round(median(offsets))) : 0,
    });
  }
  const calendar = Array.from({ length: 7 }, (_, i) => ({
    date: shift(report.today, i + 1),
    scheduled: 0,
    predicted: 0,
    items: [],
  }));
  const dates = new Map(calendar.map((day) => [day.date, day]));
  const excluded = { review: 0, late: 0, pending: 0, today: 0, after: 0 };
  const detail = [];
  for (const r of report.rows) {
    if (!r.included || r.state === 'matched') continue;
    if (['review', 'pending', 'late', 'today'].includes(r.state)) {
      excluded[r.state] += r.net;
      continue;
    }
    const history = delays.get(r.courier.toLowerCase()) || { samples: 0, delay: 0 };
    const adjustment = r.carried ? 0 : history.delay;
    const expected = shift(r.due, adjustment + extra);
    const item = { ...r, expected, samples: history.samples, adjustment };
    if (dates.has(r.due)) dates.get(r.due).scheduled += r.net;
    if (dates.has(expected)) {
      const d = dates.get(expected);
      d.predicted += r.net;
      d.items.push(item);
    } else excluded.after += r.net;
    detail.push(item);
  }
  return {
    calendar,
    detail: detail.sort((a, b) => a.expected.localeCompare(b.expected)),
    excluded,
    scheduled: sum(calendar, (d) => d.scheduled),
    estimate: sum(calendar, (d) => d.predicted),
    delays,
  };
}
