import { columns, kinds, labels, blankLedger, applyRows, toCSV } from './records.mjs';
import { reconcile } from './ledger.mjs';
import { samples } from './sample.mjs';
import { accepts, readDocument } from './documents.mjs';
import { readText, checkCandidate } from './reader.mjs';
import {
  escape,
  icon,
  fields,
  readFields,
  button,
  choose,
  edit,
  notes,
  price,
  download,
} from './ui.mjs';
function intake(ctx) {
  const { screen, $, on } = ctx;
  const shows = samples(ctx.report.today);
  let releasePage = () => {};
  let kind = ctx.lastKind || 'statements',
    result = null,
    controller = null,
    inProgress = false,
    disposed = false,
    sourceFile = '',
    readingSample = false;
  screen.innerHTML = `<div id="capture"><div class="loadGrid"><section class="entryPanel">
     <div class="entryHead">${choose(
       'file-kind',
       'What are you reading?',
       kinds.map((k) => [k, labels[k]]),
       kind,
     )}${button('type-row', 'Enter by hand', 'textButton')}</div>
     <p class="fine" id="entryNotes"></p>
     <div class="uploadArea" id="dropZone">
       <div class="sheetIcon">${icon('file')}</div>
       <div><strong>Open a masked file</strong><p>PDF, PNG, JPEG, WebP, CSV, TSV or text · Up to 8&nbsp;MB</p></div>
       <button class="secondary" id="choose-file">Choose file</button><input type="file" id="reader-file" accept="${accepts}" hidden aria-label="Choose a masked file">
     </div>
     <details class="scanControls"><summary>Scan settings</summary>
       ${choose(
         'language',
         'Text in images',
         [
           ['both', 'English and Arabic'],
           ['ara', 'Arabic first'],
           ['eng', 'English only'],
         ],
         'both',
       )}
       <label class="tickbox"><input type="checkbox" id="force-scan">Read PDF pages as images if their text is missing or out of order.</label>
       <p>Up to eight pages. Use a clear, upright scan with one column of labelled fields. Photos and scanned pages use an on-device recognition model.</p>
     </details>
     <div id="progress" role="status" class="fine" hidden></div>
     <div id="file-controls" hidden>${button('stop-reading', 'Cancel reading', 'textButton')}${button('retry-file', 'Read file again', 'textButton')}</div>
     <div class="entryHead examples"><label for="extracted">Paste or check the text</label><div class="inline">${button('sample-en', 'English sample', 'textButton')}<button class="textButton" id="sample-ar" lang="ar">مثال عربي</button></div></div>
     <textarea id="extracted" rows="7" maxlength="160000" dir="auto" autocomplete="off" spellcheck="false" placeholder="Paste masked figures, or choose a sample above."></textarea>
     <div id="corrections"></div>
     <p role="alert" class="error" id="parse-error"></p>
     <div class="actions">${button('interpret', 'Review fields', 'primary', 'file')}${button('clear-text', 'Clear', 'secondary')}</div>
    </section>
    <aside class="readHelp"><span class="eyebrow">On your device</span><h2>Check the details before saving</h2>
     <p>The reader looks for Arabic and English field names and suggests where each value belongs. You check the amounts and references against the original.</p>
     <h3>Example format</h3><pre id="example-format" dir="auto"></pre>${button('template-csv', 'Download blank CSV', 'textButton', 'save')}
     <p>Use one record type per file, plain column headers or labelled lines. Dates use YYYY-MM-DD. Amounts are in JD. Use the same masked courier alias and payout reference across lists.</p>
     <details><summary>Privacy and limits</summary><p>Leave out names, phone and account numbers, security codes and identifying details. Files stay on your device. The first PDF or image may need a connection to load public reader software. Only the fields you approve enter your ledger.</p>
     <p>Image quality, handwriting, tables and unusual layouts can cause mistakes. A readable document does not establish that a payment posted. Use a bank record you checked yourself.</p></details>
    </aside></div></div><div id="review" hidden></div>`;
  const file = $('reader-file'),
    input = $('extracted'),
    error = $('parse-error'),
    progress = $('progress'),
    zone = $('dropZone');
  const warn = (message) => (error.textContent = message);
  const info = (message) => {
    progress.hidden = !message;
    progress.textContent = message;
  };
  function sampleText() {
    return shows[kind][0];
  }
  function configure() {
    $('entryNotes').textContent = notes[kind];
    $('example-format').textContent = sampleText();
  }
  function cancel() {
    controller?.abort();
    controller = null;
  }
  function busy(value) {
    inProgress = value;
    for (const id of [
      'interpret',
      'choose-file',
      'extracted',
      'file-kind',
      'type-row',
      'sample-en',
      'sample-ar',
      'language',
      'force-scan',
    ])
      $(id).disabled = value;
    $('file-controls').hidden = !value && !sourceFile;
    $('stop-reading').hidden = !value;
    $('retry-file').hidden = value || !sourceFile;
  }
  function clear() {
    releasePage();
    cancel();
    input.value = '';
    sourceFile = '';
    result = null;
    readingSample = false;
    file.value = '';
    $('corrections').replaceChildren();
    warn('');
    info('');
    busy(false);
  }
  $('file-kind').onchange = (e) => {
    kind = e.target.value;
    ctx.lastKind = kind;
    if (readingSample) {
      clear();
    }
    configure();
    warn('');
  };
  on('clear-text', clear);
  on('template-csv', () =>
    download('Payout-' + kind + '-template.csv', toCSV(kind, []), 'text/csv;charset=utf-8'),
  );
  on('type-row', () => edit(ctx, kind));
  on('choose-file', () => file.click());
  on('stop-reading', () => {
    clear();
    info('Cancelled. No records added.');
  });
  on('retry-file', () => {
    if (sourceFile) load(sourceFile);
  });
  for (const [i, id] of ['sample-en', 'sample-ar'].entries())
    on(id, () => {
      clear();
      input.value = shows[kind][i];
      readingSample = true;
      info('Fictional example. Review the proposed fields before adding it.');
    });
  input.oninput = () => {
    warn('');
    if (result) {
      result = null;
      info('Text edited. Check the revised values against the original.');
    }
  };
  async function load(selected) {
    if (!selected || disposed) return;
    clear();
    sourceFile = selected;
    busy(true);
    const control = (controller = new AbortController());
    info('Reading on your device…');
    try {
      const doc = await readDocument(selected, {
        signal: control.signal,
        progress: (t) => {
          if (control === controller && !disposed) info(t);
        },
        language: $('language').value,
        forceScan: $('force-scan').checked,
      });
      if (disposed || control !== controller) return;
      result = doc;
      input.value = doc.text;
      info(
        doc.method +
          ' · ' +
          doc.pages +
          ' page' +
          (doc.pages === 1 ? '' : 's') +
          (doc.confidence !== null
            ? ' · Lowest page OCR score ' + doc.confidence + '/100. Check every digit.'
            : ' · Check the text below.'),
      );
      if (doc.corrections?.length) {
        $('corrections').innerHTML =
          `<details class="banner warning" open><summary>Check ${doc.corrections.length} Arabic number suggestions</summary><p>Original scan reading → suggested text</p>${doc.corrections.map((e) => `<p><bdi>${escape(e.before)}</bdi> → <bdi>${escape(e.after)}</bdi></p>`).join('')}</details>`;
      }
    } catch (e) {
      if (!disposed && control === controller) {
        info('');
        warn(e.message);
      }
    } finally {
      if (!disposed && control === controller) busy(false);
    }
  }
  file.onchange = () => load(file.files[0]);
  zone.ondragover = (e) => {
    e.preventDefault();
    zone.classList.add('over');
  };
  zone.ondragleave = () => zone.classList.remove('over');
  zone.ondrop = (e) => {
    e.preventDefault();
    zone.classList.remove('over');
    if (!inProgress) load(e.dataTransfer.files[0]);
  };
  on('interpret', () => {
    try {
      const parsed = readText(kind, input.value);
      warn('');
      preview(parsed);
    } catch (e) {
      warn(e.message);
    }
  });
  configure();
  function preview(parsed) {
    const { found, omitted, inferred } = parsed;
    const panel = $('review');
    $('capture').hidden = true;
    panel.hidden = false;
    const newLedger = ctx.demo || (ctx.training && !readingSample);
    const canAppend = !newLedger && ctx.book[kind].length > 0;
    const base = newLedger ? blankLedger() : ctx.book;
    let index = 0;
    panel.innerHTML = `<div class="entryHead"><h2 class="headingSmall" tabindex="-1" id="reviewTitle">Review ${found.length} ${found.length === 1 ? 'record' : 'records'}</h2>${button('edit-text', 'Back to text', 'textButton')}</div>
    <p class="fine">${newLedger ? 'Adding records starts a separate ledger. The example shop’s other records will stay out of it.' : 'Only the reviewed values below will be added.'}</p>
    ${readingSample ? '<div class="banner warning">These are fictional records. Keep them separate from your shop’s ledger.</div>' : ''}
    ${inferred.length ? `<div class="banner warning">Suggested headings · ${inferred.map(escape).join(' · ')}</div>` : ''}
    ${
      omitted.length
        ? `<details class="banner warning" open><summary>${omitted.length} lines need a manual check</summary><p>Some text could not be mapped. Go back to include any missing data.</p><pre>${omitted
            .slice(0, 20)
            .map((l) => l.number + ' · ' + escape(l.raw))
            .join('\n')}</pre></details>`
        : ''
    }
    <div class="loadGrid reviewGrid"><section class="entryPanel">
      <div class="entryHead"><b id="review-index"></b><div class="inline">${button('row-prev', 'Previous', 'chip')}${button('row-next', 'Next', 'chip')}</div></div>
      <div class="original"><strong id="lineNumber"></strong><pre id="line-text" dir="auto"></pre></div>
      <div id="original-panel"></div>
      <div id="proposed"></div><p class="error" role="alert" id="field-error"></p>
      ${button('remove-proposal', 'Skip this row', 'textButton danger')}
    </section>
    <div class="readHelp"><span class="eyebrow">Before adding</span><h2>${labels[kind]}</h2>
      ${
        canAppend
          ? choose(
              'import-mode',
              'How to add these rows',
              [
                ['append', 'Append to this list'],
                ['replace', 'Replace this list'],
              ],
              'append',
            )
          : ''
      }
      <p id="validity" role="status"></p><div id="check-result"></div>
      <label class="tickbox"><input type="checkbox" id="confirmed">I checked the fields, references, dates and amounts against the original${omitted.length ? ' and reviewed the skipped text' : ''}.</label>
      <p class="error" id="apply-error" role="alert"></p>
      ${button('commit-import', newLedger ? 'Start ledger with these rows' : 'Apply reviewed rows', 'primary')}
    </div></div>`;
    const active = $('commit-import'),
      approved = $('confirmed');
    const originalDemo =
      readingSample && !ctx.demo && !ctx.training && kinds.some((k) => ctx.book[k].length);
    function mode() {
      return $('import-mode')?.value || 'append';
    }
    const validate = () => {
      const checks = found.map((c) => checkCandidate(kind, c));
      const invalid = checks.filter((v) => v.error).length;
      const firstBad = checks.findIndex((v) => v.error);
      $('field-error').textContent = checks[index]?.error || '';
      $('validity').textContent =
        found.length -
        invalid +
        ' of ' +
        found.length +
        ' rows ready.' +
        (invalid ? ' Check row ' + (firstBad + 1) + '.' : '');
      $('check-result').replaceChildren();
      active.disabled = true;
      $('apply-error').textContent = '';
      if (originalDemo) {
        $('apply-error').textContent =
          'A sample cannot be added to an existing ledger. Use your own masked text, or start an empty ledger to try the example.';
        return;
      }
      if (invalid || !found.length) return;
      try {
        const next = applyRows(
            base,
            kind,
            checks.map((v) => v.row),
            mode(),
          ),
          view = reconcile(next, ctx.report.today);
        $('check-result').innerHTML =
          `<p>After this change · ${view.issues.length} checks, ${price(view.totals.matched)} matched.</p>${mode() === 'replace' ? `<p class="error">This replaces all ${ctx.book[kind].length} existing ${labels[kind].toLowerCase()}.</p>` : ''}`;
        active.disabled = !approved.checked;
        return next;
      } catch (e) {
        $('apply-error').textContent = e.message;
      }
    };
    function row() {
      const c = found[index],
        hasNet = c.values.net !== undefined;
      $('review-index').textContent = 'Row ' + (index + 1) + ' of ' + found.length;
      $('row-prev').disabled = index === 0;
      $('row-next').disabled = index === found.length - 1;
      $('remove-proposal').hidden = found.length === 1;
      releasePage();
      const n = result?.starts?.filter((start) => start <= (c.lastLine || c.line)).length;
      $('lineNumber').textContent = (n ? 'Page ' + n + ' · ' : '') + 'Source line ' + c.line;
      if (n && sourceFile) releasePage = sourcePreview($('original-panel'), sourceFile, n);
      $('line-text').textContent = c.source;
      $('proposed').innerHTML = fields(kind, c.values, 'intake', hasNet);
      const editFields = () => {
        c.values = readFields(ctx, kind, 'intake', hasNet);
        approved.checked = false;
        validate();
      };
      $('proposed').oninput = editFields;
      $('proposed').onchange = editFields;
      validate();
    }
    on('row-prev', () => {
      if (index > 0) {
        index--;
        row();
      }
    });
    on('row-next', () => {
      if (index < found.length - 1) {
        index++;
        row();
      }
    });
    on('remove-proposal', () => {
      if (found.length < 2) return;
      found.splice(index, 1);
      index = Math.min(index, found.length - 1);
      approved.checked = false;
      $('reviewTitle').textContent = 'Review ' + found.length + ' remaining';
      row();
    });
    approved.onchange = validate;
    if (canAppend)
      $('import-mode').onchange = () => {
        approved.checked = false;
        validate();
      };
    on('edit-text', () => {
      releasePage();
      panel.hidden = true;
      panel.replaceChildren();
      $('capture').hidden = false;
      input.focus();
    });
    on('commit-import', () => {
      const next = validate();
      if (!approved.checked || !next || disposed) return;
      ctx.lastKind = kind;
      ctx.commit(
        next,
        false,
        'Applied ' + found.length + ' reviewed ' + (found.length === 1 ? 'row.' : 'rows.'),
        'tracker',
        readingSample,
      );
    });
    row();
    $('reviewTitle').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
  return () => {
    disposed = true;
    releasePage();
    cancel();
    sourceFile = '';
    result = null;
  };
}
function sourcePreview(panel, file, page) {
  panel.innerHTML = `<details class="originalPage">
   <summary>View original page ${page}</summary>
   <p class="fine" role="status"></p>
   <div class="pageFrame" aria-label="Document preview" role="region" tabindex="0" hidden></div>
   <button type="button" class="textButton" hidden>Enlarge page</button>
 </details>`;
  const disclosure = panel.querySelector('details'),
    status = panel.querySelector('p'),
    frame = panel.querySelector('div'),
    zoom = panel.querySelector('button');
  let control,
    canvas,
    disposed = false;
  function clear() {
    control?.abort();
    control = null;
    if (canvas) {
      canvas.width = canvas.height = 0;
      canvas = null;
    }
    zoom.hidden = frame.hidden = true;
    frame.replaceChildren();
    frame.classList.remove('enlarged');
    zoom.textContent = 'Enlarge page';
  }
  zoom.onclick = () => {
    zoom.textContent = frame.classList.toggle('enlarged') ? 'Fit page' : 'Enlarge page';
  };
  disclosure.ontoggle = async () => {
    clear();
    if (disposed || !disclosure.open) return;
    const current = (control = new AbortController());
    status.textContent = 'Rendering this page on your device…';
    try {
      const rendered = await readDocument(file, { signal: current.signal, previewPage: page });
      if (disposed || control !== current) {
        rendered.width = rendered.height = 0;
        return;
      }
      canvas = rendered;
      canvas.setAttribute('role', 'img');
      canvas.setAttribute(
        'aria-label',
        'Original page ' + page + '. The extracted text appears above.',
      );
      frame.append(canvas);
      zoom.hidden = frame.hidden = false;
      status.textContent = '';
    } catch {
      if (!disposed && control === current)
        status.textContent = 'Preview unavailable. Check the fields against your own copy.';
    }
  };
  return () => {
    disposed = true;
    clear();
    panel.replaceChildren();
  };
}
export { intake };
