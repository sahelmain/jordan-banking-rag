import {
  batch,
  explain,
  scenario,
  parcels,
  money,
  num,
  readDoc,
  sampleDoc,
  loadCase,
  saveCase,
  total,
  jd,
} from './walkthrough.mjs';
// Only trusted template strings, sample constants, validated numbers and IDs enter this view.
export function mountTour(root) {
  const $ = (id) => root.getElementById(id);
  const icon = (id, cls = 'ico') =>
    `<svg class="${cls}" aria-hidden="true" viewBox="${id === 'box' ? '0 0 58 54' : '0 0 24 24'}"><use href="#i-${id}"/></svg>`;
  let state = scenario(0),
    timer;
  const action = (id, label, cls = 'primary', sym = 'next') =>
    `<button type="button" id="${id}" class="${cls}">${sym && sym !== 'next' ? icon(sym) : ''}${label}${sym === 'next' ? icon('next') : ''}</button>`;
  const row = (title, value, cls = '') =>
    `<div class="line ${cls}"><span>${title}</span><strong>${value}</strong></div>`;
  const announce = (text) => {
    clearTimeout(timer);
    $('notice').textContent = text;
    const notice = $('notice');
    timer = setTimeout(() => (notice.textContent = ''), 3200);
  };
  function show(title, markup) {
    $('dialogTitle').textContent = title;
    $('body').innerHTML = markup;
    if (!$('modal').open) $('modal').showModal();
    $('modal').scrollTop = 0;
    $('dialogTitle').focus({ preventScroll: true });
  }
  function hide() {
    $('modal').close();
  }
  function change(s, msg) {
    if ($('modal').open) hide();
    state = s;
    render();
    $('title').focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
    if (msg) announce(msg);
  }
  function runButton(id, fn) {
    if ($(id)) $(id).onclick = fn;
  }
  function receipt(s) {
    const {
      stage,
      gross,
      fees,
      laterTotal,
      dueTotal,
      delta,
      posted,
      pending,
      carry,
      carried,
      complete,
    } = s;
    const first = stage < 2;
    const bars = first ? [posted, fees, laterTotal, delta] : [posted, 0, 0, delta];
    const entries = first
      ? row('Delivery fees <small>6 × 1.50</small>', num(-fees)) +
        row('Due tomorrow <small>AM-106</small>', num(-laterTotal))
      : row('Scheduled today <small>AM-106</small>', num(laterTotal)) +
        row('From yesterday <small>' + carry + '</small>', num(carried.net));
    const payments = s.credits
      .map((c) =>
        row(
          'CliQ ' + (c.posted ? 'credit' : 'pending') + ' <small>' + c.ref + '</small>',
          c.posted ? num(-c.amount) : '0',
          'credit',
        ),
      )
      .join('');
    const label = complete
      ? 'Still open'
      : stage === 0
        ? 'To explain'
        : stage === 1
          ? 'Carried forward'
          : pending
            ? 'Waiting to post'
            : 'To follow up';
    return `<section class="ticket" aria-labelledby="ledger">
  <div class="ticketTop"><h2 id="ledger">${first ? 'Cash collected' : 'Day 2 payout'}</h2>${action('records', first ? '6 parcels' : '2 parcels', 'soft', 'file')}</div>
  <div class="large">${num(first ? gross : dueTotal)} <span>JD</span></div>
  <div class="bands" aria-hidden="true">${bars.map((n, i) => (n ? `<i class="color${i}" style="flex:${n}"></i>` : '')).join('')}</div>
  <div class="lines ${first ? 'dayone' : 'daytwo'}">${entries}${row('Expected today', num(dueTotal), 'sum')}${payments}</div>
  <div class="cut"><div></div></div>
  <div class="result ${complete ? 'balanced' : ''}"><span>${label}</span><strong>${jd(delta)}</strong></div>
 </section>`;
  }
  function parcelsPreview(s) {
    let ids = s.stage === 0 ? s.solutions.maybe : [s.carried.code, 'AM-106'];
    return `<div class="parcelList">${ids
      .map((code) => {
        const amount = parcels.find((p) => p.code === code).net;
        const status =
          s.stage === 0
            ? jd(amount)
            : s.stage === 1
              ? jd(amount) + ' · Tomorrow'
              : s.pending
                ? jd(amount) + ' · Pending'
                : s.complete || code === 'AM-106'
                  ? jd(amount) + ' · Listed'
                  : jd(amount) + ' · Open';
        const mark =
          s.stage === 0
            ? '?'
            : s.stage === 1 || s.pending
              ? ''
              : s.complete || code === 'AM-106'
                ? icon('check')
                : '!';
        return `<div class="parcel"><div class="art">${icon('box', 'box')}${mark ? `<span>${mark}</span>` : ''}</div><div><b>${code}</b><span>${status}</span></div></div>`;
      })
      .join('')}</div>`;
  }
  function render() {
    const s = state,
      { stage, complete, pending, carry } = s;
    let title,
      sub,
      headline,
      explain,
      primary,
      secondary,
      band,
      extra = '';
    if (stage === 0) {
      title = `Where’s the other <em>${jd(s.gross - s.posted)}?</em>`;
      sub = `Your courier collected ${jd(s.gross)} on six deliveries. You received ${jd(s.posted)} by CliQ.`;
      band = 'Check the difference';
      headline = `Only ${jd(s.delta)} needs explaining.`;
      explain =
        'Three parcels are worth 8 JD each after fees. Any two could be in the payment. Which ones did the courier include?';
      primary = action('reply', 'Open sample reply');
      secondary = action('message', 'Draft a question', 'ghost', 'message');
      extra = action(
        'possibilities',
        'See all ' + s.solutions.count + ' possibilities',
        'lightLink',
        'calc',
      );
    } else if (stage === 1) {
      title = `Tomorrow, look for <em>${jd(s.laterTotal + s.delta)}.</em>`;
      sub = `The courier moved ${carry} to tomorrow’s payout. Keep it open until the credit appears.`;
      band = 'Reply reviewed';
      headline = 'Two parcels to track.';
      explain = `Tomorrow’s ${jd(s.laterTotal)} was already scheduled. Add the ${jd(s.delta)} the courier carried forward from today.`;
      primary = action('tomorrow', 'Check tomorrow’s payout');
      secondary = action('save', 'Save case', 'ghost', 'save');
      extra = action('reply', 'Review the reply again', 'lightLink', 'file');
    } else if (complete) {
      title = `All <em>${jd(s.net)}</em> accounted for.`;
      sub = `The two days of recorded credits now match ${jd(s.gross)} collected less ${jd(s.fees)} in fees.`;
      band = 'Records agree';
      headline = 'Every parcel is listed.';
      explain = `The day 2 records now include ${carry} and AM-106. The seller still needs to confirm the credits in their own account.`;
      primary = action('audit', 'Review both days');
      secondary = action('again', 'Start over', 'ghost', 'reset');
      extra = action('other', 'Try a different payout', 'lightLink', 'calc');
    } else if (pending) {
      title = `<em>20 JD</em> is still pending.`;
      sub = 'The courier listed both parcels, but the sample credit hasn’t posted yet.';
      band = 'Waiting for a credit';
      headline = 'Keep both parcels open.';
      explain =
        'Only posted credits count toward today’s total. Check the same reference again when its status changes.';
      primary = action('finish', 'Simulate credit posting');
      secondary = action('save', 'Save case', 'ghost', 'save');
      extra = action('other', 'Try a different payout', 'lightLink', 'calc');
    } else {
      title = `12 JD arrived. <em>8 JD is still open.</em>`;
      sub = 'Today’s scheduled parcel matches exactly. Yesterday’s promise is easy to miss.';
      band = 'Follow up';
      headline = `Ask about ${carry}.`;
      explain = `The new payout lists AM-106 alone. The courier said ${carry} would be included today. You can follow up with just its code and the two payout references.`;
      primary = action('finish', 'Simulate the final 8 JD');
      secondary = action('message', 'Draft follow-up', 'ghost', 'message');
      extra = action('other', 'Try a different payout', 'lightLink', 'calc');
    }
    $('kicker').textContent = 'Day ' + (stage < 2 ? '1' : '2') + '  ·  Cash on delivery';
    $('title').innerHTML = title;
    $('subtitle').textContent = sub;
    $('panels').innerHTML =
      receipt(s) +
      `<section class="story ${complete ? 'done' : ''}" aria-labelledby="headline">
 <div class="eyebrow">${band}</div><h2 id="headline">${headline}</h2><p>${explain}</p>${parcelsPreview(s)}
 <div class="storyDetails">${extra}</div>
 <div class="buttons">${primary}${secondary}</div></section>`;
    $('trail').innerHTML = ['First payout', 'Courier reply', 'Next payout', 'Review']
      .map((txt, i) => {
        const at = complete ? 3 : stage;
        return `<span class="${at > i ? 'past' : at === i ? 'here' : ''}" ${at === i ? 'aria-current="step"' : ''}>${at > i ? icon('check') : '<i>' + (i + 1) + '</i>'}${txt}</span>`;
      })
      .join('');
    $('history').innerHTML = icon('file') + (stage ? 'Case history' : 'See the records');
    runButton('history', historyPanel);
    runButton('audit', historyPanel);
    runButton('records', recordsPanel);
    runButton('reply', () => replyPanel(false));
    runButton('possibilities', possibilitiesPanel);
    runButton('message', () => messagePanel(false));
    runButton('tomorrow', () => change(scenario(2, carry, 'short')));
    runButton('finish', () => change(scenario(3, carry, s.choice)));
    runButton('other', choicePanel);
    runButton('save', save);
    runButton('again', reset);
  }
  function recordsPanel() {
    const s = state,
      first = s.stage < 2;
    const list = first ? parcels : s.due;
    show(
      first ? 'Six delivered parcels' : 'Two parcels due',
      `<p class="introText">Fictional shop ledger. The agreed fee is 1.50 JD per delivery. All amounts are in JD.</p>
 <table><thead><tr><th>Parcel</th><th>Cash</th><th>Fee</th><th>Net</th><th>Due</th></tr></thead>
 <tbody>${list.map((p) => `<tr><th>${p.code}</th><td>${num(p.gross)}</td><td>${num(p.fee)}</td><td>${num(p.net)}</td><td>${!first && p.day === 1 ? 'Carried' : 'Day ' + p.day}</td></tr>`).join('')}</tbody>
 <tfoot><tr><th>Total</th><td>${num(total(list, 'gross'))}</td><td>${num(total(list, 'fee'))}</td><td>${num(total(list))}</td><td></td></tr></tfoot></table>
 <h3>Recorded credits</h3>${s.credits.map((c) => row(c.ref + ' · ' + (c.posted ? 'Posted' : 'Pending'), jd(c.amount))).join('')}
 <p class="fine">${first ? 'The net 12 JD for AM-106 is scheduled for day 2. Its fee is already included above.' : 'Only the net amount carries forward. The delivery fee is counted once.'}</p>
 ${action('toHistory', 'See case history', 'secondary', 'file')}`,
    );
    runButton('toHistory', historyPanel);
  }
  function possibilitiesPanel() {
    const s = state;
    show(
      'Which parcels could fit?',
      `<p class="introText">Suppose each parcel is paid in full, with no extra fees. The five due parcels could fit the credit in three different ways.</p>
 <div class="field"><label for="testValue">Try a different credit in JD</label>
 <div class="switches"><input id="testValue" inputmode="decimal" maxlength="10" value="91" aria-describedby="testHelp">${[83, 91, 99].map((n) => `<button class="chip" data-value="${n}">${n}</button>`).join('')}</div></div>
 <div id="answers" aria-live="polite"></div>
 <div id="testHelp" class="fine">This calculation tests possible combinations only. It cannot identify what the courier actually included. Exploring an amount leaves the demo unchanged.</div>
 <div class="actions">${action('reopen', 'Open sample reply')}${action('testBatch', 'Try a batch', 'secondary', 'calc')}</div>`,
    );
    function refresh() {
      let value;
      try {
        value = money($('testValue').value);
      } catch (e) {
        $('answers').textContent = e.message;
        return;
      }
      const sols = explain(s.due, value);
      const diff = s.dueTotal - value;
      $('answers').innerHTML =
        `<h3>${sols.count === 0 ? 'No whole-parcel match' : sols.count === 1 ? 'One possible set' : sols.count + ' possible sets'}</h3>
  <p>${diff < 0 ? jd(-diff) + ' more than expected.' : diff > 0 ? jd(diff) + ' less than expected.' : 'The amounts add up.'} ${!sols.count ? 'Check for an adjustment, a partial payment or a different batch.' : ''}</p>
  <div class="solutions">${sols.examples.map((ids, i) => `<div><b>${String.fromCharCode(65 + i)}</b><span>${ids.map((id) => `<span>${id}</span>`).join(' · ')}</span><strong>${jd(value)}</strong></div>`).join('')}</div>
  ${sols.maybe.length ? `<p class="fine">Ask about ${sols.maybe.join(', ')}. Those are the only IDs that change between sets.</p>` : ''}`;
    }
    $('testValue').oninput = refresh;
    root.querySelectorAll('[data-value]').forEach(
      (b) =>
        (b.onclick = () => {
          $('testValue').value = b.dataset.value;
          refresh();
        }),
    );
    refresh();
    runButton('reopen', () => replyPanel(false));
    runButton('testBatch', batchPanel);
    runButton('dismiss', hide);
  }
  function replyPanel(ar) {
    const carry = state.carry;
    show(
      'Check the courier’s reply',
      `<p class="introText">Try a fictional statement in either language. Edit a line to see when the numbers stop matching.</p>
 <div class="switches options"><button class="chip" id="english" aria-pressed="${!ar}">English</button><button class="chip" id="arabic" lang="ar" aria-pressed="${ar}">العربية</button><button class="textButton" id="restore">Restore sample</button></div>
 <label for="note">Sample courier statement</label><textarea rows="5" id="note" autocomplete="off" spellcheck="false" dir="${ar ? 'rtl' : 'ltr'}" lang="${ar ? 'ar' : 'en'}" maxlength="480" aria-describedby="validation"></textarea>
 <div class="exampleOptions">Try an error ${action('dup', 'Repeat a parcel', 'chip', '')}${action('mistotal', 'Change the total', 'chip', '')}</div>
 <div id="validation" class="banner" aria-live="polite"></div>
 <p class="fine">This demo accepts the four headings shown here. It checks the sample against the recorded credit. It cannot authenticate the sender.</p>
 <div class="actions">${action('apply', 'Track this parcel')}${action('dismiss', 'Back', 'secondary', '')}</div>`,
    );
    const note = $('note'),
      banner = $('validation');
    function validate() {
      try {
        const doc = readDoc(note.value);
        banner.className = 'banner';
        banner.innerHTML = `<b>${doc.ref} · ${jd(doc.value)} matches the four listed parcels.</b><br>The courier says ${doc.carry} moves to day 2. Keep its 8 JD open.`;
        $('apply').disabled = false;
        return doc;
      } catch (e) {
        banner.className = 'banner warning';
        banner.textContent = e.message;
        $('apply').disabled = true;
      }
    }
    function loadSample(s = sampleDoc(carry, ar)) {
      note.value = s;
      validate();
    }
    note.oninput = validate;
    runButton('english', () => replyPanel(false));
    runButton('arabic', () => replyPanel(true));
    runButton('restore', () => loadSample());
    runButton('dup', () => loadSample(sampleDoc(carry, ar).replace('AM-102', 'AM-101')));
    runButton('mistotal', () =>
      loadSample(sampleDoc(carry, ar).replace(ar ? '٩١' : '91', ar ? '٩٢' : '92')),
    );
    runButton('apply', () => {
      const doc = validate();
      if (doc) change(scenario(1, doc.carry));
    });
    runButton('dismiss', hide);
    loadSample();
  }
  function messagePanel(ar) {
    const { stage, carry } = state;
    const en =
      stage === 0
        ? 'Hi, could you share the parcel breakdown for payout P-081? I’m checking which of AM-103, AM-104 and AM-105 were included. Thanks!'
        : `Hi, we agreed to carry ${carry} over from P-081, but P-082 only lists AM-106. Could you confirm when the 8 JD for ${carry} will be included? Thanks!`;
    const arabic =
      stage === 0
        ? 'مرحبا، ممكن تبعتولي تفاصيل الدفعة P-081؟ حاب أتأكد أي طلبات من AM-103 وAM-104 وAM-105 كانت مشمولة فيها. يعطيكم العافية.'
        : `مرحبا، حسب الكشف تم ترحيل الطلب ${carry} من الدفعة P-081، بس الدفعة P-082 شملت AM-106 فقط. ممكن تأكدولي متى بتنزل الـ ٨ دنانير الخاصة بالطلب ${carry}؟ يعطيكم العافية.`;
    const body = ar ? arabic : en;
    show(
      stage ? 'Follow up on one parcel' : 'Ask for the breakdown',
      `<p class="introText">The draft leaves out customer details and bank information. You decide whether to share it.</p>
 <div class="switches options"><button class="chip" id="en" aria-pressed="${!ar}">English</button><button class="chip" id="ar" lang="ar" aria-pressed="${ar}">العربية</button></div>
 <textarea readonly id="draft" aria-label="Sample message" dir="${ar ? 'rtl' : 'ltr'}" lang="${ar ? 'ar' : 'en'}" rows="5"></textarea>
 <p class="fine" role="status" id="copied">Nothing has been sent.</p>
 <div class="actions">${action('copy', 'Copy draft', 'primary', 'copy')}${action('dismiss', 'Back', 'secondary', '')}</div>`,
    );
    $('draft').value = body;
    runButton('ar', () => messagePanel(true));
    runButton('en', () => messagePanel(false));
    runButton('copy', async () => {
      const el = $('copied');
      try {
        await navigator.clipboard.writeText(body);
        el.textContent = 'Copied to your clipboard. Nothing was sent.';
      } catch {
        $('draft')?.select();
        el.textContent = 'Select Copy on your device to copy the draft.';
      }
    });
    runButton('dismiss', hide);
  }
  function choicePanel() {
    show(
      'What arrived on day 2?',
      `<p class="introText">The courier promised ${state.carry} and AM-106. Try another outcome to see how the same two parcels are handled.</p><div class="choices">${[
        ['short', '12 JD posted', 'P-082 lists AM-106 alone.'],
        ['all', '20 JD posted', 'P-082 lists both parcels.'],
        ['pending', '20 JD pending', 'P-082 lists both, but the credit is pending.'],
      ]
        .map(
          ([id, label, sub]) =>
            `<button id="choice-${id}"><span><b>${label}</b><span>${sub}</span></span>${icon('next')}</button>`,
        )
        .join('')}</div>`,
    );
    for (const c of ['short', 'all', 'pending'])
      runButton('choice-' + c, () => change(scenario(2, state.carry, c)));
  }
  function historyPanel() {
    const { stage, carry, net, complete, choice, transfers, toDate, first } = state;
    const line = (title, body) => `<li><h3>${title}</h3><p>${body}</p></li>`;
    const list = first
      .filter((p) => p.code !== carry)
      .map((p) => p.code)
      .join(', ');
    show(
      'Case history',
      `<p class="introText">Sample parcel register and bank entries. All dates, fees and courier replies are fictional.</p>
 <ol class="log">${line('Day 1 · Six deliveries', '120 JD collected less 9 JD in agreed fees. Of the 111 JD net, AM-106 is scheduled for day 2 at 12 JD.')}
 ${line('Day 1 · P-081 · 91 JD posted', stage ? `Statement includes ${list}. The courier says ${carry} moves to day 2.` : 'The amount fits three combinations. The statement is still needed.')}
 ${stage >= 2 ? line(`Day 2 · P-082 · ${jd(transfers[1].amount)} ${transfers[1].posted ? 'posted' : 'pending'}`, choice === 'short' ? `The statement lists only AM-106. ${carry} was expected in this payout.` : `The statement lists ${carry} and AM-106.`) : ''}
 ${transfers.length === 3 ? line('Day 2 · P-083 · 8 JD posted', `The additional sample credit and statement list ${carry}.`) : ''}</ol>
 ${row('Net for both days', jd(net))}${row('Recorded as posted', jd(toDate))}${row('Remaining across both days', jd(net - toDate), 'sum')}
 <p class="fine">${complete ? 'Check the entries independently before relying on them.' : 'This remaining amount includes any future and pending payments.'} A saved demo file stores only the scenario and parcel choice. It can be edited and has no value as proof of payment.</p>
 <div class="actions">${stage ? action('save2', 'Save case', 'primary', 'save') : action('reopen', 'Open sample reply')}${action('ledgerOpen', 'View parcels', 'secondary', 'file')}</div>`,
    );
    runButton('save2', save);
    runButton('ledgerOpen', recordsPanel);
    runButton('reopen', () => replyPanel(false));
  }
  function save() {
    const blob = new Blob([saveCase(state)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Payout-Check-sample.json';
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    if ($('modal').open) hide();
    announce('Sample file prepared. Use Open case to resume.');
  }
  function resume() {
    show(
      'Open a saved sample',
      `<p class="introText">Pick the small JSON file you saved from this demo. Opening it replaces the current example. Please leave out real bank or courier files.</p><label for="json">Sample case file</label><input id="json" type="file" accept="application/json,.json"><p id="fileStatus" role="status" class="fine">The file stays on this device.</p><div class="actions">${action('resumeFile', 'Open case')}${action('dismiss', 'Cancel', 'secondary', '')}</div>`,
    );
    const input = $('json'),
      hint = $('fileStatus');
    runButton('resumeFile', async () => {
      const f = input.files[0];
      if (!f || f.size > 300 || !/\.json$/i.test(f.name)) {
        hint.textContent = 'Choose a small .json file created by this demo.';
        return;
      }
      try {
        const sample = loadCase(await f.text());
        if ($('modal')?.open && $('json') === input && input.files[0] === f)
          change(sample, 'Sample case reopened. Figures recalculated.');
      } catch {
        hint.textContent =
          'The file did not pass the sample checks. Your current case is unchanged.';
      }
    });
    runButton('dismiss', hide);
  }
  function reset() {
    change(scenario(0), 'Demo reset to day 1.');
  }
  runButton('close', hide);
  runButton('reset', reset);
  runButton('resume', resume);
  $('modal').onclick = (e) => {
    if (e.target === $('modal')) hide();
  };
  $('modal').onclose = () => {
    if (!$('modal')?.open) $('body')?.replaceChildren();
  };
  render();
  function batchPanel() {
    show(
      'Try another batch',
      `<p class="introText">Enter the amounts due from one courier in a single payout. Use fictional amounts only, with fees already deducted. Leave out names and bank details.</p>
 <label for="nets">Net amounts in JD, separated by spaces or new lines</label>
 <textarea id="nets" rows="2" maxlength="240" spellcheck="false" autocomplete="off" aria-describedby="limits">40 35 8 8 8</textarea>
 <p class="fine" id="limits">Up to 18 parcels. Use a decimal point for fils, such as 8.250.</p>
 <label for="paid">Posted payout in JD</label><input id="paid" value="91" autocomplete="off" inputmode="decimal" maxlength="10">
 <div class="actions">${action('calculate', 'Compare amounts', 'primary', 'calc')}${action('swap', 'Try another example', 'secondary', '')}</div>
 <div id="batchResult" aria-live="polite"></div><p class="fine">Each parcel is treated as all or nothing. If there were split payments, returns or extra deductions, ask for the actual statement. Closing this window clears these numbers.</p>`,
    );
    const field = $('nets'),
      paid = $('paid'),
      out = $('batchResult');
    const showIds = (ids) => ids.map((id) => '#' + Number(id.slice(-3))).join(', ');
    const clear = () => (out.textContent = 'Press Compare amounts to recalculate.');
    field.oninput = paid.oninput = clear;
    const compare = () => {
      try {
        const rows = batch(field.value),
          amount = money(paid.value),
          options = explain(rows, amount);
        const gap = total(rows) - amount;
        const group = (name, ids) => (ids.length ? `<p><b>${name}</b> ${showIds(ids)}</p>` : '');
        out.innerHTML = `<div class="banner ${options.count ? '' : 'warning'}"><b>${jd(total(rows))} due · ${gap < 0 ? jd(-gap) + ' over' : gap > 0 ? jd(gap) + ' short' : 'Totals agree'}</b><br>${options.count ? (options.count === 1 ? 'One possible set of whole parcels.' : options.count + ' possible sets of whole parcels.') : 'No combination fits. Check the fees, batch and credit.'}</div>
     <div class="nettags" aria-label="Numbered parcels">${rows.map((r, i) => `<span>#${i + 1} · ${jd(r.net)}</span>`).join('')}</div>
     <div class="groups">${group('In every set', options.always)}${group('In some sets', options.maybe)}${group('In no set', options.absent)}</div>
     ${options.count ? `<p class="fine">${options.maybe.length ? 'Ask for the parcel list. The credit alone cannot tell you which of ' + showIds(options.maybe) + ' it covers.' : 'Compare with the parcel IDs on the courier statement before drawing a conclusion.'}</p>` : ''}`;
      } catch (e) {
        out.textContent = e.message;
      }
    };
    runButton('calculate', compare);
    runButton('swap', () => {
      const start = field.value === '40 35 8 8 8';
      field.value = start ? '6.250 9.750 16 50 100' : '40 35 8 8 8';
      paid.value = start ? '66' : '91';
      compare();
    });
    compare();
  }
  runButton('custom', batchPanel);

  return {
    open: show,
    close: hide,
    announce,
    get state() {
      return state;
    },
    destroy() {
      clearTimeout(timer);
    },
  };
}
