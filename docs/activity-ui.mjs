import { riders, share, fareOptions, fareResult, createStudy } from './activities.mjs';

const $ = (id) => document.getElementById(id);
function focusPage(section) {
  const heading = section.querySelector('h1');
  heading.focus({ preventScroll: true });
  window.scrollTo(0, 0);
}

function showPanel(mode, screen, focus = true) {
  const section = $(mode + '-' + screen);
  for (const panel of section.parentElement.children)
    if (panel.tagName === 'SECTION') panel.hidden = panel !== section;
  if (focus) focusPage(section);
}

// A new screen replaces the previous turn. No answers, guesses, choices or
// organizer totals are put in browser history.
export function setupFare() {
  const get = (name) => $('fare-' + name);
  let requester, guesses, stage;

  function show(screen, focus = true) {
    stage = screen;
    get('controls').hidden = screen === 'welcome';
    $('after-fare').hidden = screen !== 'reveal';
    showPanel('fare', screen, focus);
  }
  function clearGuesses() {
    guesses = [null, null];
    for (const item of get('reveal').querySelectorAll('.guess,.after,.fare-mark')) {
      item.textContent = '';
      delete item.dataset.correct;
    }
    for (const key of ['direction', 'meaning', 'sum', 'result', 'reverse'])
      get(key).textContent = '';
  }
  function reset(focus = true) {
    requester = 1;
    clearGuesses();
    get('options').replaceChildren();
    get('continue').onclick = null;
    show('welcome', focus);
  }
  function turn(index) {
    const rider = riders[index],
      other = riders[1 - index].name;
    $('turn-number').textContent = 'Player ' + (index + 1) + ' of 2 · ' + rider.name;
    $('rider-title').textContent = 'You’re ' + rider.name + '.';
    $('rider-goal').textContent =
      index === 0
        ? 'You paid the 18 JOD fare. Zaid owes you 9 JOD.'
        : 'Leen paid the 18 JOD fare. You owe her 9 JOD.';
    $('rider-art').setAttribute('href', '#' + rider.portrait);
    $('rider-name').textContent = rider.name;
    $('rider-balance').textContent = rider.balance;
    get('request').textContent =
      index === requester
        ? 'You sent ' + other + ' a request for ' + share + ' JOD. ' + other + ' accepted it.'
        : other + ' sent you a request for ' + share + ' JOD. You accepted it.';
    function guess(delta) {
      if (stage !== 'turn') return;
      guesses[index] = delta;
      get('options').replaceChildren();
      if (index === 0) handoff('pass', () => turn(1));
      else handoff('compare', reveal);
    }
    const options = fareOptions
      .filter((value) => value !== null)
      .map((value, i) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.option = i;
        const unit = document.createElement('small');
        unit.textContent = 'JOD';
        button.append(rider.balance + value + ' ', unit);
        button.onclick = () => guess(value);
        return button;
      });
    get('options').replaceChildren(...options);
    get('skip').onclick = () => guess(null);
    show('turn');
  }

  function handoff(kind, next) {
    const [first, last, explain, button] = {
      pass: [
        'Pass the phone',
        'to Zaid.',
        'Leen’s turn is over. Zaid, keep your answer to yourself until the reveal.',
        'I’m ready as Zaid',
      ],
      compare: [
        'Ready to',
        'compare?',
        'Both turns are finished. Look at the next screen together.',
        'Reveal both balances',
      ],
      reverse: [
        'Back to Leen.',
        'One change.',
        'The balances have reset. This time ' + riders[requester].name + ' sends the request.',
        'I’m ready as Leen',
      ],
    }[kind];
    $('face-leen').toggleAttribute('hidden', kind === 'pass');
    $('face-both').hidden = kind !== 'compare';
    $('face-zaid').toggleAttribute('hidden', kind === 'reverse');
    $('pass-line').textContent = first;
    $('pass-to').textContent = last;
    $('pass-message').textContent = explain;
    const proceed = get('continue');
    proceed.textContent = button;
    proceed.disabled = true;
    proceed.onclick = next;
    // Guard against double taps carrying across a turn on a shared phone.
    setTimeout(() => {
      if (proceed.onclick === next) proceed.disabled = false;
    }, 380);
    show('handoff');
  }

  function reveal() {
    const result = fareResult(guesses, requester);
    get('result').textContent = result.title;
    get('reveal')
      .querySelectorAll('.fare-person')
      .forEach((item, i) => {
        const guess = guesses[i] === null ? 'Unsure' : riders[i].balance + guesses[i] + ' JOD';
        item.querySelector('.guess').textContent = 'Guess · ' + guess;
        item.querySelector('.after').textContent = result.balances[i];
        const feedback = item.querySelector('.fare-mark');
        feedback.dataset.correct = result.matches[i];
        feedback.textContent = result.matches[i]
          ? 'Correct'
          : guesses[i] === null
            ? 'No guess'
            : 'Different result';
      });
    get('direction').textContent =
      riders[1 - requester].name + ' → ' + riders[requester].name + ' · ' + share + ' JOD';
    get('meaning').textContent =
      requester === 1
        ? 'Zaid sent the request. Leen accepted, so she paid Zaid 9 JOD. That’s the opposite of what they wanted.'
        : 'Leen sent the request. Zaid accepted, so he paid her the 9 JOD he owed. They split the fare evenly.';
    get('sum').textContent = result.math;
    get('reverse').textContent = 'What if ' + riders[1 - requester].name + ' asks instead?';
    show('reveal');
  }
  get('start').onclick = () => turn(0);
  get('reset').onclick = () => reset();
  get('reverse').onclick = () => {
    requester = 1 - requester;
    clearGuesses();
    handoff('reverse', () => turn(0));
  };
  reset(false);
  return () => reset(false);
}

