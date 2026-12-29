// Offline, fictional examples only. The UI can ask for projections from a
// starting state, never submit a payment. All amounts are whole demo dinars.
// An entry's reference distinguishes a return from a second, unrelated payment.
export const stories = [
  {
    id: 'sale',
    short: 'Camera sale',
    person: 'Rana',
    role: 'Buyer',
    amount: 85,
    opening: [140, 220],
    note: 'cliq-request',
    title: ['You sold a camera.', 'Who gets paid?'],
    intro:
      'Rana owes you money for the camera. While you wait for her payment, this appears in your app.',
    actions: [
      ['accept', 'Accept request'],
      ['decline', 'Decline'],
    ],
    stages: ['Before', 'Request', 'Decision'],
  },
  {
    id: 'return',
    short: 'Mistaken transfer',
    person: 'Omar',
    role: 'Sender',
    amount: 60,
    opening: [140, 220],
    note: 'cliq-return',
    title: ['A surprise deposit.', 'Which way back?'],
    intro:
      'Omar paid you by mistake. Your bank confirmed the credit and the sender. Which option links the two payments?',
    actions: [
      ['return', 'Return original'],
      ['new', 'New transfer'],
    ],
    stages: ['Before', 'Deposit', 'Decision'],
  },
  {
    id: 'travel',
    short: 'Banking abroad',
    person: 'Lina',
    role: 'Sister',
    amount: 70,
    opening: [140, 220],
    note: 'travel-access',
    title: ['You’re in Dubai.', 'Can you pay Lina?'],
    intro:
      'You want to pay Lina from your Jordanian account. See how your connection and her bank’s location matter.',
    actions: [['check', 'Check this setup']],
    stages: ['Before', 'Setup', 'Result'],
  },
];

export const byStory = new Map(stories.map((s) => [s.id, s]));
export const sourceDate = '29 December 2026';
export const report = {
  title: 'JoPACC · November 2026, pp. 45–46',
  url: 'https://www.jopacc.com/sites/default/files/2026-12/november_monthly_report_2026_en.pdf#page=45',
  across: 24530000,
  within: 11290000,
  days: 30,
};
// Use rounded published transfer counts only. Never suggest that this is a
// feed of actual events, or count purchases as transfers. Keep the sum exact.
export function atPace(seconds) {
  if (!Number.isInteger(seconds) || seconds < 1 || seconds > 60)
    throw RangeError('Choose 1–60 seconds');
  const share = seconds / (report.days * 86400);
  const total = Math.round((report.across + report.within) * share);
  const across = Math.round(report.across * share);
  return { total, across, within: total - across };
}

export function startScene(id) {
  const story = byStory.get(id);
  if (!story) throw RangeError('Unknown example');
  return {
    id,
    amount: story.amount,
    step: 1,
    action: null,
    buying: false,
    network: 'wifi',
    bank: 'jordan',
    day: 5,
  };
}

// The date controls only the announced app-access rule. It cannot turn a
// foreign bank into a domestic destination. No bank availability is inferred.
export function assessTrip({ network, bank, day }) {
  if (
    !['wifi', 'roaming'].includes(network) ||
    !['jordan', 'uae'].includes(bank) ||
    ![5, 12].includes(day)
  )
    throw RangeError('Unknown travel scenario');
  const local = bank === 'jordan';
  const access = network === 'roaming' ? 'matches' : day === 5 ? 'restricted' : 'confirm';
  return {
    local,
    access,
    headline: !local
      ? 'CliQ can’t reach this account.'
      : access === 'restricted'
        ? 'The connection is the obstacle.'
        : access === 'confirm'
          ? 'Check with your bank first.'
          : 'The example fits both rules.',
    connection:
      access === 'restricted'
        ? 'For 1–9 January, the announced rule requires data roaming on a Jordanian line. Hotel Wi-Fi alone does not qualify.'
        : access === 'confirm'
          ? 'Wider access was planned from 10 January, subject to each provider’s security updates. Confirm access with your bank.'
          : day === 5
            ? 'Your Jordanian line with data roaming meets the announced 1–9 January condition.'
            : 'This example keeps the Jordanian line on data roaming. Confirm current access with your bank.',
    destination: local
      ? 'Both accounts are in Jordan. A transfer in JOD is domestic even when you travel.'
      : 'Lina’s UAE account is outside Jordan. Changing networks cannot make this a domestic CliQ payment.',
    canIllustrate: local && access === 'matches',
  };
}

