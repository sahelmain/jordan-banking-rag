import {
  stories,
  byStory,
  startScene,
  replay,
  describeEnding,
  atPace,
  report,
  sourceDate,
} from './replay.mjs';

// Only public example IDs can enter the URL. No story choices or amounts
// are persisted. The contact and account labels are entirely fictional.
export const storyLinks = new Map(stories.map((s) => ['#practice-' + s.id, s.id]));
const seller = {
  source: 'ANZ · General safety tips for online sellers',
  url: 'https://www.anz.com.au/security/types-of-scams/online-sales-scams/',
};
const notice = {
  source: 'Roya News · CBJ circular, 10 Dec 2026',
  url: 'https://en.royanews.com/The-Central-Bank-of-Jordan-issues-a-circular-to-banks-regarding/',
};
const guideNotes = {
  sale: ['cliq-request', 'cliq-confirmation'],
  return: ['cliq-return', 'cliq-wrong-recipient'],
  travel: ['travel-access', 'cliq-currency'],
};
const noteLabel = {
  sale: 'How requests work',
  return: 'How returns work',
  travel: 'Banking abroad',
};
const $ = (id) => document.getElementById(id);
function set(id, value) {
  $(id).textContent = String(value);
}
function control(label, run, cls) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  if (cls) button.className = cls;
  button.onclick = run;
  return button;
}
function paragraph(value) {
  const p = document.createElement('p');
  p.textContent = value;
  return p;
}

