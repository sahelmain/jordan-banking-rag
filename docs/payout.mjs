import tourCSS from './payout/tour.css';
import workspaceCSS from './payout/workspace.css';
import template from './payout/view.html';
import van from './payout/van.svg';
import { mountTour } from './payout/tour.mjs';
import {
  blankLedger,
  localDay,
  checkLedger,
  restoreBook,
  saveBook,
  rowCount,
} from './payout/records.mjs';
import { reconcile } from './payout/ledger.mjs';
import { example } from './payout/sample.mjs';
import { tracker, issues } from './payout/tracker.mjs';
import { intake } from './payout/intake.mjs';
import { couriers, cashflow } from './payout/insights.mjs';
import { button, jump, download, callout, edit } from './payout/ui.mjs';
const pages = {
  tracker: ['Payment tracker', tracker],
  reader: ['AI document reader', intake],
  issues: ['What needs a check?', issues],
  couriers: ['Which courier fits?', couriers],
  forecast: ['Cash due next week', cashflow],
};
function setup(host, navigate) {
  const root = host.shadowRoot || host.attachShadow({ mode: 'open' });
  const style = document.createElement('style');
  style.textContent = tourCSS + '\n' + workspaceCSS;
  const shell = document.createElement('template');
  shell.innerHTML = template.replace('{{van}}', () => van);
  root.replaceChildren(style, shell.content.cloneNode(true));
  const $ = (key) => root.getElementById(key),
    on = (id, listener) => {
      if ($(id)) $(id).onclick = listener;
    };
  const tour = mountTour(root);
  const sync = () => host.toggleAttribute('data-modal', $('modal')?.open === true);
  const modal = $('modal');
  const observer = new MutationObserver(sync);
  observer.observe(modal, { attributes: true, attributeFilter: ['open'] });
  let active = 'check',
    book = example(),
    demo = true,
    training = false,
    previous,
    dispose,
    message = '',
    alive = true;
  const open = (title, content) => {
    tour.open(title, content);
    sync();
  };
  const close = () => {
    if (modal.open) modal.close();
    sync();
  };
  function go(page) {
    navigate('#payout-' + page);
  }
  const ctx = { $, on, open, close, go, commit, screen: $('screen'), lastKind: '' };
  // At midnight in Amman, do not overwrite an import or an edit in progress.
  function checkDate() {
    if (
      !alive ||
      host.hidden ||
      document.hidden ||
      active === 'check' ||
      !ctx.report ||
      ctx.report.today === localDay() ||
      $('refresh-dates')
    )
      return;
    const banner = document.createElement('div');
    banner.className = 'banner warning';
    banner.setAttribute('role', 'status');
    banner.innerHTML =
      'A new day has started in Amman. Finish any edits before refreshing. ' +
      button('refresh-dates', 'Refresh dates', 'textButton', 'reset');
    $('book-message').prepend(banner);
    on('refresh-dates', () => visit(active));
  }
  let dateTimer;
  document.addEventListener('visibilitychange', checkDate);
  function visit(page, focus = true) {
    if (!alive) return;
    leave();
    active = page;
    const guided = page === 'check',
      today = localDay();
    const report = reconcile(book, today);
    Object.assign(ctx, { report, book, demo, training });
    $('tour').hidden = !guided;
    $('workspace').hidden = guided;
    for (const a of $('tools-nav').querySelectorAll('[data-page]')) {
      if (a.dataset.page === page) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    }
    $('issue-count').textContent =
      !guided && report.issues.length ? ' ' + report.issues.length : '';
    if (!guided) {
      dateTimer = setInterval(checkDate, 60000);
      const [name, show] = pages[page];
      $('workspace-title').textContent = name;
      $('source').textContent =
        (demo ? 'Fictional shop' : training ? 'Practice ledger' : 'Your masked ledger') +
        ' · ' +
        today;
      $('book-actions').innerHTML =
        `${demo ? button('fresh', 'Start my ledger', 'primary') : button('save-ledger', 'Save ledger', 'primary', 'save')}${button('book-menu', demo ? 'Open ledger' : 'Manage', 'secondary', 'folder')}`;
      on('book-menu', () => manage(demo));
      on('fresh', fresh);
      on('save-ledger', save);
      $('book-message').innerHTML =
        `<div class="workspaceLine"><span></span>${previous ? button('revert', 'Undo last change', 'textButton', 'reset') : ''}</div>`;
      $('book-message').querySelector('span').textContent =
        (message ? message + ' ' : '') +
        (demo
          ? 'Sample records only. Start a ledger or import your own masked rows.'
          : training
            ? 'Practice records only. Private imports start a separate ledger.'
            : 'Save before leaving, reloading or opening Split the fare or Study. Saved files are unencrypted.');
      message = '';
      on('revert', () => {
        if (!previous) return;
        ({ book, demo, training } = previous);
        previous = null;
        message = 'Change undone.';
        visit(active);
      });
      if (!rowCount(book) && page !== 'reader') {
        ctx.screen.innerHTML = callout(
          'Start with a delivery',
          'Add a masked parcel, its delivery fee and due date. You can import batches and credits later.',
          `<div class="actions">${button('manual-start', 'Enter a record', 'primary')}${jump('reader', 'Read a file', 'secondary')}</div>`,
        );
        on('manual-start', () => edit(ctx));
      } else dispose = show(ctx);
    }
    if (focus) {
      $(guided ? 'title' : 'workspace-title').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  function leave() {
    clearInterval(dateTimer);
    close();
    if (dispose) dispose();
    dispose = null;
    ctx.screen.replaceChildren();
    $('body')?.replaceChildren();
    $('notice').textContent = '';
  }
  function clear() {
    alive = false;
    leave();
    observer.disconnect();
    tour.destroy();
    document.removeEventListener('visibilitychange', checkDate);
    root.onclick = null;
    root.replaceChildren();
    previous = null;
    book = blankLedger();
    ctx.book = book;
    ctx.report = null;
    host.removeAttribute('data-modal');
  }
  function commit(updated, fictional, note, next = active, practice = training) {
    const clean = checkLedger(updated);
    previous = { book, demo, training };
    book = clean;
    demo = fictional;
    training = !demo && practice;
    message = note;
    if (active !== next) go(next);
    else visit(next);
  }
  function switchBook(next, isDemo, notice, practice = false) {
    book = checkLedger(next);
    demo = isDemo;
    training = practice;
    previous = null;
    message = notice;
    ctx.lastKind = '';
    go('tracker');
  }
  function confirmSwitch(title, btn, fn) {
    if (demo || !rowCount(book)) return fn();
    open(
      title,
      `<p class="introText">This replaces all ${rowCount(book)} current rows and clears undo. Save any records you want to keep first.</p><div class="actions">${button('keep-copy', 'Save current ledger', 'secondary', 'save')}${button('proceed', btn, 'primary')}${button('abort-switch', 'Cancel', 'textButton')}</div><p class="fine" role="status" id="copy-status"></p>`,
    );
    on('keep-copy', () => {
      save(false);
      $('copy-status').textContent =
        'Download requested. Check that the ledger saved before replacing your rows.';
    });
    on('proceed', fn);
    on('abort-switch', close);
  }
  function fresh() {
    confirmSwitch('Clear this ledger?', 'Clear ledger', () =>
      switchBook(
        blankLedger(),
        false,
        'Your new ledger is empty. Use fictional or masked records.',
      ),
    );
  }
  function save(dismiss = true) {
    download(
      'Payout-Check-' + (demo || training ? 'practice-' : '') + localDay() + '.json',
      saveBook(book, demo || training),
    );
    if (dismiss) {
      close();
      tour.announce('Unencrypted file prepared. Keep it on your own device.');
    }
  }
  function manage(showInput = false) {
    open(
      'Manage this ledger',
      `<p class="introText">${rowCount(book)} source rows. Save a private JSON file to continue on another day. It contains unencrypted ledger fields. Original documents and pasted text are left out.</p>
    <div class="actions">${button('save-book', 'Save ledger', 'primary', 'save')}${button('open-book', 'Open ledger', 'secondary', 'folder')}</div>
    <div id="load-area" ${showInput ? '' : 'hidden'}><label for="book-file">Choose a Payout Check ledger file</label><input type="file" id="book-file" accept=".json,application/json"><p class="fine error" role="alert" id="load-error"></p></div>
    <h3>Switch workspace</h3><div class="actions">${button('new-book', 'Start empty')}${button('sample-book', 'Load fictional shop')}</div>
    <p class="fine">This tab clears records when you reload, leave or open a shared activity. Use the saved file to resume. A saved ledger can be edited and cannot prove a bank payment.</p>`,
    );
    on('save-book', save);
    on('new-book', fresh);
    on('sample-book', () =>
      confirmSwitch('Load fictional records?', 'Load sample', () =>
        switchBook(example(), true, 'Loaded a fresh fictional shop.'),
      ),
    );
    on('open-book', () => {
      $('load-area').hidden = false;
      $('book-file').click();
    });
    const input = $('book-file'),
      error = $('load-error');
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      try {
        if (!/\.json$/i.test(file.name) || file.size > 3000000)
          throw Error('Choose a Payout Check JSON ledger under 3 MB.');
        const restored = restoreBook(await file.text());
        if (!alive || !modal.open || $('book-file') !== input || input.files[0] !== file) return;
        confirmSwitch('Replace this ledger?', 'Open saved rows', () =>
          switchBook(
            restored.book,
            false,
            'Saved rows reopened. Recalculated using today’s date.',
            restored.demo,
          ),
        );
      } catch (e) {
        error.textContent = e.message || 'Check the file.';
      }
    };
  }
  on('useStory', () =>
    confirmSwitch('Open the fictional shop?', 'Load example', () =>
      switchBook(
        example(localDay(), tour.state),
        true,
        'The six walkthrough parcels appear under Cedar. Search AM- in All parcels.',
      ),
    ),
  );
  on('about-payout', () =>
    open(
      'How Payout Check works',
      `<p class="introText">One courier transfer can cover many parcels. Order Check handles prepaid orders. Payout Check follows cash on delivery.</p>
    <h3>1. Check the records</h3><p>Enter deliveries and agreed fees. Add each courier statement and its corresponding bank credit. Use consistent masked codes across all lists, and one current credit per payout reference.</p>
    <h3>2. Resolve differences</h3><p>Only an exact posted credit with matching, unique statement lines clears a payout. Pending or reversed credits, missing lines and conflicting records stay open. Confirm actual funds with your bank.</p>
    <h3>3. Plan ahead</h3><p>Track promises, compare similar delivery attempts and estimate the next seven days. These are estimates from supplied records. There is no bank connection or automated money movement.</p>
    <h3>Privacy</h3><p>Use fictional or masked values. Reader models and software load from this site. Records stay in memory in this tab. Saving creates a local file, which is not encrypted. No messages are sent.</p>
    <div class="actions">${jump('reader', 'Open the reader', 'primary')}${jump('tracker', 'View tracker', 'secondary')}</div>`,
    ),
  );
  root.onclick = (e) => {
    const a = e.target.closest('a[data-page]');
    if (
      !a ||
      e.defaultPrevented ||
      e.metaKey ||
      e.ctrlKey ||
      e.altKey ||
      e.shiftKey ||
      e.button !== 0
    )
      return;
    e.preventDefault();
    go(a.dataset.page);
  };
  return { visit, leave, clear, closeDialogs: close };
}
export { setup };