// Recompute from immutable opening amounts. Jumping in time, changing the
// amount or switching choices never applies the same transfer twice.
export function replay(state) {
  const { id, amount, action, step } = state;
  const story = byStory.get(id);
  const buyerPays = id === 'sale' && !state.buying && action === 'decline' && step === 3;
  if (
    !story ||
    typeof state.buying !== 'boolean' ||
    (id !== 'sale' && state.buying) ||
    !Number.isInteger(amount) ||
    amount < 5 ||
    amount > 120 ||
    amount % 5 ||
    (![0, 1, 2].includes(step) && !buyerPays) ||
    (step === 2 && !action) ||
    (action !== null && !story.actions.some(([a]) => action === a))
  )
    throw RangeError('Invalid practice state');
  const trip = id === 'travel' ? assessTrip(state) : null;
  const entries = [];
  const balances = [...story.opening];
  function move(from, kind, reference = null) {
    const to = 1 - from;
    if (balances[from] < amount) throw RangeError('Not enough practice funds');
    entries.push({ from, to, amount, kind, reference, id: entries.length + 1 });
    balances[from] -= amount;
    balances[to] += amount;
  }
  if (id === 'return' && step >= 1) move(1, 'credit');
  const before = [...balances];
  // The buyer may subsequently send a new payment. Declining the
  // initial request cannot create a credit by itself.
  if (buyerPays) move(1, 'purchase');
  if (step === 2) {
    if (action === 'accept') move(0, 'accepted');
    if (action === 'return') move(0, 'return', 1);
    if (action === 'new') move(0, 'separate');
    if (trip?.canIllustrate) move(0, 'illustration');
  }
  const current =
    step === 1 && id === 'return'
      ? entries[0]
      : step >= 2 && entries.length > (id === 'return' ? 1 : 0)
        ? entries.at(-1)
        : null;
  const base = step >= 2 ? before : story.opening;
  const change = balances.map((v, i) => v - base[i]);
  return { story, balances, change, entries, current, trip };
}

export function describeEnding(state) {
  const { amount, action, id } = state;
  const { trip, balances } = replay(state);
  if (state.step === 3)
    return {
      title: 'You received ' + amount + ' JOD.',
      text: 'Rana sent a separate payment. Declining her request didn’t collect the money.',
      second:
        'In a real sale, confirm the credit in your own bank app before handing over the camera.',
    };
  if (state.step !== 2) throw RangeError('Make a choice first');
  if (id === 'travel')
    return { title: trip.headline, text: trip.connection, second: trip.destination };
  if (id === 'sale' && state.buying)
    return action === 'accept'
      ? {
          title: 'You paid Rana ' + amount + ' JOD.',
          text: 'You were the buyer this time. The request sent your money to Rana, exactly as you intended.',
          second:
            'Accepting always pays the requester. Check the person and amount in your bank app first.',
        }
      : {
          title: 'You still owe Rana ' + amount + ' JOD.',
          text: 'You turned down an expected payment request. No money moved.',
          second:
            'The same button does the same thing whether you’re buying or selling. What changes is who owes whom.',
        };
  if (id === 'sale')
    return action === 'accept'
      ? {
          title: 'You paid the buyer ' + amount + ' JOD.',
          text: 'Rana asked you to pay her. Accepting sent your money to her account.',
          second:
            'If you’re selling, check your own account for an incoming payment before handing over the camera.',
        }
      : {
          title: 'Your balance stayed at ' + balances[0] + ' JOD.',
          text:
            'Rana still owes you ' + amount + ' JOD. Accepting her request would have paid her.',
          second: 'Check your own account for an incoming payment before handing over the camera.',
        };
  return action === 'return'
    ? {
        title: 'The return is linked.',
        text:
          'Returning the original credit sent ' +
          amount +
          ' JOD back to Omar. There’s a clear record of which payment you returned.',
        second:
          'For an unexpected deposit, verify the credit with your bank through its official channels first.',
      }
    : {
        title: 'You started a separate payment.',
        text:
          'You sent ' +
          amount +
          ' JOD separately. Both balances are back where they started, but this payment has no link to the original credit.',
        second:
          'For a real mistaken payment, contact your bank and ask about the return option on the original credit.',
      };
}
