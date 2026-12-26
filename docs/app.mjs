import { buildIndex, topics, trustedSource } from './retrieval.mjs';
import { promptFor, extractAnswer } from './grounding.mjs';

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
const box = $('#answer'),
  input = $('#question');
let docs,
  ask,
  model,
  turn,
  loading,
  round = 0;
let pending = Promise.resolve();
const sets = [
  ['cliq-missing', 'wallet-lost-phone', 'bills-channels', 'iban-format'],
  ['cliq-return', 'wallet-bank', 'bills-categories', 'iban-name'],
  ['cliq-wrong-recipient', 'wallet-close', 'bills-app', 'iban-purpose'],
  ['cliq-alias', 'wallet-request', 'bills-availability', 'iban-status'],
  ['cliq-unregistered', 'wallet-basic-phone', 'bills-channels', 'iban-format'],
];
function suggest() {
  $('#cards').replaceChildren();
  for (const id of sets[round % sets.length]) {
    const d = docs.find((doc) => doc.id === id);
    const btn = document.createElement('button');
    btn.className = 'card';
    btn.dataset.topic = d.topic;
    const label = text('strong', topics[d.topic]);
    const glyph = document.createElement('i');
    glyph.append(icon(d.topic));
    const q = d.queries[0];
    btn.append(glyph, label, text('span', q), icon('arrow'));
    btn.onclick = () => runExample(q);
    $('#cards').append(btn);
  }
  $('#suggestions').hidden = false;
}
function populateFAQs() {
  const tabs = $('#tabs');
  const list = $('#questions');
  function select(topic) {
    tabs
      .querySelectorAll('button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.topic === topic)));
    list.replaceChildren();
    for (const d of docs.filter((d) => d.topic === topic)) {
      const detail = document.createElement('details');
      detail.name = 'faq';
      const question = d.queries.find((q) => q.endsWith('?')) || d.title;
      detail.append(text('summary', question), text('p', d.text), sourceLink(d));
      list.append(detail);
    }
  }
  for (const [id, title] of Object.entries(topics)) {
    const b = text('button', title);
    b.dataset.topic = id;
    b.onclick = () => select(id);
    tabs.append(b);
  }
  select('cliq');
}
const menu = $('#menu');
function toggleMenu(open) {
  menu.setAttribute('aria-expanded', String(open));
  $('#nav').classList.toggle('open', open);
}
menu.onclick = () => toggleMenu(menu.getAttribute('aria-expanded') !== 'true');
$('#nav').onclick = () => toggleMenu(false);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    toggleMenu(false);
    menu.focus();
  }
});
function fitInput() {
  input.style.height = 'auto';
  input.style.height = Math.min(input.scrollHeight, 144) + 'px';
}
// Only named examples can be opened from a link. Never copy user input to a URL.
const travelExamples = [...document.querySelectorAll('#travel button')];
const linkedExamples = new Map([
  ['#outside-jordan', 'I’m outside Jordan.'],
  ['#city-example', 'I’m in São Paulo, Brazil.'],
  ['#country-example', 'I’m in Japan. Can I use CliQ to pay someone in Amman?'],
  ['#which-place', 'I’m in Safi.'],
  ...travelExamples.map((button) => ['#' + button.dataset.example, button.textContent.trim()]),
]);
function clearExample() {
  if (linkedExamples.has(location.hash))
    history.replaceState(null, '', location.pathname + location.search);
}
function runExample(question, fromLink = false) {
  if (!fromLink) clearExample();
  input.value = question;
  fitInput();
  showAnswer();
}
function choices(label, items, cls = 'followups') {
  const group = text('div', '', cls);
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', label);
  for (const item of items) {
    const [caption, question] = Array.isArray(item) ? item : [item, item];
    const button = text('button', caption);
    button.type = 'button';
    button.append(icon('arrow'));
    button.onclick = () => runExample(question);
    group.append(button);
  }
  return group;
}
function accessQuestions() {
  const primary = choices('More questions about banking abroad', [
    'What if I don’t have roaming?',
    'Can I use CliQ from abroad to pay in Jordan?',
    'Can I pay a foreign account with CliQ?',
  ]);
  const related = document.createElement('details');
  related.append(
    text('summary', 'More about app access and payments'),
    choices(
      'Related questions',
      [
        'Why did the CBJ restrict access to banking apps abroad?',
        'When will Jordan lift the overseas banking restrictions?',
        'Which currencies does CliQ accept?',
        'What if a CliQ transfer never arrives?',
        'What if I send money to the wrong person?',
        'I lost my phone abroad. How can I freeze my wallet?',
      ],
      'related',
    ),
  );
  box.append(primary, related);
}
function openLinkedExample() {
  const question = linkedExamples.get(location.hash);
  if (question && ask) runExample(question, true);
}
function reset() {
  clearExample();
  turn?.abort();
  box.replaceChildren();
  box.hidden = true;
  input.value = '';
  fitInput();
  input.focus();
}
function showAnswer() {
  const question = input.value.trim();
  if (!ask || !question) {
    input.focus();
    return;
  }
  turn?.abort();
  turn = new AbortController();
  const { signal } = turn;
  const result = ask(question);
  const ok = result.status === 'answer';
  const travel = result.sources[0]?.topic === 'travel';
  if (result.status === 'private') {
    input.value = '';
    fitInput();
  }
  box.replaceChildren();
  box.hidden = false;
  box.dataset.response = ok ? 'match' : 'notice';
  const heading = document.createElement('div');
  heading.className = 'row';
  const clear = text('button', 'New question', 'link');
  clear.onclick = reset;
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
  heading.append(text('h2', title), clear);
  box.append(heading);
  if (ok) {
    // The date, exception and provider check must stay together even in AI mode.
    if (model && !travel) {
      const gen = text('div', '', 'gen');
      gen.append(text('small', 'Generating an answer on your device…'));
      box.append(gen);
      const engine = model;
      pending = pending.then(async () => {
        if (signal.aborted) return;
        try {
          const draft = (await engine.generate(promptFor(question, result), signal)).trim();
          if (signal.aborted) return;
          const summary = extractAnswer(draft, result);
          if (summary === result.answer) {
            gen.replaceChildren(
              text(
                'small',
                'On-device AI selected the full source note' +
                  (result.sources.length > 1 ? 's.' : '.'),
              ),
            );
          } else if (summary) {
            gen.replaceChildren(
              text('small', 'AI summary · Excerpt from the cited guidance below'),
              text('p', summary),
            );
          } else
            gen.replaceChildren(
              text(
                'small',
                'Showing the original guidance because the AI draft could not be verified.',
              ),
            );
        } catch {
          if (!signal.aborted)
            gen.replaceChildren(
              text('small', 'AI summary unavailable. The source note is still available.'),
            );
        }
      });
    }
    result.sources.forEach((d, i) => {
      if (travel && result.sources.length > 1)
        box.append(text('h3', i === 0 ? d.title : 'Where the money can go'));
      const para = text('p', d.text);
      box.append(para);
      const a = sourceLink(d);
      a.prepend(document.createTextNode('[' + (i + 1) + '] '));
      box.append(a);
    });
    if (result.sources.length === 1 && result.sources[0].id === 'travel-access') accessQuestions();
    const trace = document.createElement('details');
    trace.append(text('summary', 'How was this answer found?'));
    trace.append(
      text(
        'p',
        travel
          ? 'The guide distinguishes the network you use to open your app from the destination of a transfer. It shows the full dated access note, even in AI mode. It cannot check your account or your provider’s current policy.'
          : 'Search compares your words with English questions and notes, giving more weight to distinctive terms. The cited text summarizes the source. The optional local model selects relevant sentences from these notes. The app checks the wording and keeps conditions and warnings.',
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
  } else {
    box.append(text('p', result.answer));
    if (result.choices) box.append(choices(title, result.choices));
  }
  box.focus({ preventScroll: true });
  const { top, bottom } = box.getBoundingClientRect();
  if (top < 0 || bottom > innerHeight - 15) {
    const form = $('#ask');
    const fits = bottom - form.getBoundingClientRect().top <= innerHeight - 15;
    (fits ? form : box).scrollIntoView({ block: 'start' });
  }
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
  fitInput();
  turn?.abort();
  box.hidden = true;
  box.replaceChildren();
};
window.addEventListener('resize', fitInput);
$('#swap').onclick = () => {
  round++;
  suggest();
};
$('#showSources').onclick = () => $('#library').showModal();
document.querySelectorAll('.close').forEach((b) => {
  b.onclick = () => b.closest('dialog').close();
});
const modal = $('#options'),
  enable = $('#enable'),
  label = $('#loading'),
  bar = $('progress');
$('#ai').onclick = () => modal.showModal();
modal.onclose = () => loading?.abort();
enable.onclick = async () => {
  if (loading) {
    loading.abort();
    return;
  }
  if (model) {
    reset();
    const old = model;
    model = null;
    $('#mode').textContent = 'Optional';
    delete $('#mode').dataset.active;
    enable.textContent = 'Download and run Qwen3';
    label.textContent = '';
    modal.close();
    await pending;
    await old.release();
    return;
  }
  loading = new AbortController();
  const { signal } = loading;
  bar.value = 0;
  enable.textContent = 'Cancel download';
  label.textContent = 'Preparing the download…';
  try {
    const { loadGenerator } = await import('./generator.mjs');
    signal.throwIfAborted();
    model = await loadGenerator((state, n) => {
      bar.hidden = state !== 'download';
      if (state === 'download') {
        if (bar.value !== n) {
          bar.value = n;
          label.textContent = 'Downloading Qwen3 · ' + n + '%';
        }
      } else label.textContent = 'Starting Qwen3 on this device…';
    }, signal);
    label.textContent = 'The model is running in this tab.';
    $('#mode').textContent = 'Active';
    $('#mode').dataset.active = 'yes';
    enable.textContent = 'Turn off the model';
    modal.close();
    if (input.value.trim()) showAnswer();
  } catch (e) {
    if (!signal.aborted) console.warn('Local generation unavailable', e.name);
    label.textContent = signal.aborted
      ? 'Download canceled.'
      : 'Could not start Qwen3. Check your connection or try desktop Chrome. Search still works.';
    enable.textContent = 'Download and run Qwen3';
  } finally {
    loading = null;
    bar.hidden = true;
  }
};
try {
  const data = await fetch('./knowledge.json');
  if (!data.ok) throw Error('Missing source file');
  docs = await data.json();
  if (!docs.every(trustedSource)) throw Error('Unexpected source');
  ask = buildIndex(docs);
  const links = new Map(docs.map((d) => [d.url, d]));
  $('#references').append(...Array.from(links.values(), sourceLink));
  populateFAQs();
  fitInput();
  suggest();
  $('#status').hidden = true;
  $('#submit').disabled = false;
  for (const button of travelExamples) button.onclick = () => runExample(button.textContent.trim());
  $('#travel').hidden = false;
  window.addEventListener('hashchange', openLinkedExample);
  openLinkedExample();
} catch {
  $('#status').textContent = 'Could not load the sources. Please check your connection and reload.';
}
