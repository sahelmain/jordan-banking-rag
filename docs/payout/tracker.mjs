import { byParcel, labels, columns, kinds, toCSV, formatRecord } from './records.mjs';
import { requestText, possibleParcels } from './ledger.mjs';
import {
  escape,
  bdi,
  price,
  when,
  icon,
  button,
  jump,
  choose,
  callout,
  download,
  edit,
  reschedule,
} from './ui.mjs';
const states = {
  late: 'Overdue',
  review: 'Review',
  today: 'Due today',
  pending: 'Pending',
  promised: 'Promised',
  scheduled: 'Scheduled',
  matched: 'Matched',
  unsold: 'Uncollected',
};
const tag = (state) => `<span class="badge ${state}">${states[state]}</span>`;
const moneyTile = (title, amount, desc, color = '') =>
  `<div class="metric ${color}"><span>${title}</span><b>${price(amount)}</b><small>${desc}</small></div>`;
const areaList = (rows) =>
  [...new Map(rows.map((r) => [r.courier.toLowerCase(), r.courier])).values()]
    .map((v) => [v, v])
    .sort((a, b) => a[0].localeCompare(b[0]));
const sameCompany = (a, b) => a.toLowerCase() === b.toLowerCase();
function tracker(ctx) {
  const { report: r, book, screen, $, on } = ctx;
  const t = r.totals;
  const totals = `<div class="metrics">
  ${moneyTile('Open parcel value', t.open, 'Includes items under review', 'prominent')}
  ${moneyTile('Overdue', t.late, 'Past due, excluding disputed records', 'red')}
  ${moneyTile('Under review', t.held, 'Requires a records check')}
  ${moneyTile('Matched', t.matched, 'Linked to posted credits')}
  </div>`;
  const first =
    r.rows.find((d) => d.state === 'today' && d.carried) ||
    r.rows.find((d) => d.state === 'late') ||
    r.rows.find((d) => d.state === 'review');
  screen.innerHTML =
    totals +
    (first
      ? `<div class="attention"><div><b>${bdi(first.parcel)} · ${first.state === 'today' ? 'A promise is due today' : first.state === 'late' ? 'Past the due date' : 'Check the records'}</b><p>${first.included ? price(first.net) + ' · ' : ''}${bdi(first.courier)} · ${when(first.due)}</p></div>${button('inspectFirst', 'Check parcel', 'secondary', 'file')}</div>`
      : '') +
    `<div class="ledgerTools"><div class="segmented" role="group" aria-label="Ledger view"><button id="by-parcel" aria-pressed="true">Parcels</button><button id="raw-lists" aria-pressed="false">Source rows</button></div>
    <div class="inline">${button('add-row', 'Add a record', 'secondary')}${jump('reader', 'Import records', 'primary')}</div>
   </div><div id="filters" class="filters"></div>
   <div class="listTop"><span id="matchCount" role="status"></span><div id="output-actions"></div></div>
   <div id="results"></div><div id="pages"></div>
   <p class="fine">Values come from your records. Open parcel value includes the full expected net of unresolved payouts, even where money has arrived. ${price(t.unallocated)} in posted credits still needs a reliable parcel match. Repeated credit references and repeated delivery IDs are excluded from the respective totals.</p>`;
  on('inspectFirst', () => detail(ctx, first));
  on('add-row', () => edit(ctx, raw ? kind : 'deliveries'));
  let raw = false,
    kind = ctx.lastKind || 'deliveries',
    page = 0,
    filter = r.rows.some((d) => !['matched', 'unsold'].includes(d.state)) ? 'open' : 'all',
    name = '',
    keyword = '';
  function refresh() {
    const choices = [['open', 'All open'], ['all', 'All parcels'], ...Object.entries(states)];
    const companies = areaList(raw ? book[kind] : r.rows);
    if (!companies.some(([c]) => c === name)) name = '';
    $('filters').innerHTML =
      (raw
        ? choose(
            'record-list',
            'Source list',
            kinds.map((k) => [k, labels[k] + ' (' + book[k].length + ')']),
            kind,
          )
        : choose('state-filter', 'Show', choices, filter)) +
      choose('company-filter', 'Courier', [['', 'All couriers'], ...companies], name) +
      `<label class="control"><span>Find a code</span><input type="search" id="query" value="${escape(keyword)}" placeholder="Parcel or payout reference" maxlength="40" autocomplete="off" spellcheck="false"></label>`;
    if (raw)
      $('record-list').onchange = (e) => {
        kind = e.target.value;
        ctx.lastKind = kind;
        page = 0;
        refresh();
      };
    else
      $('state-filter').onchange = (e) => {
        filter = e.target.value;
        page = 0;
        draw();
      };
    $('company-filter').onchange = (e) => {
      name = e.target.value;
      page = 0;
      draw();
    };
    $('query').oninput = (e) => {
      keyword = e.target.value;
      page = 0;
      draw();
    };
    draw();
  }
  function mode(next) {
    raw = next;
    keyword = '';
    name = '';
    page = 0;
    $('by-parcel').setAttribute('aria-pressed', String(!raw));
    $('raw-lists').setAttribute('aria-pressed', String(raw));
    refresh();
  }
  on('by-parcel', () => mode(false));
  on('raw-lists', () => mode(true));
  const size = 15;
  function draw() {
    let rows = raw
      ? book[kind].map((row, i) => ({ ...row, i }))
      : r.rows.filter(
          (d) =>
            filter === 'all' ||
            (filter === 'open' ? !['matched', 'unsold'].includes(d.state) : filter === d.state),
        );
    if (!raw)
      rows.sort(
        (a, b) =>
          Object.keys(states).indexOf(a.state) - Object.keys(states).indexOf(b.state) ||
          a.due.localeCompare(b.due),
      );
    rows = rows.filter(
      (d) =>
        (!name || sameCompany(d.courier, name)) &&
        [d.parcel, d.ref].some((v) =>
          String(v || '')
            .toUpperCase()
            .includes(keyword.trim().toUpperCase()),
        ),
    );
    const chunk = rows.slice(page * size, page * size + size);
    $('matchCount').textContent =
      rows.length + ' ' + (raw ? 'source rows' : 'parcels') + ' · ' + r.today;
    $('output-actions').innerHTML =
      raw && rows.length
        ? button('csv', 'Save these rows', 'textButton', 'save')
        : jump('issues', r.issues.length + ' checks');
    on('csv', () =>
      download('Payout-' + kind + '.csv', toCSV(kind, rows), 'text/csv;charset=utf-8'),
    );
    $('results').innerHTML = rows.length
      ? `<div class="records">${chunk
          .map((d, j) =>
            raw
              ? `<button class="item rawItem" data-i="${j}"><span><strong>${bdi(d.parcel || d.ref)} · ${bdi(d.courier)}</strong><small>${columns[
                  kind
                ]
                  .slice(2)
                  .map((k) => `${labels[k]} ${bdi(formatRecord(kind, d)[k])}`)
                  .join(' · ')}</small></span><span class="go">Edit ${icon('next')}</span></button>`
              : `<button class="item" data-i="${j}">
     <span class="parcelId"><strong>${bdi(d.parcel)}</strong>${tag(d.state)}</span>
     <span class="company">${bdi(d.courier)}<small>${bdi(d.zone)}</small></span>
     <span class="day">${d.state === 'matched' ? 'Posted ' : d.state === 'unsold' ? 'Attempt ' : 'Due '}${when(d.creditDate || (d.state === 'unsold' ? d.delivered : d.due))}<small>${bdi(d.ref || 'No statement')}</small></span>
     <span class="itemAmount">${d.included ? price(d.net) : '—'}${icon('next')}</span></button>`,
          )
          .join('')}</div>`
      : callout(
          'No matching records',
          raw
            ? 'Choose another list, or add the first record.'
            : 'Try All parcels, or add your first delivery.',
          jump('reader', 'Read a file'),
        );
    $('results')
      .querySelectorAll('[data-i]')
      .forEach(
        (el) =>
          (el.onclick = () => {
            const d = chunk[Number(el.dataset.i)];
            if (raw) edit(ctx, kind, d.i);
            else detail(ctx, d);
          }),
      );
    pager(ctx, 'pages', page, rows.length, size, (newPage) => {
      page = newPage;
      draw();
      $('results').querySelector('button')?.focus();
    });
  }
  refresh();
}
function pager(ctx, id, page, count, size, fn) {
  ctx.$(id).innerHTML =
    count <= size
      ? ''
      : `<div class="pager">${button('prev-page', 'Previous')}<span>${page + 1} of ${Math.ceil(count / size)}</span>${button('next-page', 'Next')}</div>`;
  if (count > size) {
    ctx.$('prev-page').disabled = !page;
    ctx.$('next-page').disabled = (page + 1) * size >= count;
    ctx.on('prev-page', () => fn(page - 1));
    ctx.on('next-page', () => fn(page + 1));
  }
}
function evidence(ctx, d) {
  const matches = [],
    relatedRefs = new Set(),
    parcels = new Set();
  if (d.ref) relatedRefs.add(d.ref);
  if (d.parcel) parcels.add(byParcel(d));
  for (const row of ctx.book.statements) if (parcels.has(byParcel(row))) relatedRefs.add(row.ref);
  for (const row of ctx.book.statements) if (relatedRefs.has(row.ref)) parcels.add(byParcel(row));
  for (const kind of kinds) {
    ctx.book[kind].forEach((row, index) => {
      if ((row.ref && relatedRefs.has(row.ref)) || (row.parcel && parcels.has(byParcel(row)))) {
        matches.push({ kind, index, row });
      }
    });
  }
  return matches;
}
function links(matches) {
  return `<h3>Linked source rows</h3><div class="evidence">${matches
    .slice(0, 60)
    .map(
      ({ kind, index, row }, i) => `<button data-edit="${i}">
   <span><b>${labels[kind]} · ${index + 1}</b><small>${Object.entries(formatRecord(kind, row))
     .map(([key, v]) => `${labels[key]} ${bdi(v)}`)
     .join(' · ')}</small></span><span>Edit</span>
   </button>`,
    )
    .join(
      '',
    )}</div>${matches.length > 60 ? '<p class="fine">Showing 60 linked rows. Use Source rows to inspect the full list.</p>' : ''}`;
}
function bindLinks(ctx, matches) {
  ctx
    .$('body')
    .querySelectorAll('[data-edit]')
    .forEach(
      (b) =>
        (b.onclick = () => {
          const m = matches[Number(b.dataset.edit)];
          edit(ctx, m.kind, m.index);
        }),
    );
}
function detail(ctx, d) {
  const r = ctx.report,
    x = evidence(ctx, d),
    p = r.payouts.get(d.ref);
  const reasons = r.issues.filter(
    (i) => (i.parcel && byParcel(i) === d.id) || (d.ref && i.ref === d.ref),
  );
  ctx.open(
    'Parcel ' + d.parcel,
    `<div class="detailInfo">${tag(d.state)} ${bdi(d.courier)} · ${bdi(d.zone)}</div>
   ${d.included ? `<p class="formula">${price(d.gross)} − ${price(d.fee)} = <strong>${price(d.net)}</strong></p>` : '<p class="fine">This parcel is excluded from net totals.</p>'}
   <p>Attempt ${d.delivered} · Due ${d.originalDue}${d.carried ? ` · Moved to ${d.due}` : ''}</p>
   <p class="fine">${p ? `Payout ${bdi(p.ref)} lists ${p.items.length} parcel line${p.items.length === 1 ? '' : 's'} for ${price(p.expected)}. ${p.credit ? `${price(p.credit.amount)} ${p.credit.status} on ${p.credit.date}.` : 'Check the related bank entries.'}` : 'There is no linked courier statement yet.'}</p>
   ${reasons.map((i) => `<div class="banner warning"><b>${escape(i.title)}</b><br>${escape(i.detail)}</div>`).join('')}
   ${d.unlisted ? `<div class="banner warning">Check unallocated credit ${bdi(d.unlisted)} in Issues. This delivery stays out of the forecast until the statement is available.</div>` : ''}
   ${d.state === 'review' && !reasons.length && !d.unlisted ? '<p class="fine">Another line on this payout is under review. Check the linked records.</p>' : ''}
   <div class="actions">${d.included && d.state !== 'matched' ? button('plan', 'Update promised date', 'primary') : ''}${d.state !== 'matched' && d.included ? button('draft-msg', 'Draft a question', 'secondary', 'message') : ''}</div>
   ${links(x)}`,
  );
  ctx.on('plan', () => reschedule(ctx, d));
  ctx.on('draft-msg', () => draft(ctx, { ...d, type: 'late' }));
  bindLinks(ctx, x);
}
function draft(ctx, issue, ar = false) {
  ctx.open(
    'Ask the courier',
    `<p class="introText">Check this draft before sharing. Only the relevant masked codes are included.</p>
   <div class="switches options"><button id="englishMsg" class="chip" aria-pressed="${!ar}">English</button><button lang="ar" id="arabicMsg" class="chip" aria-pressed="${ar}">العربية</button></div>
   <label for="draftText">Message</label><textarea id="draftText" readonly dir="${ar ? 'rtl' : 'ltr'}" lang="${ar ? 'ar' : 'en'}" rows="5"></textarea><p id="msgStatus" class="fine" role="status">Nothing has been sent.</p>${button('copyMsg', 'Copy draft', 'primary', 'copy')}`,
  );
  const draftText = ctx.$('draftText'),
    status = ctx.$('msgStatus');
  draftText.value = requestText(issue, ar);
  ctx.on('englishMsg', () => draft(ctx, issue, false));
  ctx.on('arabicMsg', () => draft(ctx, issue, true));
  ctx.on('copyMsg', async () => {
    try {
      await navigator.clipboard.writeText(draftText.value);
      status.textContent = 'Copied. Nothing has been sent.';
    } catch {
      draftText.select();
      status.textContent = 'Use Copy on your device.';
    }
  });
}
function possibilities(ctx, issue) {
  if (issue.type !== 'statement') return '';
  const result = possibleParcels(ctx.report, issue.ref);
  if (!result) return '';
  const { amount, date, count, examples, eligible, limit } = result;
  const summary = limit
    ? 'Too many possibilities'
    : !count
      ? 'No exact combination'
      : count === 1
        ? 'One possible set'
        : count + ' possible sets';
  const sets = limit
    ? '<p>Check a smaller batch of up to 18 eligible parcels, or get the statement from the courier.</p>'
    : count
      ? `<ol>${examples.map((group) => '<li>' + group.map(bdi).join(' + ') + '</li>').join('')}</ol>${count > examples.length ? `<p>Showing the first ${examples.length} sets.</p>` : ''}`
      : '';
  return `<div class="banner" id="possible-sets"><b>${summary} · ${price(amount)}</b><p>${eligible} unlinked parcels from ${bdi(issue.courier)} were due by ${date} and fit within the credit. Using each parcel’s full net amount.</p>${sets}<p>Amounts alone cannot identify a payment. No parcels have been cleared.</p></div>`;
}
function issues(ctx) {
  const {
    report: { issues: list },
    screen,
    $,
    on,
  } = ctx;
  const categories = {
    duplicate: 'Duplicates',
    gross: 'Cash collected',
    fee: 'Fees',
    amount: 'Payout amount',
    date: 'Dates',
    parcel: 'Missing parcels',
    statement: 'Missing statements',
    promise: 'Promises',
    reversed: 'Reversals',
    late: 'Overdue',
  };
  if (!list.length) {
    screen.innerHTML = callout(
      'No discrepancies flagged',
      'Add any missing records before drawing conclusions. Only a provider can confirm a transfer.',
      jump('tracker', 'Review the ledger'),
    );
    return;
  }
  const options = [
    ['all', 'All checks'],
    ...Object.entries(categories).filter(([k]) => list.some((i) => i.type === k)),
  ];
  screen.innerHTML = `<div class="filters compact">${choose('issueType', 'Check type', options, 'all')}${choose('issueCo', 'Courier', [['', 'All couriers'], ...areaList(list)], '')}</div>
    <p class="fine" id="issue-info" role="status"></p><div class="records" id="flags"></div><div id="pages"></div>
    <p class="fine">One payout can trigger several checks. These amounts can overlap. Review the linked rows before requesting a change.</p>`;
  function redraw(page = 0) {
    const filtered = list.filter(
      (i) =>
        ($('issueType').value === 'all' || i.type === $('issueType').value) &&
        (!$('issueCo').value || sameCompany(i.courier, $('issueCo').value)),
    );
    const rows = filtered.slice(page * 12, page * 12 + 12);
    $('issue-info').textContent = filtered.length + ' checks · Select a row to see the evidence.';
    $('flags').innerHTML = rows
      .map(
        (i, index) =>
          `<button class="item flag" data-n="${index}"><span class="flagIcon">${icon(i.type === 'late' ? 'reset' : 'file')}</span><span><strong>${escape(i.title)}</strong><small>${bdi(i.courier)} · ${bdi([i.parcel, i.ref].filter(Boolean).join(' / '))}</small></span><span class="reason">${escape(i.detail)}</span>${icon('next')}</button>`,
      )
      .join('');
    $('flags')
      .querySelectorAll('button')
      .forEach(
        (el) =>
          (el.onclick = () => {
            const issue = rows[Number(el.dataset.n)],
              refs = evidence(ctx, issue);
            ctx.open(
              issue.title,
              `<p class="introText">${escape(issue.detail)}</p>${possibilities(ctx, issue)}<div class="actions">${button('draftIssue', 'Draft a question', 'primary', 'message')}${jump('reader', 'Add records', 'secondary')}</div>${links(refs)}`,
            );
            on('draftIssue', () => draft(ctx, issue));
            bindLinks(ctx, refs);
          }),
      );
    pager(ctx, 'pages', page, filtered.length, 12, (n) => {
      redraw(n);
      $('flags').querySelector('button')?.focus();
    });
  }
  $('issueType').onchange = $('issueCo').onchange = () => redraw();
  redraw();
}
export { tracker, issues, moneyTile, detail };
