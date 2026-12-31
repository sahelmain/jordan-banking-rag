import { isOrderCheckShortcut, setupOrderCheck } from './order-check/view.mjs';
import { setupFare, setupStudy } from './activity-ui.mjs';
import { setupPractice, storyLinks } from './practice.mjs';
import { prepareReturnVisits } from './return-visits.mjs';
import { references, topics, trustedSource } from './sources.mjs';
import { firstAnswer } from './first-answer.mjs';
import { modelRequest, focusRange } from './grounding.mjs';
import docs from './knowledge.json' with { type: 'json' };
import {
  makeQuestions,
  findQuestions,
  exampleLinks,
  abroadPrompts,
  abroadRelated,
  cliqRelated,
} from './questions.mjs';

// The same module starts in the head. Keep the app usable even if that
// script is unavailable. An early question will be processed once ready.
const automatic = import('./start.mjs').then(
  (module) => module.localAI,
  () => null,
);

const $ = (s) => document.querySelector(s);
const text = (tag, value, cls) => {
  const item = document.createElement(tag);
  item.textContent = value;
  if (cls) item.className = cls;
  return item;
};
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS(svg.namespaceURI, 'use');
  use.setAttribute('href', '#' + name);
  svg.setAttribute('aria-hidden', 'true');
  svg.append(use);
  return svg;
}
function sourceLink(d) {
  const link = text('a', d.source, 'link');
  link.target = '_blank';
  link.href = d.url;
  link.rel = 'noopener noreferrer';
  link.append(icon('external'));
  return link;
}
function appendSources(parent, note, number) {
  const main = sourceLink(note);
  if (number) main.prepend(document.createTextNode('[' + number + '] '));
  if (note.background) {
    const reports = text('div', '', 'reports');
    reports.append(main, sourceLink(note.background));
    parent.append(reports);
  } else {
    parent.append(main);
    if (note.handbook) {
      const extra = text('span', '', 'handbook');
      extra.append(sourceLink(note.handbook));
      parent.append(extra);
    }
  }
}

// Keep every word of the cited note in order. Separate the action from
// the schedule without asking the model to abbreviate a dated condition.
function answerParagraph(note) {
  if (note.topic !== 'travel') return text('p', note.text);
  const para = text('p', '');
  const lead = note.text.indexOf('. ') + 1;
  const dates = note.text.search(/ From \d+ /);
  para.append(text('strong', note.text.slice(0, lead)));
  if (dates > lead) {
    para.append(note.text.slice(lead, dates), text('span', note.text.slice(dates), 'schedule'));
  } else para.append(note.text.slice(lead));
  return para;
}
const box = $('#answer'),
  input = $('#question');
let questions, ask, turn;
let activeTopic = '';
const categories = { '': 'All', ...topics, travel: 'Banking abroad' };
const compactNames = { wallet: 'Wallets', travel: 'Abroad', bills: 'Bills' };
const glyph = (topic) => icon(topic === 'travel' ? 'globe' : topic || 'all');

