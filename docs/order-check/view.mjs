import { sample, blank, money, key, readBatch, compare, snapshot, serialize } from './check.mjs';

// Only complete navigation phrases are shortcuts. A longer question or a
// pasted identifier still goes through the question guide's normal checks.
const shortcuts = new Set([
  'order check',
  'open order check',
  'check my orders',
  'match my orders',
  'compare orders and deposits',
  'match orders to cliq payments',
  'which orders can i pack',
  'which orders can i ship',
]);
export function isOrderCheckShortcut(input) {
  return shortcuts.has(
    input
      .trim()
      .toLowerCase()
      .replace(/[?.!]$/, '')
      .replace(/\s+/g, ' '),
  );
}

function el(tag, text = '', cls = '') {
  const x = document.createElement(tag);
  if (cls) x.className = cls;
  if (text) x.textContent = text;
  return x;
}
function button(label, fn, cls = '', id = '') {
  const b = el('button', label, cls);
  b.type = 'button';
  b.onclick = fn;
  if (id) b.id = id;
  return b;
}
function icon(which) {
  const n = 'http://www.w3.org/2000/svg',
    s = document.createElementNS(n, 'svg'),
    u = document.createElementNS(n, 'use');
  s.setAttribute('aria-hidden', 'true');
  u.setAttribute('href', '#' + which);
  s.append(u);
  return s;
}
function save(filename, content, type = 'text/csv') {
  const a = el('a');
  a.href = URL.createObjectURL(new Blob([content], { type: type + ';charset=utf-8' }));
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
// Mount the seller tools on first use. The template is compiled into both editions
// of the guide. Seller records only populate text nodes and form control values.
export function setupOrderCheck(host, template) {
  const root = host.attachShadow({ mode: 'open' });
  root.append(template.content.cloneNode(true));
  const $ = (id) => root.getElementById(id);
  function syncModal() {
    host.toggleAttribute('data-modal', Boolean(root.querySelector('dialog[open]')));
  }
  function open(id) {
    $(id).showModal();
    syncModal();
  }
  function closeDialogs() {
    for (const modal of root.querySelectorAll('dialog[open]')) modal.close();
    syncModal();
  }
  for (const modal of root.querySelectorAll('dialog')) {
    modal.addEventListener('close', syncModal);
  }
  for (const x of root.querySelectorAll('svg')) x.setAttribute('aria-hidden', 'true');
  for (const x of root.querySelectorAll('[data-close]'))
    x.onclick = () => x.closest('dialog').close();
  $('help').onclick = () => open('intro');
  $('reset').onclick = () => open('restart');
  $('restart-ok').onclick = () => {
    $('restart').close();
    start(readBatch(sample), true);
    topFocus();
  };
  function topFocus() {
    $('title').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  let batch, sampleMode, review, selected, checked, view, backup;
  function start(records, demo) {
    batch = records;
    sampleMode = demo;
    $('batch-warning').hidden = demo;
    selected = '';
    checked = new Set();
    view = 'all';
    backup = null;
    $('undo-wrap').hidden = true;
    $('note').textContent = '';
    $('live').textContent = '';
    $('extra').open = false;
    $('source').textContent = demo ? 'Fictional shop' : 'Your masked batch';
    $('reset').textContent = demo ? 'Reset sample' : 'Clear & load sample';
    $('list').scrollTop = 0;
    render();
  }
  function status(r) {
    const done = checked.has(r.id) && r.clear;
    const s = el(
      'span',
      !r.clear ? r.problems[0].tag : done ? 'Checked' : 'Match',
      'status ' + (!r.clear ? 'hold' : done ? 'done' : ''),
    );
    if (!r.clear || done) s.prepend(icon(done ? 'tick' : 'warning'));
    return s;
  }
  function focusPanel() {
    const d = $('inspector');
    d.focus({ preventScroll: true });
    if (
      innerWidth <= 900 ||
      d.getBoundingClientRect().top < 0 ||
      d.getBoundingClientRect().bottom > innerHeight
    )
      d.scrollIntoView({ block: 'start' });
  }
  function speak(t) {
    $('live').textContent = t;
  }
  function nextOrder() {
    const rest = review.rows.filter((r) => r.clear && !checked.has(r.id));
    if (rest.length) {
      selected = rest[0].id;
      view = 'all';
      render();
      focusPanel();
    } else if (review.held.length) {
      selected = review.held[0].id;
      view = 'all';
      render();
      focusPanel();
    } else $('pack').click();
  }
  function setCheck(o) {
    if (!o.clear) return;
    if (checked.has(o.id)) checked.delete(o.id);
    else checked.add(o.id);
    render();
    speak(
      o.id +
        (checked.has(o.id) ? ' checked.' : ' on hold.') +
        ' ' +
        checked.size +
        ' checked in total.',
    );
    focusPanel();
  }
  function changeRef(id, value) {
    const row = batch.orders.find((a) => a.id === id);
    if (row.ref === value) return;
    backup = { orders: batch.orders, selected: id };
    batch.orders = batch.orders.map((o) => (o.id === id ? { ...o, ref: value } : o));
    checked.clear();
    view = 'all';
    selected = id;
    $('undo-wrap').hidden = false;
    $('note').textContent = id + ' updated. All packing checks reset.';
    render();
    focusPanel();
    speak($('note').textContent);
  }
  $('undo').onclick = () => {
    if (!backup) return;
    batch.orders = backup.orders;
    selected = backup.selected;
    backup = null;
    checked.clear();
    view = 'all';
    $('undo-wrap').hidden = true;
    $('note').textContent = '';
    render();
    focusPanel();
    speak('Reference restored. All packing checks reset.');
  };
  function detail(r) {
    const d = $('inspector');
    d.replaceChildren();
    const head = el('div', '', 'detailtitle');
    head.append(el('h3', r.id), status(r));
    d.append(head);
    const explain = el(
      'p',
      !r.clear
        ? r.problems[0].help
        : checked.has(r.id)
          ? 'You marked this order checked. The packing list will show its code and your decision.'
          : 'One posted deposit has this reference and amount. Check the original bank entry and order before including it in the packing list.',
      r.clear ? '' : 'warn',
    );
    d.append(explain);
    const list = el('dl', '', 'proof');
    function kv(k, v) {
      const group = el('div');
      group.append(el('dt', k), el('dd', v));
      list.append(group);
    }
    kv('Order amount', money(r.amount) + ' JOD');
    kv('Listed reference', r.ref || 'None');
    kv('Bank entry', r.credit ? money(r.credit.amount) + ' · ' + r.credit.status : 'No match');
    if (r.credit?.note) kv('Order in note', r.credit.note);
    d.append(list);
    if (r.hint) {
      const hint = el('div', '', 'hint');
      hint.append(
        el('b', 'Another entry mentions ' + r.id),
        el(
          'p',
          r.hint.ref +
            ' · ' +
            money(r.hint.amount) +
            ' JOD · posted. Check the original ' +
            (sampleMode ? 'sample ' : '') +
            'records before changing this link.',
        ),
      );
      const proof = el('details');
      proof.append(el('summary', 'Compare records'));
      const note = el(
        'p',
        (sampleMode ? 'Fictional seller records. ' : '') +
          'The order list has ' +
          (r.ref || 'no reference') +
          ' for ' +
          r.id +
          '. The seller’s incoming record ' +
          r.hint.ref +
          ' lists ' +
          r.id +
          ' in its note. A note alone cannot establish who paid.',
        'small',
      );
      proof.append(note);
      hint.append(proof);
      const b = button(
        sampleMode ? 'Try ' + r.hint.ref + ' instead' : 'I checked it · Use ' + r.hint.ref,
        () => changeRef(r.id, r.hint.ref),
        'primary',
        'fix',
      );
      b.append(icon('order-arrow'));
      hint.append(b);
      d.append(hint);
    } else if (!r.clear) {
      for (const issue of r.problems.slice(1)) d.append(el('p', issue.help));
      const peer = review.held.find((x) => x.id !== r.id && x.ref && x.ref === r.ref && x.hint);
      if (peer) {
        const compare = button(
          'Inspect ' + peer.id,
          () => {
            view = 'all';
            selected = peer.id;
            render();
            focusPanel();
          },
          'primary',
          'peer',
        );
        compare.append(icon('order-arrow'));
        d.append(compare);
      } else
        d.append(
          el(
            'p',
            'Keep this order on hold. Check your own account and order log, or ask the bank to clarify.',
            'small',
          ),
        );
    } else {
      const label = checked.has(r.id)
        ? 'Remove from packing list'
        : sampleMode
          ? 'Mark sample checked'
          : 'I checked the bank entry and order';
      const approve = button(label, () => setCheck(r), 'primary', 'approve');
      if (!checked.has(r.id)) approve.prepend(icon('tick'));
      d.append(approve);
    }
    const details = el('details');
    const sum = el('summary', 'Edit this reference');
    const label = el('label', 'Reference from your own records');
    label.htmlFor = 'ref';
    const input = el('input');
    input.value = r.ref;
    input.id = 'ref';
    // Validate full codes. Silently clipping a long paste could match a different order.
    input.autocomplete = 'off';
    input.autocapitalize = 'off';
    input.spellcheck = false;
    const err = el('p', '', 'error');
    err.hidden = true;
    err.setAttribute('role', 'alert');
    function change() {
      try {
        const value = key(input.value.trim(), true);
        if (value === r.ref) {
          details.open = false;
          return;
        }
        changeRef(r.id, value);
      } catch (e) {
        err.hidden = false;
        err.textContent = e.message;
      }
    }
    input.onkeydown = (e) => {
      if (e.key === 'Enter') change();
    };
    const editor = el('div', '', 'reference');
    editor.append(input, button('Apply', change, 'outline', 'set-ref'));
    details.append(
      sum,
      label,
      editor,
      err,
      el('p', 'Changing a link clears every packing check. Leave blank if unknown.', 'small'),
    );
    d.append(details);
    if (r.hint) d.append(el('p', 'Changing a link resets packing checks.', 'small'));
    const bottom = el('div', '', 'bottom');
    bottom.append(
      button(
        'Back to orders',
        () => {
          $('filters').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
          $('filters').scrollIntoView({ block: 'start' });
        },
        'text-link',
        'back',
      ),
    );
    const hasNext = review.rows.some((o) => o.clear && !checked.has(o.id) && o.id !== r.id);
    if (checked.has(r.id) || (!r.clear && hasNext))
      bottom.append(
        button(
          hasNext ? 'Next match' : review.held.length ? 'Review holds' : 'View packing list',
          nextOrder,
          'text-link',
          'next-match',
        ),
      );
    d.append(bottom);
  }
  function headline() {
    const n = review.held.length,
      diff = review.deposits - review.total,
      all = review.rows.length;
    const headline =
      diff === 0 ? 'The totals match.' : diff < 0 ? 'Deposits fall short.' : 'Deposits run higher.';
    const caption =
      n === 1
        ? 'One order needs a look.'
        : n === 2
          ? 'Two orders need a look.'
          : n
            ? n + ' orders need a look.'
            : checked.size === all
              ? 'All orders checked.'
              : 'Check each order.';
    $('title').replaceChildren(document.createTextNode(headline), el('em', caption));
    $('sub').textContent =
      sampleMode &&
      n === 2 &&
      review.held.every((o) => o.ref === 'BK-405') &&
      review.held.some((o) => o.id === 'AM-106')
        ? 'Two parcels point to the same CliQ deposit. Check AM-106 before the courier arrives.'
        : n
          ? 'Start with the flagged records. Orders stay on hold until you check each entry in your own account.'
          : checked.size === all
            ? 'Your packing list is ready. Share only the order codes and keep your records private.'
            : 'A match means the records agree. Confirm each one before sharing the packing list.';
    $('orders-label').textContent = all + (all === 1 ? ' order' : ' orders') + ' · JOD';
    $('credits-label').textContent =
      review.posted + (review.posted === 1 ? ' posted deposit' : ' posted deposits') + ' · JOD';
    for (const [id, value] of [
      ['orders-total', review.total],
      ['credits-total', review.deposits],
    ]) {
      const target = $(id);
      target.classList.toggle('long', value >= 1000000);
      target.textContent = money(value);
    }
    $('gap').textContent = diff
      ? money(Math.abs(diff)) + ' JOD ' + (diff > 0 ? 'over' : 'short')
      : 'No difference';
    $('packed').textContent = checked.size + '/' + all;
  }
  function render() {
    review = compare(batch);
    headline();
    const queues = {
      all: review.rows,
      issues: review.held,
      checked: review.rows.filter((r) => r.clear && checked.has(r.id)),
    };
    const labels = { all: 'All', issues: 'Flagged', checked: 'Checked' };
    $('filters').replaceChildren();
    for (const k of Object.keys(labels)) {
      const btn = button(
        labels[k],
        () => {
          view = k;
          selected = '';
          render();
          $('filter-' + k).focus({ preventScroll: true });
          $('list').scrollTop = 0;
        },
        '',
        'filter-' + k,
      );
      btn.setAttribute('aria-pressed', String(k === view));
      btn.append(el('span', String(queues[k].length)));
      $('filters').append(btn);
    }
    const rows = [...queues[view]].sort(
      (a, b) =>
        Number(a.clear) - Number(b.clear) || Number(Boolean(b.hint)) - Number(Boolean(a.hint)),
    );
    const current = rows.find((o) => o.id === selected) || rows[0];
    selected = current?.id ?? '';
    const fragment = document.createDocumentFragment();
    for (const o of rows) {
      const item = button(
        '',
        () => {
          selected = o.id;
          render();
          focusPanel();
        },
        'row' + (o.clear ? '' : ' held'),
      );
      item.dataset.order = o.id;
      item.setAttribute('aria-current', String(o.id === selected));
      const a = icon('chev');
      a.classList.add('end');
      item.append(
        el('b', o.id),
        el('span', money(o.amount), 'amt'),
        el('span', o.ref || '—', 'ref'),
        status(o),
        a,
      );
      fragment.append(item);
    }
    if (!rows.length)
      fragment.append(
        el(
          'p',
          view === 'checked'
            ? 'Nothing checked yet. Inspect a match and confirm it first.'
            : 'No flagged orders in these records.',
          'empty',
        ),
      );
    $('list').replaceChildren(fragment);
    if (current) detail(current);
    else
      $('inspector').replaceChildren(
        el('h3', view === 'checked' ? 'No checks yet' : 'No flags'),
        button('See all orders', () => $('filter-all').click(), 'text-link'),
      );
    $('extra').hidden = !review.loose.length;
    $('extra-title').textContent =
      review.loose.length +
      (review.loose.length === 1
        ? ' posted deposit without an order'
        : ' posted deposits without orders');
    $('extra-body').replaceChildren(
      ...review.loose.map((c) =>
        el(
          'p',
          c.ref +
            ' · ' +
            money(c.amount) +
            ' JOD · ' +
            (c.note ? 'Note ' + c.note : 'No order note') +
            (batch.history.some((p) => p.ref.toUpperCase() === c.ref.toUpperCase())
              ? ' · Used before'
              : ''),
        ),
      ),
    );
  }

  let draft,
    tab,
    token = 0;
  const dataFields = [
    [
      ['Order ID', 'AM-108'],
      ['JOD', '12.500'],
      ['Reference', 'Optional'],
    ],
    [
      ['Reference', 'BK-450'],
      ['JOD', '12.500'],
      ['Status', 'posted'],
      ['Order note', 'Optional'],
    ],
    [
      ['Reference', 'BK-450'],
      ['Order ID', 'AM-108'],
    ],
  ];
  const nouns = ['order', 'deposit', 'past pair'];
  function fieldsFor(index) {
    $('manual-title').textContent = 'Enter one ' + nouns[index] + ' by hand';
    $('fields').replaceChildren();
    for (const [i, [name, placeholder]] of dataFields[index].entries()) {
      const wrap = el('label', name);
      const cell = el(name === 'Status' ? 'select' : 'input');
      if (name === 'Status') {
        for (const option of ['Choose…', 'posted', 'pending', 'reversed']) {
          const o = el('option', option);
          o.value = option === 'Choose…' ? '' : option;
          cell.append(o);
        }
      } else {
        cell.placeholder = placeholder;
        cell.autocapitalize = 'off';
        cell.autocomplete = 'off';
        cell.spellcheck = false;
        if (name === 'JOD') cell.inputMode = 'decimal';
      }
      cell.id = 'cell-' + i;
      cell.onkeydown = (e) => {
        if (e.key === 'Enter') {
          e.preventDefault();
          if (i < dataFields[index].length - 1) $('cell-' + (i + 1)).focus();
          else addRow(true);
        }
      };
      wrap.append(cell);
      $('fields').append(wrap);
    }
    $('insert').textContent = 'Add ' + nouns[index];
  }
  function staged() {
    return dataFields[tab].map((_, i) => $('cell-' + i).value.trim());
  }
  function addRow(required = false) {
    const parts = staged();
    if (!parts.some(Boolean) && !required) return true;
    $('manual').open = true;
    try {
      const kind = tabs[tab],
        def = blank[kind],
        current = draft[kind].trimEnd() || def;
      if (parts.some((cell) => /[,"\t\r\n]/.test(cell)))
        throw Error('Enter one value per field without commas, tabs or quotation marks.');
      const sep = current.split('\n')[0].includes('\t') ? '\t' : ',';
      const width = current.split('\n')[0].split(sep).length;
      if (width === parts.length - 1 && !parts[parts.length - 1]) parts.pop();
      const next = current + '\n' + parts.join(sep);
      readBatch({ ...blank, orders: 'order_id,jod,reference\nTEMP,1,', [kind]: next });
      draft[kind] = next;
      $('raw').value = next;
      $('raw').scrollTop = $('raw').scrollHeight;
      token++;
      fieldsFor(tab);
      alertEdit();
      if (required) $('cell-0').focus();
      return true;
    } catch (e) {
      alertEdit(e.message);
      $('editor-err').scrollIntoView({ block: 'nearest' });
      return false;
    }
  }
  $('insert').onclick = () => addRow(true);
  $('discard').onclick = () => {
    fieldsFor(tab);
    alertEdit();
    $('cell-0').focus();
  };
  function move(target) {
    if (target === tab) return;
    if (!addRow()) return;
    chooseTab(target, true);
  }

  const tabs = ['orders', 'credits', 'history'];
  const tabNames = ['Orders', 'Deposits', 'Past use'];
  const hints = [
    'Use a short order ID, the amount in JOD and a shared transaction reference when available. Leave the reference blank if unknown.',
    'List incoming deposits only. Give each a unique reference, amount and status (posted, pending or reversed). The optional order_note can hold one order code from your own records.',
    'Optional. Paste a previous private history CSV. Reusing any listed order ID or payment reference blocks the order. No cross-batch check runs without this list.',
  ];
  function alertEdit(t = '') {
    $('editor-err').hidden = !t;
    $('editor-err').textContent = t;
  }
  function chooseTab(index, focus = false) {
    tab = index;
    fieldsFor(tab);
    token++;
    $('input-file').value = '';
    alertEdit();
    $('edit-tabs').replaceChildren();
    tabs.forEach((k, i) => {
      const b = button(tabNames[i], () => move(i), '', 'tab-' + k);
      b.setAttribute('aria-pressed', String(tab === i));
      $('edit-tabs').append(b);
    });
    $('raw').value = draft[tabs[tab]];
    $('edit-label').textContent = tabNames[tab] + ' · CSV or pasted cells';
    $('edit-hint').textContent = hints[tab];
    $('raw').placeholder = blank[tabs[tab]];
    $('advance').hidden = tab === 2;
    $('advance').textContent = tab === 0 ? 'Next · Deposits' : 'Add past use';
    if (focus) ($('manual').open ? $('cell-0') : $('raw')).focus();
  }
  $('raw').oninput = () => {
    token++;
    draft[tabs[tab]] = $('raw').value;
    alertEdit();
  };
  $('advance').onclick = () => move(tab + 1);
  $('new').onclick = () => openRecords(false);
  $('edit').onclick = () => openRecords(true);
  function openRecords(existing) {
    readingFile(false);
    draft = existing ? serialize(batch) : { ...blank };
    $('edit-title').textContent = existing ? 'Edit records' : 'New batch';
    $('manual').open = !existing;
    $('editor').dataset.demo = String(existing && sampleMode);
    chooseTab(0);
    open('editor');
  }
  function clearDraft() {
    token++;
    readingFile(false);
    draft = null;
    $('fields').replaceChildren();
    $('raw').value = '';
    $('input-file').value = '';
    alertEdit();
  }
  $('editor').onclose = () => {
    if (!$('editor').open) clearDraft();
  };
  $('template').onclick = () =>
    save(
      'Sample-' + tabs[tab] + '.csv',
      tab === 2 ? blank.history + '\nBK-300,AM-003\n' : sample[tabs[tab]] + '\n',
    );
  $('choose').onclick = () => {
    if (staged().some(Boolean)) {
      alertEdit('Add or clear the row before selecting a file.');
      return;
    }
    $('input-file').value = '';
    $('input-file').click();
  };
  // A selected file must be read before the old contents can be compared.
  // Closing the dialog invalidates any in-flight read through the token.
  function readingFile(busy) {
    $('editor').setAttribute('aria-busy', String(busy));
    for (const element of $('editor').querySelectorAll(
      'button:not([data-close]), textarea, #fields input, select',
    ))
      element.disabled = busy;
    $('choose').textContent = busy ? 'Reading file…' : 'Open CSV';
  }
  $('input-file').onchange = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    const frame = ++token;
    readingFile(true);
    try {
      if (file.size > 200000) throw Error('Choose a CSV or TSV smaller than 200 KB.');
      const contents = await file.text();
      if (frame !== token || !$('editor').open) return;
      if (/[\u0000\ufffd]/.test(contents)) throw Error('Save as UTF-8 CSV first.');
      $('raw').value = contents;
      draft[tabs[tab]] = contents;
      alertEdit();
    } catch (e) {
      if (frame === token && $('editor').open)
        alertEdit(e.message + ' The previous list is unchanged.');
    } finally {
      if (frame === token) readingFile(false);
    }
  };
  $('apply').onclick = () => {
    try {
      if (!addRow()) return;
      const data = readBatch(draft);
      const isSample =
        $('editor').dataset.demo === 'true' ||
        (data.orders.length === 6 &&
          data.orders.every((o) => /^AM-10[1-6]$/.test(o.id)) &&
          data.credits.length === 6 &&
          data.credits.every((c) => /^BK-40[1-6]$/.test(c.ref)));
      start(data, isSample);
      $('editor').close();
      topFocus();
    } catch (e) {
      const index = tabNames.findIndex((name) => e.message.startsWith(name));
      if (index >= 0 && tab !== index) chooseTab(index);
      alertEdit(e.message);
      $('editor-err').scrollIntoView({ block: 'nearest' });
    }
  };
  $('pack').onclick = () => {
    const snap = snapshot(batch, checked, sampleMode);
    $('pack-note').textContent =
      snap.released +
      ' of ' +
      batch.orders.length +
      ' checked. Everything else stays on hold. This list leaves out amounts and bank references.';
    $('slip').textContent = snap.packing;
    $('copy-info').textContent = '';
    $('save-list').onclick = () =>
      save((sampleMode ? 'Sample-' : '') + 'Packing-list.txt', snap.packing + '\n', 'text/plain');
    $('history').disabled = !snap.released || !snap.history;
    if (!snap.history)
      $('copy-info').textContent =
        'Past use exceeds the 1,000-row limit. Keep the lists separately. History export is unavailable.';
    $('history').onclick = () =>
      save((sampleMode ? 'Sample-' : '') + 'Private-history.csv', snap.history);
    const copy = async () => {
      try {
        await navigator.clipboard.writeText(snap.packing);
        if ($('copy-list').onclick !== copy || !$('handoff').open) return;
        $('copy-info').textContent = 'Order codes and decisions copied.';
      } catch {
        if ($('copy-list').onclick !== copy || !$('handoff').open) return;
        const range = document.createRange();
        range.selectNodeContents($('slip'));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        $('copy-info').textContent =
          'The list is selected. Choose Copy on your device or use Save list.';
      }
    };
    $('copy-list').onclick = copy;
    open('handoff');
  };
  function clearHandoff() {
    $('copy-info').textContent = '';
    $('pack-note').textContent = '';
    $('slip').replaceChildren();
    $('save-list').onclick = $('history').onclick = $('copy-list').onclick = null;
  }
  $('handoff').onclose = () => {
    if (!$('handoff').open) clearHandoff();
  };
  start(readBatch(sample), true);
  return {
    focus: topFocus,
    closeDialogs,
    clear() {
      // Switching to a shared-device activity must forget every copy, including
      // undo state, an open editor, the list preview and in-flight file reads.
      closeDialogs();
      clearDraft();
      clearHandoff();
      start(readBatch(sample), true);
    },
  };
}
