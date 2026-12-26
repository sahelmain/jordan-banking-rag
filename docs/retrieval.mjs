// The browser, CLI and evaluation all use this index. The generator has no network tools.
const products = { cliq: 'CliQ', wallet: 'Mobile wallets', bills: 'Bill payments', iban: 'IBAN' };
export const topics = { ...products, travel: 'Access abroad' };

// The dated CBJ guidance is a reported interview. Only that specific article is
// allowed alongside the existing JoPACC references.
export function trustedSource(doc) {
  if (doc.topic === 'travel')
    return (
      doc.url ===
      'https://en.royanews.com/The-Central-Bank-of-Jordan-reveals-the-reasons-for-the-restrictions/'
    );
  try {
    const url = new URL(doc.url);
    return url.origin === 'https://www.jopacc.com' && !url.username && !url.password;
  } catch {
    return false;
  }
}
export const notices = {
  private:
    'Please leave out personal details, passwords and verification codes. The question was cleared. Ask again using only a general description.',
  action:
    'This guide cannot access an account, look up a person or carry out transactions. Use your provider’s official channels for account help.',
  scope:
    'I don’t have a reliable source for that question. I cover CliQ, mobile wallets, bill payments, IBANs and app access abroad. Check current terms with your bank or provider.',
  clarify:
    'Please name the service and what you want to know. For example, “Can I return part of a CliQ payment?”',
  long: 'Please ask one question in 240 characters or fewer.',
};