export function setupPractice({ notes, sourceLink, appendSources, askNote, changeScene }) {
  const indexed = new Map(notes.map((n) => [n.id, n]));
  const citations = $('story-notes');
  const reportLink = () => sourceLink({ source: report.title, url: report.url });
  $('practice-citations').append(sourceLink(seller), sourceLink(notice), reportLink());
  $('scale-method').append(reportLink());
  let state, story, animation;
  const tabs = stories.map((item, i) => {
    const tab = control(item.short, () => changeScene(item.id));
    const num = document.createElement('span');
    num.textContent = '0' + (i + 1);
    tab.prepend(num);
    tab.dataset.scene = item.id;
    return tab;
  });
  $('stories').append(...tabs);
  const time = [0, 1, 2, 3].map((i) =>
    control('', () => {
      if (state.step === i || time[i].hidden || (i === 2 && !state.action)) return;
      state.step = i;
      draw(true);
    }),
  );
  $('time-controls').append(...time);

  function cite() {
    $('story-sources').open = false;
    citations.replaceChildren();
    for (const id of guideNotes[state.id]) {
      const note = indexed.get(id);
      citations.append(paragraph(note.text));
      appendSources(citations, note);
    }
    if (state.id === 'sale') {
      citations.append(
        paragraph(
          'For an online sale, verify the credit in your own account before handing over goods. A screenshot alone is not proof.',
        ),
        sourceLink(seller),
      );
    }
    if (state.id === 'return') {
      citations.append(
        paragraph(
          'The Central Bank asked institutions to handle mistaken transfers promptly and make returns traceable. A sender cannot simply undo a completed payment.',
        ),
        sourceLink(notice),
      );
    }
    citations.append(
      paragraph(
        'Reviewed ' +
          sourceDate +
          '. These are fictional examples. Check current conditions with your bank.',
      ),
    );
    $('related-note').querySelector('span').textContent = noteLabel[state.id];
    $('related-note').onclick = () => askNote(indexed.get(story.note).queries[0]);
  }

  function choose(action) {
    state.action = action;
    state.step = 2;
    draw(true);
    seeDecision('verdict');
  }

  function seeDecision(id) {
    // A tall phone layout should not leave the result below the fold.
    const anchor = $(id);
    anchor.focus({ preventScroll: true });
    const area = $(state.step >= 2 ? 'conclusion' : 'decision').getBoundingClientRect();
    const stage = $('stage').getBoundingClientRect();
    if (area.bottom > innerHeight - 12 || area.top < 12 || stage.bottom < 0) {
      const top = Math.min(stage.top, area.top);
      const target = Math.max(top, area.bottom - innerHeight + 34);
      window.scrollBy(0, target - 16);
    }
  }

  function back() {
    state.step = 1;
    draw(true);
    const first = state.id === 'travel' ? $('trip-date') : $('try-actions').firstElementChild;
    seeDecision(first.id);
  }
  $('again').onclick = back;

  function compare() {
    const { trip, entries, change } = replay(state);
    const diff = (value) => (value > 0 ? '+' : value < 0 ? '−' : '') + Math.abs(value) + ' JOD';
    const rows =
      state.id === 'sale'
        ? [
            ['Your goal', diff(state.buying ? -state.amount : state.amount)],
            ['Your actual change', diff(change[0])],
          ]
        : state.id === 'return'
          ? [
              ['01 · Deposit', diff(entries[0].amount)],
              [
                entries[1].reference === 1 ? '02 · Return of 01' : '02 · Separate',
                diff(-entries[1].amount),
              ],
            ]
          : [
              [
                'App access',
                { matches: 'Fits rule', restricted: 'Restricted', confirm: 'Check first' }[
                  trip.access
                ],
              ],
              ['CliQ route', trip.local ? 'Domestic' : 'Unsupported'],
            ];
    $('comparison').replaceChildren(
      ...rows.map(([key, value]) => {
        const col = document.createElement('div');
        for (const [tag, label] of [
          ['dt', key],
          ['dd', value],
        ]) {
          const el = document.createElement(tag);
          el.textContent = label;
          col.append(el);
        }
        return col;
      }),
    );
  }
  function renderEnd() {
    compare();
    const result = describeEnding(state);
    set('verdict', result.title);
    set('meaning', result.text);
    set('lesson', result.second);
    const alternate = story.actions.find(([value]) => value !== state.action);
    const swaps = {
      accept: 'Try accepting',
      decline: 'Try declining',
      return: 'Try a return',
      new: 'Try a new transfer',
    };
    if (state.id === 'sale' && state.action === 'decline' && !state.buying && state.step === 2) {
      set('other-choice', 'See Rana pay');
      $('other-choice').onclick = () => {
        state.step = 3;
        draw(true);
        seeDecision('verdict');
      };
    } else if (alternate) {
      set('other-choice', swaps[alternate[0]]);
      $('other-choice').onclick = () => choose(alternate[0]);
    } else {
      set(
        'other-choice',
        state.bank !== 'jordan'
          ? 'Try Jordan'
          : state.network === 'wifi'
            ? 'Try roaming'
            : 'Try Wi-Fi',
      );
      $('other-choice').onclick = () => {
        if (state.bank !== 'jordan') state.bank = 'jordan';
        else state.network = state.network === 'wifi' ? 'roaming' : 'wifi';
        choose('check');
      };
    }
  }
  function renderDecisions() {
    const start = state.step === 0,
      travel = state.id === 'travel';
    $('decision').hidden = state.step >= 2;
    $('conclusion').hidden = state.step < 2;
    if (state.step >= 2) return renderEnd();
    $('example').hidden = travel && !start;
    $('amount-set').hidden = travel || start;
    $('travel-options').hidden = !travel || start;
    $('camera').toggleAttribute('hidden', state.id !== 'sale');
    $('letter-icon').toggleAttribute('hidden', state.id === 'sale');
    $('scene-amount').value = String(state.amount);
    $('scene-amount').setAttribute('aria-valuetext', state.amount + ' JOD');
    set('requested', state.amount);
    $('trip-date').value = String(state.day);
    $('trip-network').value = state.network;
    $('trip-bank').value = state.bank;
    const sale = state.id === 'sale';
    set(
      'example-name',
      start
        ? [
            state.buying ? 'Buying a camera' : 'Camera for sale',
            'Before the deposit',
            'Planned payment',
          ][stories.indexOf(story)]
        : sale
          ? 'Request to pay'
          : 'Payment received',
    );
    set(
      'example-detail',
      start ? 'No activity yet' : sale ? 'From Rana · CliQ' : 'From Omar · CliQ',
    );
    const buttons = start
      ? [control('Show ' + story.stages[1].toLowerCase(), back, 'ink-button')]
      : story.actions.map(([id, label], i) =>
          control(label, () => choose(id), i ? 'line-button' : 'ink-button'),
        );
    buttons[0].id = 'first-decision';
    $('try-actions').replaceChildren(...buttons);
  }

  function draw(play = false) {
    const { step, id, amount, action } = state;
    const { balances, change, current, trip } = replay(state);
    $('practice').classList.toggle('has-ending', step >= 2);
    renderDecisions();
    set('mine', balances[0]);
    set('theirs', balances[1]);
    set(
      'your-role',
      id === 'sale'
        ? state.buying
          ? 'Buyer'
          : 'Seller'
        : id === 'travel'
          ? 'Jordan account'
          : 'Recipient',
    );
    set(
      'partner-role',
      trip
        ? state.bank === 'jordan'
          ? 'Jordan account'
          : 'UAE account'
        : state.buying
          ? 'Seller'
          : story.role,
    );
    for (const [i, name] of ['mine-change', 'their-change'].entries()) {
      const diff = change[i];
      set(name, diff ? (diff < 0 ? '−' : '+') + amount + ' JOD' : 'Unchanged');
      $(name).dataset.change = diff ? (diff > 0 ? 'gain' : 'loss') : 'none';
    }
    const request = id === 'sale' && step === 1;
    const packet = current ? 'money' : request ? 'request' : 'idle';
    const stage = $('stage');
    const right = current?.from === 0;
    stage.dataset.kind = packet;
    stage.dataset.step = String(step);
    set(
      'stage-caption',
      [
        'Starting balances',
        id === 'return' ? 'After the deposit' : 'Before you decide',
        'Practice result',
        'Separate payment',
      ][step],
    );
    set(
      'via',
      current
        ? amount + ' JOD'
        : request
          ? 'Request'
          : trip && step > 0
            ? amount + ' JOD'
            : 'No transfer',
    );
    set('flow-tag', current || request ? (right ? '→' : '←') : '');
    time.forEach((b, i) => {
      b.hidden = i === 3 && !(id === 'sale' && !state.buying && action === 'decline');
      b.textContent = i === 3 ? 'Payment' : story.stages[i];
      b.disabled = i === 2 && !action;
      b.setAttribute('aria-pressed', String(step === i));
    });
    let title = 'Starting balances',
      caption = 'These accounts and amounts are fictional.';
    if (step === 1) {
      if (request) {
        title = 'A request arrived. No money moved.';
        caption = 'Rana sent you a request for ' + amount + ' JOD.';
      } else if (trip) {
        title =
          state.day +
          ' Jan 2027 · ' +
          (state.network === 'wifi' ? 'Hotel Wi-Fi' : 'Jordanian line on roaming');
        caption =
          'Planned payment of ' +
          amount +
          ' JOD to Lina’s ' +
          (trip.local ? 'Jordanian' : 'UAE') +
          ' account.';
      } else {
        title = 'Omar → You · ' + amount + ' JOD';
        caption = 'Entry 01 · The original deposit.';
      }
    }
    if (step === 3) {
      title = 'Rana → You · ' + amount + ' JOD';
      caption = 'The buyer sent you a separate payment.';
    }
    if (step === 2) {
      if (trip) {
        title = trip.canIllustrate
          ? 'Example if the bank allows it'
          : 'No transfer in this example';
        caption =
          state.day +
          ' Jan · ' +
          (state.network === 'wifi' ? 'Hotel Wi-Fi' : 'Data roaming') +
          ' · Account in ' +
          (trip.local ? 'Jordan' : 'the UAE');
      } else if (id === 'return') {
        title = 'You → Omar · ' + amount + ' JOD';
        caption =
          action === 'return'
            ? 'Entry 02 · Return linked to entry 01.'
            : 'Entry 02 · New transfer, separate from entry 01.';
      } else {
        title = current ? 'You → Rana · ' + amount + ' JOD' : 'Request declined';
        caption = current
          ? 'Your account paid the person who asked.'
          : 'No debit. No credit. The camera is still unpaid.';
      }
    }
    const heading = document.createElement('strong');
    heading.textContent = title;
    const accessibility = document.createElement('span');
    accessibility.className = 'sr';
    accessibility.textContent =
      'Your balance is ' + balances[0] + ' JOD. ' + story.person + ' has ' + balances[1] + ' JOD.';
    $('snapshot').replaceChildren(heading, paragraph(caption), accessibility);
    animation?.cancel();
    const parcel = stage.querySelector('.parcel');
    if (
      play &&
      packet !== 'idle' &&
      parcel.animate &&
      !matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      const far = (right ? 1 : -1) * Math.min(stage.clientWidth * 0.22, 145);
      animation = parcel.animate(
        [
          { transform: 'translate(' + -far + 'px, 24px) scale(.65)', opacity: 0 },
          { transform: 'translate(0, -2px) scale(1.13)', opacity: 1, offset: 0.34 },
          { transform: 'translate(' + far + 'px, 24px) scale(.65)', opacity: 0, offset: 0.76 },
          { transform: 'translate(0,0) scale(.92)', opacity: 0, offset: 0.8 },
          { transform: 'translate(0,0)', opacity: 1 },
        ],
        { duration: 1050, easing: 'ease-in-out' },
      );
    }
  }

  $('scene-amount').oninput = () => {
    state.amount = Number($('scene-amount').value);
    state.action = null;
    draw();
  };
  for (const [name, key] of [
    ['trip-date', 'day'],
    ['trip-network', 'network'],
    ['trip-bank', 'bank'],
  ])
    $(name).onchange = () => {
      state[key] = key === 'day' ? Number($(name).value) : $(name).value;
      state.action = null;
      draw();
    };

  // Repeat the identical request from a different commercial role. The
  // direction of the money stays fixed. The expected direction changes.
  function roleCopy() {
    const em = document.createElement('em');
    em.textContent = story.title[1];
    $('story-heading').replaceChildren(
      state.buying ? 'You want a camera.' : story.title[0],
      document.createTextNode(' '),
      em,
    );
    set(
      'story-intro',
      state.buying
        ? 'Now you’re the buyer. You checked the camera, Rana’s identity and the agreed price. She sends the same request.'
        : story.intro,
    );
    $('flip-role').querySelector('span').textContent = state.buying
      ? 'Try as seller'
      : 'Try as buyer';
  }
  $('flip-role').onclick = () => {
    state.buying = !state.buying;
    state.step = 1;
    state.action = null;
    roleCopy();
    draw(true);
    $('story-heading').focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };
  function load(id) {
    state = startScene(id);
    story = byStory.get(id);
    const i = stories.indexOf(story);
    for (const b of tabs) b.setAttribute('aria-pressed', String(b.dataset.scene === id));
    set('story-sequence', 'CliQ practice  /  0' + (i + 1) + ' of 03');
    $('flip-role').hidden = id !== 'sale';
    roleCopy();
    set('partner-name', story.person);

    $('partner').setAttribute('href', id === 'return' ? '#sender' : '#buyer');
    const next = stories[(i + 1) % stories.length];
    $('next-story').querySelector('span').textContent =
      i === 2 ? 'Back to the camera sale' : 'Next · ' + next.short;
    $('next-story').onclick = () => changeScene(next.id);
    cite();
    draw();
  }
  function scale() {
    const seconds = Number($('pace').value);
    const { across, within, total } = atPace(seconds);
    set('interval', seconds + (seconds === 1 ? ' second' : ' seconds'));
    $('pace').setAttribute(
      'aria-valuetext',
      $('interval').textContent + ', about ' + total + ' transfers',
    );
    set('transfer-count', total);
    set('count-across', across);
    set('count-within', within);
    // Each point denotes one transfer. Widen the lattice at longer durations.
    const columns = Math.max(8, Math.ceil(Math.sqrt(total * 4)));
    const pitch = 520 / columns;
    const rows = Math.ceil(total / columns);
    const pitchY = Math.min(pitch, 130 / rows);
    const radius = Math.floor(Math.min(pitch, pitchY) * 27) / 100;
    const paths = ['', ''];
    for (let i = 0; i < total; i++) {
      const x = (((i % columns) + 0.5) * pitch).toFixed(2);
      const y = (65 + (Math.floor(i / columns) - (rows - 1) / 2) * pitchY).toFixed(2);
      paths[i < across ? 0 : 1] += 'M' + x + ' ' + y + 'h.01';
    }
    ['across-marks', 'within-marks'].forEach((id, i) => {
      $(id).setAttribute('d', paths[i]);
      $(id).setAttribute('stroke-width', String(2 * radius));
    });
  }
  $('pace').oninput = scale;
  scale();
  load('sale');
  return {
    load,
    get id() {
      return state.id;
    },
  };
}
