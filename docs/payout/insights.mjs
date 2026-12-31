import { forecast, compareCouriers } from './ledger.mjs';
import { escape, bdi, price, when, icon, button, jump, choose, callout } from './ui.mjs';
import { fils, shift } from './records.mjs';
import { num } from './walkthrough.mjs';
import { detail } from './tracker.mjs';
function couriers(ctx) {
  const { screen, report: r, $ } = ctx;
  const zones = [
    ...new Map(r.rows.map((row) => [row.zone.toLowerCase(), row.zone])).values(),
  ].sort();
  if (!zones.length) {
    screen.innerHTML = callout(
      'No delivery history yet',
      'Include failed attempts as well as successful deliveries to compare couriers fairly.',
      jump('reader', 'Add delivery records'),
    );
    return;
  }
  screen.innerHTML = `<div class="filters compareFilters">${choose(
    'zone',
    'Delivery area',
    zones.map((z) => [z, z]),
    zones[0],
  )}
  <label class="control"><span>New parcel value · JD</span><input id="value" value="30" inputmode="decimal" autocomplete="off" maxlength="12"></label>
  ${choose(
    'window',
    'Time to receive cash',
    [
      ['1', 'Within 1 day'],
      ['3', 'Within 3 days'],
      ['7', 'Within 7 days'],
      ['14', 'Within 14 days'],
    ],
    '3',
  )}</div>
  <div id="comparison" aria-live="polite"></div>
  <details class="method"><summary>How is the comparison calculated?</summary>
  <p>We use attempts from the last 90 days in one area. Recent attempts are left out until the selected window has passed. For each matched delivery paid within the window we count your new parcel value less that delivery’s fee. We divide this total by all eligible attempts, including returns and failed deliveries.</p>
  <p>The result estimates cash received per attempt within that window. It assumes you recorded all attempts. Missing statements, return charges, distance and service differences can affect the comparison. Delivery rate uses delivered attempts. Typical payment time is the median calendar days between delivery and the posted credit.</p>
  <p>We need at least five attempts, three distinct matched payouts and no unresolved record conflicts for each of two couriers. An equal score gives no winner. Figures describe your records only.</p></details>`;
  function render() {
    const output = $('comparison');
    const zone = $('zone').value,
      horizon = Number($('window').value);
    let value;
    try {
      value = fils($('value').value);
    } catch (e) {
      output.innerHTML = `<div class="banner warning">${escape(e.message)}</div>`;
      return;
    }
    const { best, rows, tie } = compareCouriers(r, { zone, horizon, price: value });
    const unit = horizon === 1 ? '1 day' : horizon + ' days';
    const winning = best
      ? `<section class="featured"><div><span class="eyebrow">Based on your ${bdi(zone)} records</span><h2>${bdi(best.courier)} leads over ${unit}.</h2>
     <p>${best.within} of ${best.attempts} attempts paid within ${unit}. Average fee ${price(best.fee)} · ${best.refs} matched payouts.</p></div>
     <div><strong>${price(best.score)}</strong><small>Estimated cash per attempt</small></div></section>`
      : callout(
          tie ? 'Even result' : 'More history needed',
          tie
            ? 'The leading estimates are tied. Compare timing, fees and delivery rate below.'
            : 'Compare at least two couriers with enough completed history in the same area. Check the sample sizes below.',
          jump('reader', 'Add records'),
        );
    output.innerHTML =
      winning +
      `<h2 class="headingSmall">How they compare</h2><div class="rankings">${rows
        .map(
          (c) => `<article class="rank">
      <div class="rankTop"><strong>${bdi(c.courier)}</strong><span>${c.reason ? escape(c.reason) : price(c.score) + ' per attempt'}</span></div>
      ${c.reason ? '' : `<div class="scoreline" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, (c.score / value) * 100))}%"></i></div>`}
      <div class="breakdown"><span>Delivery rate<b>${Math.round(c.deliveryRate * 100)}% · ${c.delivered}/${c.attempts}</b></span>
        <span>Avg. fee<b>${c.fee === null ? '—' : price(c.fee)}</b></span><span>Typical wait<b>${c.medianDays === null ? '—' : c.medianDays + ' d'}</b></span>
        <span>Paid in time<b>${c.within}/${c.attempts}</b></span><span>Matched payouts<b>${c.refs}</b></span>
      </div></article>`,
        )
        .join(
          '',
        )}</div><p class="fine">Records since ${shift(r.today, -89)} through ${shift(r.today, -horizon)}. Results depend on how complete your records are. Fees exclude return charges. A historical estimate cannot guarantee a future payout.</p>`;
  }
  $('value').oninput = $('window').onchange = $('zone').onchange = render;
  render();
}
function cashflow(ctx) {
  const { screen, report: r, $ } = ctx;
  screen.innerHTML = `<div class="forecastTop"><span>${when(shift(r.today, 1))} – ${when(shift(r.today, 7))} · Amman dates</span>
    ${choose(
      'delay',
      'What if payouts arrive later?',
      [
        ['0', 'Usual timing'],
        ['1', '1 extra day'],
        ['2', '2 extra days'],
        ['3', '3 extra days'],
        ['7', '7 extra days'],
      ],
      '0',
    )}</div>
    <div id="projection"></div><details class="method"><summary>Where do these dates come from?</summary>
    <p>Start with each delivered parcel’s agreed due date and net amount after the agreed fee. A new promised date replaces its original schedule. For other parcels, the forecast adds the courier’s typical delay using the last 90 days of matched deliveries. Each payout counts once, using the median difference between its posting date and its parcels’ due dates. We use the median across payouts, rounded to whole days and never earlier than the due date.</p>
    <p>Fewer than three eligible payout references means we use the schedule alone. Payments under review, pending credits, promises from the historical training sample and any credits without an exact match do not contribute to the delay estimate. Try a delay to shift the expected dates without changing your ledger.</p>
    <p>The chart only covers recorded deliveries. Where a credit lacks its courier statement, any unlinked parcels it could cover stay out of the estimate. Future sales, overdue items, returns, pending funds and adjustments are excluded. Actual payments can differ.</p></details>`;
  function render() {
    const extra = Number($('delay').value),
      view = forecast(r, extra),
      ex = view.excluded;
    const ceiling = Math.max(1, ...view.calendar.flatMap((d) => [d.predicted, d.scheduled]));
    const first = Math.max(
      0,
      view.calendar.findIndex((d) => d.predicted || d.scheduled),
    );
    const empirical = view.detail.filter((d) => !d.carried && d.samples >= 3).length;
    const unit = extra === 1 ? ' day' : ' days';
    const skipped = ex.review + ex.late + ex.pending + ex.today;
    $('projection').innerHTML = `<div class="forecast-panels">
     <section class="outlook"><span class="eyebrow">Estimated next 7 days</span>
      <strong aria-live="polite">${price(view.estimate)}</strong>
      <p>${price(view.scheduled)} scheduled before timing adjustments.</p><hr>
      <p>${empirical ? `${empirical} parcels use observed payment delays.` : 'Using due dates and promises only.'}${extra ? ` Adding ${extra}${unit} to each estimate.` : ''}</p>
      <small>Based on recorded deliveries. No new sales assumed.</small></section>
     <section class="chart"><div class="legend"><span>Scheduled</span><span>Estimated</span></div><div class="columns">${view.calendar
       .map(
         (d, i) => `<button data-day="${i}" aria-pressed="${i === first}">
        <span class="peak">${num(d.predicted)}</span><span class="srPayout"> JD estimated on </span><span class="barPair" aria-hidden="true"><i style="height:${(100 * d.scheduled) / ceiling}%"></i><i style="height:${(100 * d.predicted) / ceiling}%"></i></span><span class="date">${when(d.date)}</span><span class="srPayout"> · scheduled ${price(d.scheduled)}</span>
       </button>`,
       )
       .join('')}</div><small>JD · Select a date to see the parcels.</small></section></div>
      <div id="chosen" aria-live="polite"></div><h2 class="headingSmall">Outside the estimate</h2><div class="aside-values">
       ${[
         ['Under review', ex.review],
         ['Overdue', ex.late],
         ['Pending', ex.pending],
         ['Due today', ex.today],
         ['Beyond 7 days', ex.after],
       ]
         .map(([title, amt]) => `<span>${title}<b>${price(amt)}</b></span>`)
         .join('')}</div>
      <p class="fine">${price(skipped)} is set aside from the forecast for review, timing or pending status. ${ex.after ? price(ex.after) + ' is projected after this week.' : ''}</p>`;
    function pick(i) {
      const day = view.calendar[i];
      $('projection')
        .querySelectorAll('[data-day]')
        .forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.day) === i)));
      const relevant = view.detail.filter((d) => d.expected === day.date || d.due === day.date);
      $('chosen').innerHTML =
        `<div class="dayBreakdown"><h2>${when(day.date)} · ${price(day.predicted)} estimated</h2>
       <p>${price(day.scheduled)} originally scheduled for this date.</p>
       ${relevant.length ? `<div class="dayRows">${relevant.map((d, j) => `<button data-day-item="${j}"><span><b>${bdi(d.parcel)} · ${bdi(d.courier)}</b><small>Due ${when(d.due)} → ${when(d.expected)} · ${d.carried ? 'Promised date' : d.samples < 3 ? 'Schedule only' : (d.adjustment ? d.adjustment + (d.adjustment === 1 ? ' day' : ' days') + ' late' : 'On time') + ' across ' + d.samples + ' payouts'}</small></span><span>${price(d.net)} ${icon('next')}</span></button>`).join('')}</div>` : ''}</div>`;
      $('chosen')
        .querySelectorAll('[data-day-item]')
        .forEach((b) => (b.onclick = () => detail(ctx, relevant[Number(b.dataset.dayItem)])));
    }
    $('projection')
      .querySelectorAll('[data-day]')
      .forEach((b) => (b.onclick = () => pick(Number(b.dataset.day))));
    pick(first);
  }
  $('delay').onchange = render;
  render();
}
export { couriers, cashflow };