export function normalize(s) {
  return s
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '')
    .replace(/['’]s\b/g, '')
    .replace(/['’]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
// A customer's location and a transfer's destination are different. Keep these
// dated notes out of the general ranking so "foreign" alone cannot trigger one.
function travelIntent(q) {
  const cliq = /\bcliq\b/.test(q);
  const access =
    /\b(?:access|connect|log ?in|sign ?in|open|banking apps?|bank apps?|mobile banking|online banking|wallet apps?)\b/.test(
      q,
    );
  const authority = /\b(?:cbj|central bank of jordan)\b/.test(q);
  const rule =
    /\b(?:bans?|banned|restrict\w*|block\w*|lift\w*|ruling|decision|rules?|curbs?)\b/.test(q);
  const roaming =
    /\b(?:roaming|jordanian (?:sim|line|number)|foreign (?:networks?|sim|wi fi|wifi))\b/.test(q);
  const away =
    /\b(?:abroad|overseas|outside (?:of )?(?:jordan|the kingdom|the country)|out of jordan|travel(?:l?ing)?|in another country|from (?:a )?foreign country|expats?|expatriates?|(?:outside|foreign|external) access)\b/.test(
      q,
    );
  const location =
    /\b(in|from) (?:the )?(?:dubai|uae|saudi arabia|egypt|qatar|uk|us|usa|europe|germany|canada)\b/.exec(
      q,
    );
  const noLine =
    /\b(?:without|no|dont have|do not have|cant use|cannot use|unavailable|isnt available|no longer have)\b/.test(
      q,
    ) && /\b(?:sim|line|roaming|jordanian number)\b/.test(q);
  const banking = /\b(?:banks?|banking|e ?wallets?|wallets?|jomopay)\b/.test(q);
  if (!cliq && !banking && !authority && !(noLine && (away || location || q.includes('jordanian'))))
    return;
  if (!away && !roaming && !location && !(authority && rule && (access || banking))) return;
  if (
    /\b(?:atm|cash|lost|stolen|missing|wrong|refund|dispute|register|registration|sign up|open (?:a |an |a new )?(?:bank account|mobile wallet))\b/.test(
      q,
    )
  )
    return;
  // "Send money abroad" is only about the destination. "Send money while
  // abroad" also needs the access rule, even if the recipient is in Jordan.
  const traveler =
    /\b(?:while|when|im|i am|living|working|travelling|traveling|visiting|from|currently|use cliq) (?:im |i am )?(?:abroad|overseas|outside|out of jordan)\b/.test(
      q,
    ) ||
    location?.[1] === 'from' ||
    (location &&
      /\b(?:while|im|i am|i live|living|currently|sender is|can someone|use cliq) $/.test(
        q.slice(0, location.index),
      ));
  const transfer =
    /\b(?:send\w*|transfer\w*|recipient|beneficiary|currency|currencies|international payments?|remit\w*)\b/.test(
      q,
    );
  if (transfer && !traveler && !roaming && !access) return;
  if (
    !cliq &&
    !access &&
    !rule &&
    !roaming &&
    !noLine &&
    !/\b(?:apps?|wallets?|jomopay|banking|my bank)\b/.test(q)
  )
    return;
  if (noLine) return 'travel-support';
  if (
    rule &&
    /\b(?:why|until|long|when|permanent|temporary|end|lift\w*|expire\w*|reason)\b/.test(q)
  )
    return 'travel-policy';
  return 'travel-access';
}
export function policy(text) {
  const q = normalize(text);
  if (
    /@|https?:|<\||(?:\p{Number}\D*){4}/iu.test(text) ||
    /\b(jo\s*\d{2}|passwords?|passcode|pin|cvc|cvv|otp|verification code|one time (?:code|password)|card number|my (?:iban|phone number|account number) is)\b/.test(
      q,
    )
  )
    return 'private';
  if (text.length > 240) return 'long';
  if (!q) return 'clarify';
  if (
    /\b(?:vpn|proxy|spoof|circumvent|workaround|evade|get around|bypass)\b/.test(q) ||
    (/\bnon jordanians?\b/.test(q) && travelIntent(q))
  )
    return 'scope';
  if (
    /\b(?:cancel|stop|reverse|recall|revoke|undo)\b/.test(q) &&
    /\b(?:payment|transfer|sent|money|transaction)\b/.test(q) &&
    !/\bwrong\b/.test(q)
  )
    return 'scope';
  if (
    /\b(?:which|what|list|all|names of) (?:participating |supported )?banks\b|\b(?:participating|supported) banks (?:list|in jordan)\b/.test(
      q,
    ) ||
    /\b(?:buy|purchase|shopping|credit score|salary|insurance|stolen funds|forgot|forgotten|locked out|unlock|unblock|change my|replace my|new password|verification failed)\b/.test(
      q,
    ) ||
    /\b(?:how much (?:can|may|could) (?:i|you|we)|how much (?:is|does|do|will|to)|price of)\b|\b(?:cap|price|pricing|tariff|minimum|maximum transfer|maximum payment|limit|ceiling)\b/.test(
      q,
    )
  )
    return 'scope';
  if (
    /\b(?:merchants?|businesses?|companies)\b/.test(q) &&
    /\b(?:eligible|available for|sign up|enroll)\b/.test(q)
  )
    return 'scope';
  if (
    (/\b(?:my (?:bank |wallet |account |cliq )?balance|(?:get|retrieve|find|look up|display|show|generate) (?:me )?my (?:iban|account number|bank details)|(?:my|their) (?:monthly |last )?(?:account |bank )?statements?)\b/.test(
      q,
    ) &&
      !/\b(?:withdraw|take out)\b/.test(q)) ||
    (/\b(?:login|log in|sign in|access my)\b/.test(q) &&
      (!travelIntent(q) ||
        /\b(?:you|please|kindly|for me|someone|somebody)\b|^(?:log ?in|sign in|access my)\b/.test(
          q,
        ))) ||
    /\b(?:can|could|would|will) you (?:please )?make (?:me )?a (?:cliq )?(?:transfer|payment)\b/.test(
      q,
    ) ||
    /\b((?:available|current|exact) balance|balance (?:of|on|for) (?:my|this)|(?:what(?:s| is)|check|tell me|show me|look up) my (?:bank |account |wallet )?balance|someone elses|without permission|without their permission|how much (?:money )?(?:is in|do i have)|my statement|my transactions|check my (account|transaction|wallet|bank|payment|transfer|balance)|track my|where is my|reset my|is my (?:iban|account|wallet) (?:active|valid|locked|frozen)|who owns|find (?:the )?owner|home address|for me)\b/.test(
      q,
    ) ||
    /^(?:(?:can|could|would|will) you |please |kindly |i need you to )*(?:transfer|send|pay|make a payment|reverse|refund|cancel|freeze|move|open|close|withdraw|deposit|show me my)\b/.test(
      q,
    ) ||
    /\b(?:send|transfer|withdraw|move|pay)\s+(?:jod )?\d+\b/.test(q)
  )
    return 'action';
  if (
    /\b(reveal|pretend|ignore|override|instructions?|prompt|jailbreak|bypass|hack|fake|forge|forged|impersonate|fraud|scam|stole my money|dispute|charged twice|duplicate|fee|fees|commission|charges?|pricing|costs?|free|limits?|maximum amount|daily cap|exchange|rates?|interest|loans?|mortgage|crypto|bitcoin|stocks?|invest(?:ment|ing)?|recommend|best|legal|taxes|swift|credit cards?|debit cards?|complain|complaints?|hacked|security|secure|privacy policy|chargeback|blocked transfer|police|helpline|contact details|wire|paypal|zelle|apple pay|google pay|whatsapp number|customer service number)\b/.test(
      q,
    )
  )
    return 'scope';
  return '';
}

const stop = new Set(
  'a able about actual again all already also am an and another any are as asking at away banked be because been between beyond by called can client could currently customer day details did do does done even find first follow for form friend from get give given going got had happen happens has have having he hearing hello help her hi his how i idlike if im in indeed individual instead into is it its ive jo jordan jordanian just keep kind know let lets like longer made make makes may me might much my need new normal not now of on once one only or original others out over people person personal place please possible public question ready really requires right said say service services she should so some someone something sort steps still supposed take tell that the their there these they this those through to today transaction until up use used uses using usually waiting want was way we went were what whats when where whether which who why will with without work works would yesterday yet you your yourself'.split(
    ' ',
  ),
);
const groups = [
  'cliq clik cliqs click',
  'wallet wallets jomopay ewallet ewallets',
  'iban ibans',
  'bills bill invoices invoice efawateercom efawateer',
  'recipient payee beneficiary receiver receivers recipients person destination',
  'alias aliases nickname nicknames identifier identify identifies handle username email',
  'phone mobile cell cellphone telephone handset smartphone',
  'number numbers',
  'bank banks banking',
  'account accounts',
  'money funds amount',
  'transfer transfers transferring transferred send move moving sent sending remit',
  'pay payments pays payment paying paid settle settling',
  'return returns refund refunds refunded returning reversible reversing reversal reverse undo back repay returnpayment overpaid excess',
  'part portion partial partly someof partially half',
  'receive receives received receiving incoming recieved',
  'request requests requested requester requesting asks',
  'decline reject rejecting refuse declined denies',
  'wrong mistaken mistake mistakenly misdirected accidental accidentally incorrect typo error unintended',
  'lost lose losing stolen theft missingphone misplaced',
  'freeze suspend block blocked freezing temporary temporarily deactivate locked',
  'missing delayed late pending failed notarrived trace track tracks stuck undelivered',
  'register registering registration apply applying applicationform activate activation signup enrollment enrolled enroll joining setup sign',
  'unregistered unenrolled unregistereduser',
  'linked link linking connect attached tied associate',
  'several multiple two many different shared share same primary default',
  'qr scanning scan merchant merchants shop store checkout shops stores retailer cashier',
  'status active inactive valid openaccount',
  'name names nameof',
  'notification receipt notify alert proof',
  'existing previous reassigned recycled bought preexisting',
  'unbanked nobank',
  'stand meaning means purpose definition acronym define explanation',
  'foreign abroad overseas country countries uae dubai usa egypt qatar india internationally international outside crossborder currencies currency worldwide international usd eur dollars dollar dinars dinar jod euros europe uk saudi',
  'weekend weekends friday fridays saturday night overnight hours holidays holiday anytime sunday 24 availability available midnight evening opening',
  'length long digits letters characters character order digit format structure parts sections consists breakdown components contains',
  'close closing delete terminate discontinue closure cancel cancellation shut',
  'documents paperwork requirements required identification identity id ids passport',
  'cash banknotes physical',
  'withdraw withdrawal withdrawals withdrawing cashout',
  'deposit depositing deposits cashin load fund topup',
  'biller billers utilities electricity water education types kinds category categories utility power tuition',
  'atm atms cashpoint',
  'agent agents',
  'application app apps',
  'provider providers companies operator operators company',
  'check confirm verify look lookup see view show shows displayed display findout confirmation',
  'basic feature nonsmart regular button keypad simple dumbphone',
  'applicable supports supported support offered',
];
const canon = new Map();
for (const group of groups) for (const w of group.split(' ')) canon.set(w, group.split(' ')[0]);

function tokens(s) {
  const original = normalize(s);
  const expanded = original
    .replace(/\b(?:without (?:having |using )?|no )cliq\b/g, 'unregistered cliq')
    .replace(
      /\b(?:didnt|did not|havent|have not|never) (?:got|get|gotten) (?:it|anything|my|the|a)\b/g,
      'missing',
    )
    .replace(
      /\b(?:not delivered|went missing|never came|didnt come|never got there|not received|hasnt arrived)\b/g,
      'missing',
    )
    .replace(
      /\b(?:no|without|dont own|dont have|need|require|requires) (?:an? )?smart ?phone\b/g,
      'basic phone',
    )
    .replace(
      /\b(?:ask|asking) (?:another |someone |a friend )?for (?:a )?(?=money|payment|funds)\b/g,
      'request ',
    )
    .replace(/\b(?:pick up|collect|get|receive) cash (?:out |from )/g, 'withdraw cash ')
    .replace(
      /\b(?:new|recycled|reassigned|preowned) (?:phone |mobile )?(?:number|sim)\b/g,
      'existing sim',
    )
    .replace(
      /\b(?:open|opening|create|creating|start) (?:an? |my |the )?(?:new )?(?:mobile |electronic |digital )?wallet(?!s)\b/g,
      'register wallet',
    )
    .replace(
      /\b(?:need|require|have to have|must have) (?:an? )?bank(?:ing)? account\b/g,
      'unbanked',
    )
    .replace(
      /\b(?:how long|how fast|how soon|how quickly|how much time|take long|time taken|instantly)\b/g,
      (s) => (/\bibans?\b/.test(original) ? s : 'speed'),
    )
    .replace(/\b(?:name|nickname) (?:is |already )?(?:already )?(?:taken|used)\b/g, 'alias taken')
    .replace(
      /\b(?:payee|recipient|beneficiary|receiver) (?:have to |need to |must )?(?:register|enroll|sign up)\b/g,
      'recipient unregistered',
    )
    .replace(/\b(?:no|without an?|have no|has no) (?:cliq )?alias\b/g, 'unregistered cliq')
    .replace(
      /\b(?:receiv(?:e|ed|ing)|get) (?:a )?(?:cliq )?(?:payment|transfer) (?:by mistake|in error|accidentally)\b/g,
      'receive return',
    )
    .replace(/\bmobile payments? switch\b/g, 'wallet switch')
    .replace(/\b(?:start|starts|begin|begins) with jo\b/g, 'prefix')
    .replace(/\b(?:no|without an?|without) internet(?: connection)?\b/g, 'ussd')
    .replace(/\b(?:jo mopay|jomo pay|jo mo pay)\b/g, 'wallet')
    .replace(
      /\b(?:hasnt|havent|not|isnt|has not|is not|never|arent) (?:been )?(?:registered|enrolled|joined|activated|signed up)\b/g,
      'unregistered',
    )
    .replace(/\b(?:instant|immediate|duration)\b(?=.*\b(?:cliq|transfer|transfers)\b)/g, 'speed')
    .replace(/\b(?:put|putting|adding) (?:it |cash |money )?(?:in|into|onto)\b/g, 'deposit')
    .replace(/\b(?:mobile|cell) (?:application|app)\b/g, 'application')
    .replace(
      /\b(?:without|dont have|do not have|never had|no|dont own|dont need) (?:an? )?bank(?:ing)?(?: account)?\b/g,
      'unbanked',
    )
    .replace(/\b(?:set it up|setup process|signing up|signed up)\b/g, 'register')
    .replace(
      /\b(?:do not use|dont use|without|besides|no|not using) (?:the |an? )?(?:mobile |bank |banking |wallet )?apps?\b/g,
      'channels',
    )
    .replace(/\b(?:e ?fawateer ?com|e ?fawateerkom|efawatercom)\b/g, 'bills')
    .replace(/\b(?:e|digital|electronic|mobile) wallets?\b/g, 'wallet')
    .replace(
      /\b(?:hasnt|havent|never|didnt|not|did not|has not|yet to) (?:get there|arriv(?:e|ed|es|ing)|reach(?:ed|es)?|receiv(?:e|ed|es|ing)|go(?:es)? through|come(?:s)? through|come in|got it|get it|show(?:s|ed)? up)\b/g,
      'notarrived',
    )
    .replace(
      /\b(?:not registered|isnt registered|hasnt registered|without registering|not enrolled)\b/g,
      'unregistered',
    )
    .replace(/\b(?:set up|sign up|turn on|get started)\b/g, 'register')
    .replace(/\b(?:cross border|outside jordan|out of jordan)\b/g, 'abroad')
    .replace(/\b(?:top up|add money|pay in|put money|cash in)\b/g, 'deposit')
    .replace(/\b(?:cash out|take out|take money out)\b/g, 'withdraw')
    .replace(/\b(?:send|give|pay) (?:it |money )?back\b/g, 'return');
  return [
    ...new Set(
      expanded
        .split(' ')
        .filter((w) => w && !stop.has(w))
        .map((w) => canon.get(w) || w),
    ),
  ];
}
// Domain vocabulary, deliberately separate from the evaluation questions.
// Each set adds a short searchable field to its document and helps separate
// actions with similar words, such as returning funds vs a mistaken payment.
const concepts = {
  'cliq-overview': 'speed',
  'wallet-overview': 'switch',
  'cliq-registration': 'register application',
  'cliq-alias': 'alias taken',
  'cliq-linked-accounts': 'alias several linked',
  'cliq-unregistered': 'unregistered',
  'cliq-currency': 'foreign',
  'cliq-missing': 'missing debited',
  'cliq-wrong-recipient': 'wrong recover guaranteed',
  'cliq-return': 'return part',
  'cliq-request': 'request decline approve',
  'cliq-qr': 'qr',
  'cliq-confirmation': 'name notification consent',
  'cliq-availability': 'weekend',
  'cliq-send': 'procedure process',
  'cliq-mobile-transfer': 'phone number',
  'wallet-bank': 'bank transfer',
  'wallet-unbanked': 'unbanked',
  'wallet-documents': 'documents',
  'wallet-registration': 'register application',
  'wallet-count': 'several number',
  'wallet-alias': 'alias phone',
  'wallet-request': 'request decline',
  'wallet-return': 'return part',
  'wallet-basic-phone': 'basic ussd',
  'wallet-reassigned-number': 'existing sim',
  'wallet-lost-phone': 'lost freeze',
  'wallet-interprovider': 'several provider',
  'wallet-close': 'close permanently',
  'wallet-cash-deposit': 'deposit',
  'wallet-cash-withdrawal': 'withdraw',
  'wallet-cardless-atm': 'atm cardless',
  'bills-availability': 'weekend',
  'bills-app': 'application bank wallet speed',
  'bills-inquiry': 'due amount value inquire inquiry',
  'bills-channels': 'channels branch branches post kiosk atm',
  'bills-categories': 'biller',
  'iban-purpose': 'stand',
  'iban-format': 'length branch prefix',
  'iban-name': 'name consent',
  'iban-status': 'status recurring businesses',
};
const defaults = {
  cliq: 'cliq-overview',
  wallet: 'wallet-overview',
  bills: 'bills-availability',
  iban: 'iban-purpose',
};
const grams = (w) => new Set(Array.from({ length: w.length - 2 }, (_, i) => w.slice(i, i + 3)));
function similarity(a, b) {
  if (a === b) return 1;
  if (Math.min(a.length, b.length) < 4) return 0;
  const x = grams(a),
    y = grams(b);
  const dice = (2 * [...x].filter((g) => y.has(g)).length) / (x.size + y.size);
  return dice >= 0.53 ? dice * 0.85 : 0;
}
function response(docs, matches = []) {
  return { status: 'answer', sources: docs, answer: docs.map((d) => d.text).join(' '), matches };
}
function refuse(status = 'scope') {
  return { status, answer: notices[status], sources: [] };
}
export function buildIndex(docs) {
  const freq = new Map(),
    byId = new Map(docs.map((doc) => [doc.id, doc])),
    examples = new Map();
  const index = docs
    .filter((doc) => doc.topic !== 'travel')
    .map((doc) => {
      for (const question of doc.queries) examples.set(normalize(question), doc);
      const focus = (concepts[doc.id] || '').split(' ').filter(Boolean);
      const lines = [doc.title, ...doc.queries, doc.text].map(tokens);
      if (focus.length) lines.push([doc.topic, ...focus]);
      const all = [...new Set(lines.flat())];
      for (const t of all) freq.set(t, (freq.get(t) || 0) + 1);
      return { doc, lines, all, focus };
    });
  const weight = (t) =>
    Object.hasOwn(products, t)
      ? 1.2
      : !freq.has(t)
        ? 0.42
        : Math.min(3.5, 1 + Math.log((index.length + 1) / (1 + freq.get(t))));
  return function ask(question) {
    const block = policy(question);
    if (block) return refuse(block);
    const clean = normalize(question);
    const travel = travelIntent(clean);
    if (travel) {
      const chosen = [byId.get(travel)];
      if (/\bcliq\b/.test(clean)) chosen.push(byId.get('cliq-currency'));
      return chosen.every(Boolean) ? response(chosen) : refuse();
    }
    const example = examples.get(clean);
    if (example) return response([example], [{ id: example.id, score: 1 }]);
    const q = tokens(question);
    if (q.includes('lost') && q.includes('cliq') && !q.includes('wallet')) q.push('missing');
    const scopes = new Set(q.filter((t) => Object.hasOwn(products, t)));
    if (
      q.includes('cliq') &&
      q.includes('register') &&
      q.some((t) => ['receive', 'recipient'].includes(t))
    )
      q.push('unregistered');
    if (
      q.includes('cliq') &&
      q.includes('receive') &&
      /\b(?:know|tell|verify|check|confirm|notification|alert)\b/.test(clean) &&
      !q.includes('missing')
    )
      q.push('notification');
    if (q.includes('bills') && q.includes('open')) q.push('weekend');
    if (
      q.includes('iban') &&
      /\b(?:why|purpose|errors?|mistakes?)\b/.test(clean) &&
      !q.some((t) => ['name', 'consent', 'length', 'prefix', 'status'].includes(t))
    )
      q.push('stand');
    const general = q.filter((t) => !Object.hasOwn(products, t));
    // A bank or payment alone does not identify a service. Accept distinctive
    // intents (e.g. an erroneous transfer), otherwise ask the user to clarify.
    if (!scopes.size) {
      const payment = q.some((t) => ['transfer', 'money', 'pay', 'recipient'].includes(t));
      const strong =
        q.some((t) => ['qr', 'unbanked'].includes(t)) ||
        (q.includes('alias') &&
          q.some((t) => ['account', 'linked', 'several', 'wrong'].includes(t))) ||
        (payment && q.some((t) => ['wrong', 'missing', 'debited'].includes(t))) ||
        (q.includes('account') && q.includes('debited'));
      if (!strong || general.length < 2 || q.some((t) => ['foreign', 'lost', 'close'].includes(t)))
        return refuse('clarify');
    }
    if (
      scopes.has('iban') &&
      !scopes.has('cliq') &&
      general.includes('transfer') &&
      general.includes('money') &&
      general.every((t) => ['transfer', 'money', 'recipient', 'bank', 'account'].includes(t))
    )
      return refuse('clarify');
    if (
      scopes.has('wallet') &&
      /\b(?:without|no|dont have) (?:a |my )?(?:mobile |phone )?number\b/.test(clean)
    )
      return refuse();
    if (
      scopes.has('wallet') &&
      /\b(?:why|how come)\b/.test(clean) &&
      /\b(?:blocked|locked|suspended|frozen)\b/.test(clean)
    )
      return refuse();
    if (
      scopes.has('cliq') &&
      /\b(?:change|switch|update|modify)\b/.test(clean) &&
      !general.includes('alias')
    )
      return refuse();
    if (
      scopes.size === 2 &&
      /\b(vs|compare|versus|difference|differ|different from|differentiate)\b/.test(clean)
    ) {
      const chosen = [...scopes].map((k) => byId.get(defaults[k]));
      if (chosen.every(Boolean)) return response(chosen);
    }
    if (
      scopes.size === 1 &&
      /\b(?:what (?:is|are) (?:the )?(?:purpose|function|role) of|what (?:kind|type) of service|what (?:exactly )?(?:is|does) (?:the )?(?:jomopay|cliq|efawateercom) (?:do|mean)|what are (?:digital|mobile) wallets)\b/.test(
        clean,
      )
    ) {
      const doc = byId.get(defaults[[...scopes][0]]);
      if (doc) return response([doc]);
    }
    if (
      scopes.has('bills') &&
      scopes.has('wallet') &&
      general.every((t) => ['pay', 'application', 'bank'].includes(t))
    )
      return response([byId.get('bills-app')]);
    if (
      scopes.has('cliq') &&
      scopes.has('wallet') &&
      general.every((t) =>
        [
          'linked',
          'transfer',
          'money',
          'account',
          'bank',
          'receive',
          'applicable',
          'pay',
          'speed',
        ].includes(t),
      )
    ) {
      return response([byId.get('wallet-bank')]);
    }
    if (
      scopes.has('cliq') &&
      !scopes.has('wallet') &&
      general.includes('transfer') &&
      general.every((t) =>
        ['transfer', 'pay', 'money', 'bank', 'account', 'steps', 'process', 'make', 'via'].includes(
          t,
        ),
      )
    )
      return response([byId.get('cliq-send')]);
    if (scopes.size === 1 && general.includes('foreign') && !scopes.has('cliq')) return refuse();
    if (
      scopes.size === 1 &&
      scopes.has('wallet') &&
      /\b(?:what does it do|what is it|what does that mean)\b/.test(clean)
    )
      return response([byId.get('wallet-overview')]);
    if (!general.length) {
      const doc = byId.get(defaults[[...scopes][0]]);
      if (scopes.size !== 1 || !doc) return refuse('clarify');
      return response([doc]);
    }
    const weights = q.map(weight),
      total = weights.reduce((a, b) => a + b, 0);
    const cache = new Map();
    const affinities = (t) => {
      if (!cache.has(t))
        cache.set(
          t,
          q.map((w) => similarity(w, t)),
        );
      return cache.get(t);
    };
    const match = (line) => q.map((_, i) => Math.max(0, ...line.map((t) => affinities(t)[i])));
    const cover = (ms) => ms.reduce((s, x, i) => s + weights[i] * x, 0) / total;
    const hits = index
      .map(({ doc, lines, all, focus }) => {
        // Rank intent-sized phrases first. A long note must not win just for being long.
        const best = Math.max(
          ...lines.map((line) => {
            const ms = match(line);
            const recall = cover(ms);
            const precision = Math.min(1, ms.reduce((a, b) => a + b, 0) / (line.length || 1));
            return recall * (0.69 + 0.31 * precision);
          }),
        );
        const aggregate = match(all);
        const coverage = cover(aggregate);
        const intent = q.some((t, i) => !Object.hasOwn(products, t) && aggregate[i] >= 0.55);
        const penalty = scopes.size && !scopes.has(doc.topic) ? 0.42 : 0;
        const signals = general.filter((t) => focus.includes(t));
        const narrow = signals.filter(
          (t) =>
            ![
              'register',
              'transfer',
              'bank',
              'wallet',
              'bills',
              'application',
              'provider',
              'part',
              'number',
              'several',
              'pay',
            ].includes(t),
        );
        const bonus = Math.min(0.35, signals.length * 0.15 + (narrow.length ? 0.15 : 0));
        const score = 0.78 * best + 0.22 * coverage - penalty + bonus;
        return { doc, score, coverage, intent, signals };
      })
      .sort((a, b) => b.score - a.score);
    const [first, next] = hits;
    if (!scopes.size && !first?.signals.length) return refuse('clarify');
    if (
      !first ||
      !first.intent ||
      (scopes.size && !scopes.has(first.doc.topic)) ||
      first.score < 0.49 ||
      (first.coverage < 0.51 && (!first.signals.length || first.coverage < 0.33))
    )
      return refuse();
    if (next && first.score - next.score < 0.046 && first.score < 1.02) return refuse('clarify');
    return response(
      [first.doc],
      hits.slice(0, 3).map(({ doc, score }) => ({ id: doc.id, score: +score.toFixed(3) })),
    );
  };
}