export function setupStudy() {
  const study = createStudy();
  const get = (name) => $('study-' + name);
  function show(screen, focus = true) {
    if (screen !== 'task') {
      study.leave();
      for (const field of ['role', 'intent', 'accept']) get(field).textContent = '';
    }
    if (screen !== 'debrief')
      for (const field of ['outcome', 'change', 'detail']) get(field).textContent = '';
    if (screen !== 'results') {
      get('tables').replaceChildren();
      get('summary').textContent = '';
      get('method').open = false;
    }
    get('message').textContent = '';
    get('confirm').hidden = true;
    document.body.classList.toggle('choosing', screen === 'task');
    document.querySelector('.study-session').hidden = screen !== 'task';
    showPanel('study', screen, focus);
  }
  function begin() {
    const assigned = study.begin();
    if (!assigned) return;
    get('role').textContent = assigned.seller
      ? 'You’re selling a camera.'
      : 'You’re buying a camera.';
    get('intent').textContent = assigned.seller
      ? 'You’ve agreed to sell your camera to Rana for 85 JOD. You want to collect the full price. This appears in your banking app.'
      : 'You’ve agreed to buy Rana’s camera for 85 JOD. You’ve checked the camera, the person and the price. You want to pay her now. This appears in your banking app.';
    get('accept').textContent = assigned.label;
    show('task');
  }
  function record(choice) {
    const result = study.record(choice);
    if (!result) return;
    get('outcome').textContent = result.title;
    get('change').textContent = result.opening + ' → ' + result.closing;
    get('detail').textContent = result.detail;
    show('debrief');
  }
  function summary() {
    get('tables').replaceChildren();
    const rows = study.rows();
    const n = rows.reduce((sum, r) => sum + r.total, 0);
    get('summary').textContent = n
      ? n + ' recorded ' + (n === 1 ? 'choice' : 'choices') + ' in this tab.'
      : 'No choices recorded. Results start empty.';
    get('export').disabled = get('clear').disabled = !n;
    for (const role of ['Seller', 'Buyer']) {
      const table = document.createElement('table');
      table.createCaption().textContent =
        role === 'Seller' ? 'Sellers who paid by mistake' : 'Buyers who paid as intended';
      const header = table.createTHead().insertRow();
      for (const text of ['Button', 'Paid', 'Declined', 'Unsure', 'Paid %']) {
        const th = document.createElement('th');
        th.scope = 'col';
        th.textContent = text;
        header.append(th);
      }
      const body = table.createTBody();
      for (const item of rows.filter((r) => r.role === role)) {
        const row = body.insertRow(),
          key = document.createElement('th');
        key.scope = 'row';
        key.textContent = item.label;
        row.append(key);
        for (const value of [item.pay, item.decline, item.unsure, item.percent])
          row.insertCell().textContent = value;
      }
      get('tables').append(table);
    }
    show('results');
  }
  function download() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([study.csv()], { type: 'text/csv;charset=utf-8' }));
    link.download = 'Jordan-Pay-Guide-Study.csv';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 2500);
  }
  get('begin').onclick = begin;
  get('accept').onclick = () => record('pay');
  get('decline').onclick = () => record('decline');
  get('skip').onclick = () => record('unsure');
  for (const key of ['leave', 'finish', 'resume']) get(key).onclick = () => show('welcome');
  get('inspect').onclick = get('view-counts').onclick = summary;
  get('clear').onclick = () => {
    get('confirm').hidden = false;
    get('keep').focus();
  };
  get('keep').onclick = () => {
    get('confirm').hidden = true;
    get('clear').focus();
  };
  get('erase').onclick = () => {
    study.reset();
    summary();
    get('message').textContent = 'Counts cleared.';
  };
  get('export').onclick = download;
  return () => show('welcome', false);
}