const menu = $('#menu');
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  $('#nav').classList.toggle('open', open);
}
menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true');
const nav = $('#nav');
function openDialog(dialog) {
  // A hidden mobile link cannot receive focus when the dialog closes.
  if (menu.getAttribute('aria-expanded') === 'true') {
    menu.focus({ preventScroll: true });
    toggleMenu(false);
  }
  dialog.showModal();
}
$('.repo').onclick = () => toggleMenu(false);
for (const event of ['pointerdown', 'focusin']) {
  document.addEventListener(event, (e) => {
    if (!nav.contains(e.target) && !menu.contains(e.target)) toggleMenu(false);
  });
}
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggleMenu(false);
    menu.focus();
  }
});
const fullHint = input.placeholder;
function fitInput() {
  if ($('#guide').hidden) return;
  const hint =
    innerWidth < 365 ? 'Ask a question…' : innerWidth < 620 ? 'Ask about payments…' : fullHint;
  if (input.placeholder !== hint) input.placeholder = hint;
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 144) + 'px';
}
// Only view names and fixed public examples appear in the page address.
let practice, orderCheck, leaveFare, leaveStudy, currentMode, payouts;
const payoutPages = ['check', 'tracker', 'reader', 'issues', 'couriers', 'forecast'];
const payoutShortcuts = new Map([
  ['payout check', 'check'],
  ['open payout check', 'check'],
  ['where is my payout', 'check'],
  ['check my payouts', 'tracker'],
  ['track my payments', 'tracker'],
  ['track my payouts', 'tracker'],
  ['read a statement', 'reader'],
  ['scan my statement', 'reader'],
  ['document reader', 'reader'],
  ['check courier fees', 'issues'],
  ['missing payouts', 'issues'],
  ['compare couriers', 'couriers'],
  ['which courier pays fastest', 'couriers'],
  ['cash flow forecast', 'forecast'],
  ['predict my cash flow', 'forecast'],
  ['how much will i receive next week', 'forecast'],
]);
let payoutRequest = 0;
async function enterPayout(page, focus) {
  const id = ++payoutRequest;
  const host = $('#payout-view');
  try {
    const { setup } = await import('./payout.mjs');
    if (currentMode !== 'payout' || id !== payoutRequest) return;
    payouts ??= setup(host, (hash) => {
      setPage(hash);
      openLinkedExample(true);
    });
    payouts.visit(page, focus);
  } catch {
    if (currentMode !== 'payout' || id !== payoutRequest) return;
    payouts?.clear();
    payouts = null;
    const node = host.shadowRoot || host;
    node.replaceChildren(
      text('p', 'Could not open Payout Check. Reconnect and reload the guide.', 'measure'),
    );
  }
}
const sections = {
  practice: ['#practice', 'Practice CliQ payments'],
  orders: ['#orders-view', 'Order Check'],
  payout: ['#payout-view', 'Payout Check'],
  fare: ['#fare', 'Split the fare'],
  study: ['#study-view', 'One-minute study'],
  guide: ['#guide', 'Ask about payments in Jordan'],
};
function showSection(mode) {
  toggleMenu(false);
  if (currentMode !== mode) {
    if (currentMode === 'fare') leaveFare();
    if (currentMode === 'study') leaveStudy();
    if (currentMode === 'payout') payouts?.leave();
    if (mode === 'orders') {
      orderCheck ??= setupOrderCheck($('#orders-view'), $('#orders-template'));
    }
    if (mode === 'fare' || mode === 'study') {
      // Clear records even if the owner visited Ask or Practice in between.
      orderCheck?.clear();
      payouts?.clear();
      payouts = null;
      // Shared-device activities must never reveal the last person's typed
      // question or catalog search when another person takes the phone.
      activeTopic = '';
      reset(false);
      clearFilters();
    }
  }
  currentMode = mode;
  for (const [name, [selector]] of Object.entries(sections)) {
    $(selector).hidden = name !== mode;
    const link = $('#to-' + name);
    if (name === mode) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = 'Jordan Pay Guide | ' + sections[mode][1];
  const slot = $(
    mode === 'practice' ? '#practice-edition' : mode === 'guide' ? '#ask' : '#activity-edition',
  );
  if ($('#edition').parentElement !== slot) slot.append($('#edition'));
  if (mode === 'guide') fitInput();
}
function setPage(hash) {
  if (location.hash !== hash) history.pushState(null, '', hash);
}
function enterPractice(id) {
  setPage('#practice-' + id);
  showSection('practice');
  practice.load(id);
  $('#to-practice').href = '#practice-' + id;
  window.scrollTo(0, 0);
  $('#story-heading').focus({ preventScroll: true });
}
// Only named examples can be opened from a link. Never copy user input to a URL.
const linkedExamples = new Map(exampleLinks);
function clearExample() {
  if (linkedExamples.has(location.hash)) history.replaceState(null, '', '#questions');
}
function runExample(question, fromLink = false, place) {
  if (!fromLink) {
    if ($('#guide').hidden) setPage('#questions');
    clearExample();
  }
  showSection('guide');
  input.value = question;
  fitInput();
  showAnswer(place);
}
const chooser = $('#chooser');
const filter = $('#filter');
let selectedTopic = '';
function promptButton({ topic, question }) {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.topic = topic;
  const badge = text('span', '', 'badge');
  badge.append(glyph(topic));
  button.append(badge, text('span', question), icon('up-right'));
  button.onclick = () => {
    if (chooser.open) chooser.close();
    runExample(question);
  };
  return button;
}
function renderQuick() {
  if (!questions) return;
  for (const btn of $('#tabs').children)
    btn.setAttribute('aria-pressed', String(btn.dataset.topic === activeTopic));
  const value = input.value.trim();
  const pool = questions.all.filter((item) => !activeTopic || item.topic === activeTopic);
  const matches = value.length >= 3 ? findQuestions(pool, value) : [];
  const suggest = matches.length && matches.length < pool.length;
  $('#quick-title').textContent = suggest ? 'Suggested questions' : 'Common questions';
  const items = suggest ? matches.slice(0, 6) : activeTopic ? pool : questions.quick;
  $('#quick-list').replaceChildren(...items.map(promptButton));
  $('#quick').hidden = false;
}
function renderCatalog() {
  for (const btn of $('#topics').children)
    btn.setAttribute('aria-pressed', String(btn.dataset.topic === selectedTopic));
  const items = questions.all.filter((item) => !selectedTopic || item.topic === selectedTopic);
  const results = findQuestions(items, filter.value);
  const list = $('#catalog');
  list.replaceChildren(...results.map(promptButton));
  list.scrollTop = 0;
  $('#count').textContent = results.length
    ? results.length + (results.length === 1 ? ' question' : ' questions')
    : 'No matching questions. Try a different word or topic.';
  list.hidden = !results.length;
  $('#clear-filter').hidden = !!results.length;
}
function clearFilters() {
  filter.value = '';
  selectedTopic = '';
  renderCatalog();
}
function browse() {
  clearFilters();
  openDialog(chooser);
  // On touch screens keep the keyboard closed until the search field is tapped.
  if (matchMedia('(pointer: fine)').matches) filter.focus({ preventScroll: true });
}
function setupQuestions() {
  questions = makeQuestions(docs, topics);
  for (const { id, question } of questions.all) linkedExamples.set('#ask-' + id, question);
  $('#browse').append('Browse all ' + questions.all.length, icon('arrow'));
  $('#browse').onclick = browse;
  $('#allQuestions').onclick = browse;
  // Keep the main list and the dialog independent so closing the dialog
  // returns to the exact category the visitor was browsing.
  for (const [id, name] of Object.entries(categories)) {
    const btn = text('button', name);
    btn.type = 'button';
    btn.dataset.topic = id;
    if (compactNames[id])
      btn.replaceChildren(text('span', name, 'long'), text('span', compactNames[id], 'short'));
    const tab = btn.cloneNode(true);
    tab.prepend(glyph(id));
    tab.onclick = () => {
      activeTopic = id;
      renderQuick();
    };
    $('#tabs').append(tab);
    btn.onclick = () => {
      selectedTopic = id;
      renderCatalog();
    };
    $('#topics').append(btn);
  }
  filter.oninput = renderCatalog;
  chooser.onclose = () => {
    filter.value = '';
  };
  $('#clear-filter').onclick = () => {
    clearFilters();
    filter.focus();
  };
  renderQuick();
}
function choices(label, items, cls = 'followups', place) {
  const group = text('div', '', cls);
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  for (const item of items) {
    const [caption, question] = Array.isArray(item) ? item : [item, item];
    const button = text('button', caption);
    button.type = 'button';
    button.append(icon('arrow'));
    button.onclick = () => runExample(question, false, place);
    group.append(button);
  }
  return group;
}
function accessQuestions(place) {
  const primary = choices('More questions about banking abroad', abroadPrompts, 'followups', place);
  const related = document.createElement('details');
  related.append(
    text('summary', 'More about app access and payments'),
    choices('Related questions', abroadRelated, 'related', place),
  );
  box.append(primary, related);
}
function openLinkedExample(userNavigation = false) {
  const hash = location.hash;
  const id = storyLinks.get(hash);
  // A history navigation can also arrive while a modal is open.
  orderCheck?.closeDialogs();
  payouts?.closeDialogs();
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  if (id || !hash || hash === '#home' || hash === '#practice') {
    const goal = id || 'sale';
    showSection('practice');
    if (goal !== practice.id) practice.load(goal);
    $('#to-practice').href = '#practice-' + goal;
    if (userNavigation) $('#story-heading').focus({ preventScroll: true });
  } else if (hash.startsWith('#payout-') && payoutPages.includes(hash.slice(8))) {
    showSection('payout');
    enterPayout(hash.slice(8), userNavigation);
  } else if (hash === '#order-check') {
    showSection('orders');
    if (userNavigation) orderCheck.focus();
  } else if (hash === '#split-the-fare' || hash === '#study') {
    const mode = hash === '#study' ? 'study' : 'fare';
    showSection(mode);
    if (userNavigation) $('#' + mode + '-title').focus({ preventScroll: true });
  } else {
    showSection('guide');
    if (['#all-questions', '#faq', '#suggestions'].includes(hash)) {
      history.replaceState(null, '', '#questions');
      browse();
    } else {
      const question = linkedExamples.get(hash);
      if (question && ask) runExample(question, true);
      else if (userNavigation && hash === '#questions') input.focus({ preventScroll: true });
    }
  }
  window.scrollTo(0, 0);
}
function reset(focus = true) {
  clearExample();
  turn?.abort();
  box.replaceChildren();
  box.hidden = true;
  input.value = '';
  document.body.classList.remove('reading');
  fitInput();
  renderQuick();
  window.scrollTo(0, 0);
  if (focus) input.focus({ preventScroll: true });
}
async function showAnswer(previousPlace) {
  const question = input.value.trim();
  if (!ask || !question) {
    input.focus();
    return;
  }
  const destination = payoutShortcuts.get(
    question
      .toLowerCase()
      .replace(/[?.!]$/, '')
      .replace(/\s+/g, ' '),
  );
  if (destination || isOrderCheckShortcut(question)) {
    reset(false);
    setPage(destination ? '#payout-' + destination : '#order-check');
    openLinkedExample(true);
    return;
  }
  turn?.abort();
  turn = new AbortController();
  const { signal } = turn;
  let result = ask(question);
  if (result instanceof Promise) {
    // A link or follow-up can submit without firing an input event. Do
    // not leave the previous answer under a different question.
    box.hidden = true;
    box.replaceChildren();
    delete box.dataset.processed;
    const status = $('#status');
    status.textContent = 'Finding the relevant notes…';
    status.hidden = false;
    signal.addEventListener(
      'abort',
      () => {
        status.hidden = true;
      },
      { once: true },
    );
    result = await result;
    if (signal.aborted) return;
    status.hidden = true;
    if (!result) {
      status.textContent =
        'Search could not start. You can still choose one of the questions below.';
      status.hidden = false;
      renderQuick();
      return;
    }
  }
  const ok = result.status === 'answer';
  const travel = result.sources[0]?.topic === 'travel';
  if (result.status === 'private' || result.omitQuestion) {
    input.value = '';
    fitInput();
  }
  box.replaceChildren();
  delete box.dataset.processed;
  document.body.classList.add('reading');
  box.hidden = false;
  $('#quick').hidden = true;
  box.dataset.response = ok ? 'match' : 'notice';
  const heading = document.createElement('div');
  heading.className = 'row';
  const clear = text('button', '', 'link');
  // Keep the full accessible name when a long place shares this row.
  const caption = text('span', 'New');
  caption.append(text('span', ' question', 'question-word'));
  clear.append(icon('arrow'), caption);
  clear.onclick = () => reset();
  const title = ok
    ? result.sources.length > 1
      ? travel
        ? 'Using CliQ while abroad'
        : 'Comparing services'
      : result.sources[0].title
    : {
        private: 'Protect your information',
        action: 'I can explain how it works',
        clarify: result.title || 'Which service do you mean?',
        scope: 'I couldn’t verify that',
        long: 'Please shorten your question',
      }[result.status];
  // Only a related travel button can carry a place into the next answer.
  // Typed questions, other topics and private entries always start fresh.
  const place = result.location || (travel && previousPlace);
  if (place) {
    const label = text('span', place, 'place-name');
    label.prepend(icon('pin'));
    heading.classList.add('located');
    heading.append(label, clear);
    box.append(heading, text('h2', title));
  } else {
    heading.append(text('h2', title), clear);
    box.append(heading);
  }
  if (ok) {
    const notes = [];
    result.sources.forEach((d, i) => {
      if (travel && result.sources.length > 1)
        box.append(text('h3', i === 0 ? d.title : 'Where the money can go'));
      const para = answerParagraph(d);
      notes.push(para);
      box.append(para);
      appendSources(box, d, travel && result.sources.length === 1 ? null : i + 1);
    });
    if (result.sources.length === 1 && result.sources[0].id === 'travel-access')
      accessQuestions(place);
    if (result.sources[0].id === 'cliq-missing') {
      box.append(choices('Related CliQ questions', cliqRelated, 'related'));
    }
    if (['cliq-confirmation', 'cliq-qr'].includes(result.sources[0].id)) {
      const link = text('a', 'Selling by CliQ? Try Order Check', 'link practice-entry');
      link.href = '#order-check';
      link.append(icon('arrow'));
      box.append(link);
    }
    const route = travel
      ? 'travel'
      : { 'cliq-request': 'sale', 'cliq-return': 'return', 'cliq-wrong-recipient': 'return' }[
          result.sources[0].id
        ];
    if (route) {
      const button = text(
        'button',
        {
          sale: 'Practice a payment request',
          return: 'Try both ways to send it back',
          travel: 'Try the Dubai example',
        }[route],
        'link practice-entry',
      );
      button.type = 'button';
      button.append(icon('arrow'));
      button.onclick = () => enterPractice(route);
      box.append(button);
      if (route === 'sale') {
        const pair = text('a', 'Play Split the fare with a friend', 'link practice-entry');
        pair.href = '#split-the-fare';
        pair.append(icon('arrow'));
        box.append(pair);
      }
    }
    const trace = document.createElement('details');
    trace.append(text('summary', 'How was this answer found?'));
    const explanation = text('p', '', 'excerpt');
    trace.append(
      text(
        'p',
        travel
          ? 'The guide matches place names in your question on this device. It does not use GPS. It checks where you’re opening the app separately from where a payment is going. Your provider can confirm whether a particular network works.'
          : 'Search compares your words with English questions and notes, giving more weight to distinctive terms. The cited text summarizes the source. The full note stays visible so you can check any conditions.',
        'excerpt',
      ),
    );
    if (result.matches?.length > 1) {
      trace.append(
        text(
          'small',
          'Closest topics in order of relevance. Only the linked notes above were used.',
        ),
      );
      const list = document.createElement('ol');
      for (const m of result.matches)
        list.append(text('li', docs.find((d) => d.id === m.id).title));
      trace.append(list);
    }
    box.append(trace);
    const request = modelRequest(question, result);
    if (request)
      automatic.then((ai) => {
        if (!ai || signal.aborted) return;
        ai.run(request, signal, (generation) => {
          let highlighted = false;
          result.sources.forEach((note, index) => {
            const range = focusRange(note, generation, index, question);
            if (!range) return;
            const [a, b] = range;
            notes[index].replaceChildren(
              note.text.slice(0, a),
              text('mark', note.text.slice(a, b)),
              note.text.slice(b),
            );
            highlighted = true;
          });
          explanation.textContent = highlighted
            ? 'The on-device model and a separate wording check agreed on the highlighted sentence.'
            : 'The model checked the topic on this device. The guide shows the full note.';
          trace.append(explanation);
          box.dataset.processed = 'local';
        });
      });
  } else {
    const needsTopic = result.status === 'clarify' && !result.choices;
    if (!needsTopic) box.append(text('p', result.answer));
    if (result.choices) box.append(choices(title, result.choices, 'followups', place));
    else if (['scope', 'clarify', 'action'].includes(result.status)) {
      const matches = findQuestions(questions.all, question);
      const items =
        matches.length && matches.length < questions.all.length ? matches : questions.quick;
      const more = text(
        'button',
        'Browse all ' + questions.all.length + ' questions',
        'link browse',
      );
      more.setAttribute('aria-haspopup', 'dialog');
      more.onclick = browse;
      box.append(
        needsTopic
          ? text('p', 'Choose the closest question below or add more detail to yours.')
          : text('h3', 'Try a question below'),
        choices(
          'Suggested questions',
          items.slice(0, 3).map((item) => item.question),
        ),
        more,
      );
    }
  }
  box.focus({ preventScroll: true });
  // The compact view keeps the exact question above its answer.
  // Reset a scrolled catalog or a long answer when following a new link.
  window.scrollTo(0, 0);
}

$('#ask').onsubmit = (e) => {
  e.preventDefault();
  showAnswer();
};
input.onkeydown = (e) => {
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
    e.preventDefault();
    if (ask) showAnswer();
  }
};
input.oninput = () => {
  clearExample();
  if (!input.value) document.body.classList.remove('reading');
  fitInput();
  turn?.abort();
  box.hidden = true;
  box.replaceChildren();
  renderQuick();
};
window.addEventListener('resize', fitInput);
document.fonts?.ready.then(fitInput);
$('.brand').onclick = (event) => {
  event.preventDefault();
  activeTopic = '';
  toggleMenu(false);
  reset(false);
  enterPractice('sale');
};
$('#about').onclick = () => openDialog($('#guide-details'));
document.querySelectorAll('dialog').forEach((dialog) => {
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    )
      dialog.close();
  });
});
$('#showSources').onclick = () => openDialog($('#library'));
document.querySelectorAll('.close').forEach((b) => {
  b.onclick = () => b.closest('dialog').close();
});
$('#ai').onclick = () => openDialog($('#about-ai'));
let enableReturnVisits = prepareReturnVisits();
function displayStatus(state) {
  const mode = $('#mode');
  const labels = {
    starting: ['Starting', 'You can ask a question while the model starts.'],
    ready: ['Ready', 'The model is running on this device.'],
    fallback: [
      'Search only',
      'The model is unavailable. You can still ask questions and read cited answers.',
    ],
  };
  const [label, description] = labels[state];
  $('#mode-label').hidden = state === 'fallback';
  mode.textContent = label;
  mode.toggleAttribute('data-active', state === 'ready');
  $('#ai-state').textContent = description;
  if (enableReturnVisits && state !== 'starting') {
    enableReturnVisits();
    enableReturnVisits = null;
  }
}
automatic.then((ai) => (ai ? ai.watch(displayStatus) : displayStatus('fallback')));
try {
  const sources = docs.flatMap(references);
  if (!sources.every(trustedSource)) throw Error('Unexpected source');
  ask = firstAnswer(docs, GUIDE_EXAMPLES, () => import('./search.mjs'));
  const links = new Map(sources.map((d) => [d.url, d]));
  $('#references').append(...Array.from(links.values(), sourceLink));
  fitInput();
  $('#status').hidden = true;
  $('#submit').disabled = false;
  setupQuestions();
  practice = setupPractice({
    notes: docs,
    sourceLink,
    appendSources,
    askNote: runExample,
    changeScene: (id) => enterPractice(id),
  });
  leaveFare = setupFare();
  leaveStudy = setupStudy();
  // When sharing a device, returning through the back/forward cache
  // should not recover an individual choice or partial prediction.
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && currentMode === 'payout') openLinkedExample();
  });
  window.addEventListener('pagehide', () => {
    ++payoutRequest;
    payouts?.clear();
    payouts = null;
    orderCheck?.clear();
    if (currentMode === 'fare') leaveFare();
    if (currentMode === 'study') leaveStudy();
  });
  for (const a of document.querySelectorAll('.activity-source'))
    a.href = docs.find((d) => d.id === 'cliq-request').url;
  // Switch synchronously on an ordinary click. Browsers may queue hashchange
  // until after an immediate Back, which can otherwise skip the privacy reset.
  // Keep actual hrefs so copying links and opening a new tab still work.
  document.addEventListener('click', (event) => {
    if (
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const link = event.target.closest('a[href^="#"]');
    if (!link || !link.hash || link.target || link.hasAttribute('download')) return;
    event.preventDefault();
    if (location.hash === link.hash) {
      if (currentMode === 'study') leaveStudy();
      if (currentMode === 'fare') leaveFare();
    }
    if (link.id === 'after-fare') return enterPractice('sale');
    setPage(link.hash);
    openLinkedExample(true);
  });
  window.addEventListener('hashchange', () => openLinkedExample(true));
  openLinkedExample();
} catch {
  $('#status').hidden = false;
  $('#status').textContent = 'Could not load the sources. Please check your connection and reload.';
}
