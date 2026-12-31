import {
  columns,
  labels,
  readRecord,
  formatRecord,
  byParcel,
  field,
  blankLedger,
  checkLedger,
  localDay,
  applyRows,
} from './records.mjs';
import { num } from './walkthrough.mjs';
const escape = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const bdi = (s) => `<bdi>${escape(s)}</bdi>`;
const price = (fils) => `${num(fils)} JD`;
const shortDate = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  day: 'numeric',
  timeZone: 'UTC',
});
const when = (date) => shortDate.format(new Date(date));
const icon = (id) => `<svg class="ico" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const button = (id, text, cls = 'secondary', image = '') =>
  `<button type="button" id="${id}" class="${cls}">${image ? icon(image) : ''}${escape(text)}</button>`;
const jump = (page, text, cls = 'textButton') =>
  `<a class="${cls}" href="#payout-${page}" data-page="${page}">${escape(text)}${icon('next')}</a>`;
const choose = (name, label, options, active, cls = '') =>
  `<label class="control ${cls}"><span>${escape(label)}</span><select id="${name}">${options.map(([value, text]) => `<option value="${escape(value)}"${value === active ? ' selected' : ''}>${escape(text)}</option>`).join('')}</select></label>`;
const callout = (title, desc, cta = '') =>
  `<div class="empty"><h2>${escape(title)}</h2><p>${escape(desc)}</p>${cta}</div>`;
const download = (name, contents, type = 'application/json') => {
  const link = document.createElement('a'),
    url = URL.createObjectURL(new Blob([contents], { type }));
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
};
const textDate = ['date', 'promised', 'due', 'delivered'];
function fields(kind, values = {}, prefix = 'record', withNet = false) {
  return `<div class="formgrid">${[...columns[kind], ...(withNet ? ['net'] : [])]
    .map((name) => {
      const label = labels[name],
        id = prefix + '-' + name;
      let val = values[name] ?? '';
      // Keep printed amounts as-is. Date inputs and selects require canonical values.
      if (textDate.includes(name) || ['status', 'outcome'].includes(name)) {
        try {
          val = field(name, val);
        } catch {
          val = '';
        }
      }
      if (['outcome', 'status'].includes(name)) {
        const opts =
          name === 'status'
            ? ['posted', 'pending', 'reversed']
            : ['delivered', 'returned', 'failed'];
        return choose(id, label, [['', 'Choose…'], ...opts.map((v) => [v, v])], val);
      }
      const date = textDate.includes(name),
        cash = ['gross', 'fee', 'amount', 'net'].includes(name);
      return `<label class="control"><span>${label}${cash ? ' · JD' : ''}</span><input id="${id}" data-column="${name}" type="${date ? 'date' : 'text'}" value="${escape(val)}" ${cash ? 'inputmode="decimal"' : ''} maxlength="90" dir="auto" autocomplete="off" spellcheck="false" placeholder="${date ? 'YYYY-MM-DD' : cash ? '0.000' : name === 'zone' ? 'Amman' : name === 'courier' ? 'Atlas' : name === 'ref' ? 'AT-701' : 'PK-21'}"></label>`;
    })
    .join('')}</div>`;
}
function readFields(ctx, kind, prefix = 'record', withNet = false) {
  return Object.fromEntries(
    [...columns[kind], ...(withNet ? ['net'] : [])].map((key) => [
      key,
      ctx.$(prefix + '-' + key).value,
    ]),
  );
}
const notes = {
  deliveries:
    'Use one row per delivery attempt. Enter the agreed delivery fee. For a failed or returned attempt, use zero cash and zero fee.',
  statements:
    'Enter one line per parcel with the collection and fee shown on the courier statement. Use the same payout reference for every parcel in the transfer.',
  credits:
    'Use your own bank record. Mark a credit posted only after you confirm it. Update an existing pending entry when it posts.',
  promises:
    'Enter the new date the courier gave you. A promise keeps the parcel open until a matching credit posts.',
};
function edit(ctx, kind = 'deliveries', index = -1, seed = {}) {
  const { $, on, book, demo } = ctx;
  const editing = index >= 0;
  const today = localDay();
  const pre = editing
    ? formatRecord(kind, book[kind][index])
    : { date: today, delivered: today, due: today, ...seed };
  const nonSample = (demo || ctx.training) && !editing && !Object.keys(seed).length;
  ctx.open(
    editing ? 'Edit a record' : kind === 'promises' ? 'Track a promise' : 'Add a record',
    `
   ${
     editing || Object.keys(seed).length
       ? `<p class="introText">${labels[kind]} · ${demo ? 'Fictional shop' : 'Your ledger'}</p>`
       : choose(
           'entry-kind',
           'Record type',
           Object.keys(columns).map((k) => [k, labels[k]]),
           kind,
         )
   }
   <p class="fine">${notes[kind]} ${nonSample ? 'Saving starts a separate ledger. No sample records will be copied.' : demo ? 'Changes here affect the fictional sample only.' : ''}</p>
   ${fields(kind, pre)}
   <p id="record-error" role="alert" class="fine error"></p><div class="actions">
    ${button('entry-apply', editing ? 'Save changes' : nonSample ? 'Start my ledger' : 'Add record', 'primary')}
    ${button('entry-back', 'Cancel')}${editing ? button('entry-delete', 'Remove row', 'textButton danger') : ''}
   </div>`,
  );
  if ($('entry-kind')) $('entry-kind').onchange = (e) => edit(ctx, e.target.value);
  on('entry-back', ctx.close);
  on('entry-delete', () => {
    ctx.open(
      'Remove this row?',
      `<p class="introText">The ledger will recalculate any related payouts and estimates. You can undo this change.</p><div class="actions">${button('remove-row', 'Remove row', 'primary')}${button('keep-row', 'Keep row')}</div>`,
    );
    on('keep-row', () => edit(ctx, kind, index));
    on('remove-row', () =>
      ctx.commit(
        { ...book, [kind]: book[kind].filter((_, i) => i !== index) },
        demo,
        'Removed one row.',
      ),
    );
  });
  on('entry-apply', () => {
    try {
      const row = readRecord(kind, readFields(ctx, kind));
      if ((kind === 'deliveries' || kind === 'credits') && (row.delivered || row.date) > today)
        throw Error('Use a delivery or bank entry dated today or earlier.');
      const source = nonSample ? blankLedger() : book;
      let next;
      if (editing) {
        const list = source[kind].slice();
        list[index] = row;
        next = checkLedger({ ...source, [kind]: list });
      } else next = applyRows(source, kind, [row]);
      ctx.commit(
        next,
        nonSample ? false : demo,
        editing ? 'Updated the record.' : 'Added a record to the ledger.',
        undefined,
        nonSample ? false : ctx.training,
      );
    } catch (e) {
      $('record-error').textContent = e.message;
    }
  });
}
function reschedule(ctx, row) {
  const id = byParcel(row);
  const i = ctx.book.promises.findIndex((p) => byParcel(p) === id);
  edit(ctx, 'promises', i, { courier: row.courier, parcel: row.parcel, promised: row.due });
}
export {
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
  fields,
  readFields,
  notes,
  edit,
  reschedule,
};
