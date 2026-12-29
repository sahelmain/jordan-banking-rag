// Both activities use only fictional numbers and the same request-to-pay
// direction as the camera exercise. No participant data lives at module scope.
import { replay, startScene } from './replay.mjs';

export const riders = [
  { name: 'Leen', portrait: 'buyer', balance: 40 },
  { name: 'Zaid', portrait: 'seller', balance: 25 },
];
export const share = 9;
export const fareOptions = [-share, 0, share, null];
const total = riders[0].balance + riders[1].balance;

export function fareResult(guesses, requester) {
  if (
    ![0, 1].includes(requester) ||
    !Array.isArray(guesses) ||
    guesses.length !== 2 ||
    ![0, 1].every((i) => fareOptions.includes(guesses[i]))
  ) {
    throw new RangeError('Unknown fare prediction');
  }
  const changes = riders.map((_, i) => (i === requester ? share : -share));
  const balances = riders.map((r, i) => r.balance + changes[i]);
  const matches = changes.map((val, i) => val === guesses[i]);
  const predicted = guesses.includes(null) ? null : total + guesses[0] + guesses[1];
  const title =
    predicted === null
      ? 'Follow the 9 JOD.'
      : matches.every(Boolean)
        ? 'You both got it right.'
        : guesses.every((d) => d === share)
          ? 'You both expected to get paid.'
          : guesses.every((d) => d === -share)
            ? 'You both expected to pay.'
            : guesses.every((d) => d === 0)
              ? 'You both expected no change.'
              : predicted === total
                ? 'Right total. Wrong direction.'
                : matches.some(Boolean)
                  ? 'One of you got it right.'
                  : 'Both balances changed differently.';
  const math =
    predicted === null
      ? 'One or both guesses were left open. Together the two accounts still hold ' +
        total +
        ' JOD.'
      : predicted === total
        ? 'Your guesses add up to ' + total + ' JOD. The person who sent the request gains 9 JOD.'
        : 'Your guesses add up to ' +
          predicted +
          ' JOD. That’s ' +
          Math.abs(predicted - total) +
          ' JOD ' +
          (predicted > total ? 'more' : 'less') +
          ' than you started with. This transfer only moves money between you.';
  return { balances, changes, matches, predicted, title, math };
}

export const labels = ['Accept request', 'Pay Rana 85 JOD'];
const roles = ['Seller', 'Buyer'];
const outcomes = ['pay', 'decline', 'unsure'];

// One shuffled block of four assignments covers every role/label combination.
// A withdrawal consumes the assignment but adds no response. The only retained
// results are counts. All returned rows are copies.
export function createStudy(random = Math.random) {
  let pool, counts, current;
  function reset() {
    pool = [];
    counts = Array.from({ length: 4 }, () => ({ pay: 0, decline: 0, unsure: 0 }));
    current = null;
  }
  reset();
  function begin() {
    if (current !== null) return null;
    if (!pool.length) {
      pool = [0, 1, 2, 3];
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }
    current = pool.pop();
    return { seller: current < 2, label: labels[current % 2] };
  }
  function leave() {
    current = null;
  }
  function record(choice) {
    if (current === null || !outcomes.includes(choice)) return null;
    const seller = current < 2;
    const paid = choice === 'pay';
    const scene = startScene('sale');
    const opening = replay(scene).balances[0];
    const closing = paid
      ? replay({ ...scene, buying: !seller, action: 'accept', step: 2 }).balances[0]
      : opening;
    counts[current][choice]++;
    leave();
    return {
      opening,
      closing,
      title: paid
        ? 'You paid Rana 85 JOD.'
        : choice === 'decline'
          ? 'You declined the request.'
          : 'You paused before choosing.',
      detail: seller
        ? paid
          ? 'You meant to collect 85 JOD. You sent Rana 85 JOD instead.'
          : 'Your balance stayed the same. Rana still owes you for the camera.'
        : paid
          ? 'The money reached the person you intended to pay.'
          : 'The camera is still unpaid. Your balance stayed the same.',
    };
  }
  function rows() {
    return counts.map(({ pay, decline, unsure }, i) => {
      const total = pay + decline + unsure;
      return {
        role: roles[Math.floor(i / 2)],
        label: labels[i % 2],
        pay,
        decline,
        unsure,
        total,
        percent: total ? Math.round((pay / total) * 100) + '%' : '—',
      };
    });
  }
  function csv() {
    const lines = ['role,button,paid,declined,unsure,total'];
    for (const r of rows())
      lines.push([r.role, r.label, r.pay, r.decline, r.unsure, r.total].join(','));
    return lines.join('\r\n') + '\r\n';
  }
  return { begin, leave, record, rows, csv, reset };
}
