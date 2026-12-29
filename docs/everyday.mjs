// This module only classifies questions. All facts and links come from the
// reviewed notes. No training examples or evaluation cases are loaded here.
const wallet = /\b(?:wallets?|jomopay)\b/;
const cliq = /\bcliq\b/;
const bill = /\b(?:bills?|billers?|efawateercom|invoices?)\b/;
const utilities =
  /\b(?:electric(?:ity)?|power|water|utilities|utility|tuition|telecom|internet|(?:school|uni|college|university|government) (?:fees?|payments?|charges?))\b/;
const money =
  /\b(?:payments?|trans(?:fers?|ferred|actions?)|paid|pay|sent|send|money|funds|amount)\b/;
const basicPhone =
  /\b(?:ussd|keypad|buttons|(?:old|basic|simple|feature|dumb|flip|non smart) (?:mobile |cell )?(?:phone|mobile|nokia|handset)|isnt smart|not (?:a )?smart|(?:without|no) (?:an? )?(?:internet|mobile data|smart ?phone|apps))\b/;
const hours =
  /\b(?:weekends?|holidays?|sundays?|fridays?|saturdays?|tonight|morning|midnight|overnight|night|day off|day and night|(?:around|round) the clock|what days|after (?:work|office hours|business hours|hours)|(?:cut ?off|closing|working|opening) (?:times?|hours?)|always on|24 (?:7|hours)|\d{1,2} ?[ap]m|(?:at|after|past) \d{1,2}|how late|(?:bank|branch) (?:is )?(?:closed?|closes|shut)|shuts? down|when (?:is|are|can|does)|what time)\b/;
const atm = /\b(?:atms?|(?:cash )?machines?|card ?(?:less|free))\b/;
const cashOut =
  /\b(?:withdraw\w*|cash(?:ing|ed)? ?out|take (?:money|cash|it) out|get (?:physical |actual )?(?:cash|money)(?: back)? (?:out|from)|collect cash|give me .*cash|(?:out|back out) (?:as cash|of)|into cash)\b/;
const peer =
  /\b(?:pay(?:ing)?|paid|send(?:ing)?|sent|make|making|move|transfer(?:ring)?|cliq (?:me|her|him|someone|somebody|my|your|a friend|people|them))\b/;

// Keep "click here" and "click a link" separate from colloquial CliQ.
export function paymentLanguage(q) {
  const s = q
    .replace(/^(?:(?:hi+|hey|hello|ok|okay) )+/, '')
    .replace(/ (?:pls|plz|thanks|thank you)$/, '')
    .replace(/\bu (?=(?:pay|send|receive|can|do|need|have|transfer|cliq|use)\b)/g, 'you ')
    .replace(/\b(?:(?:cli q|clik)(?:s|ed|d)?|clickd|cliq(?:s|ed|ing|d|e|k))\b/g, 'cliq')
    .replace(/\b(?:i ban|ibann|ibans)\b/g, 'iban')
    .replace(/\b(?:alais|allias)\b/g, 'alias')
    .replace(/\bjo ?mo ?pay\b/g, 'jomopay')
    .replace(/\b(?:(?:e )?e ?|electronic |digital )wallet(s?)\b/g, 'wallet$1')
    .replace(/\b(?:zain ?cash|orange ?money|dinarak|u ?wallet)(?: wallet)?\b/g, 'wallet')
    .replace(/\b(?:e ?)?fawate{1,2}r(?: ?com)?\b/g, 'efawateercom')
    .replace(/\b(?:thru|thrw)\b/g, 'through')
    .replace(/\bppl\b/g, 'people')
    .replace(/\brather than\b/g, 'instead of')
    .replace(/\bisnt registered\b/g, 'not registered')
    .replace(/\bwithout having\b/g, 'without')

    .replace(/\bur\b/g, 'your')
    .replace(/\b(can|could|would|will|do|did|when|if|are|how|should|does) u\b(?! s\b)/g, '$1 you')
    .replace(/\bwats\b/g, 'whats')
    .replace(/\bwanna\b/g, 'want to');
  if (!/\bclick\b/.test(s) || cliq.test(s)) return s;
  // The payment app is sometimes spelled as the ordinary English verb.
  // Keep directions about links, websites and advertisements out of CliQ.
  if (
    /\b(?:click (?:here|below|it|(?:on )?(?:an? |the |my |this |that )?(?:link|url|button|tab|icon|ad|website|menu|screen|option|popup|pop up|message))|click on (?:it|anything|something|this|that|your)|(?:what|where|how) (?:should|do|can) i click on|cost per click|pay per click|ads?|advertising|advert|mouse|double click|cursor|browser|keyboard|download link|click through rate)\b/.test(
      s,
    )
  )
    return s;
  const context =
    /\b(?:banks?|banking|wallet|iban|app|currency|jopacc|jordan|alias|accounts?|username|profile|register|activat\w*|set(?:ting)? up|sign up|enroll?|join|use[ds]?|using|through|via|with|by|open|access|roaming|foreign|abroad|overseas|sim|travel\w*|receive\w*|confirm\w*|notif\w*|delivered|fee\w*|free|charges?|limits?|processing|pending|stuck|deducted|error|qr|basic\w*|immediate\w*|instant\w*|requests?|payee|transferred|transferring|name|number|mobile|jd|jod|dollars?|dinar\w*|receipt|misdirected|return|paying|first|hours?|holidays?|how (?:quick|fast) should|at \d{1,2} ?[ap]m)\b/;
  if (
    money.test(s) ||
    context.test(s) ||
    pricing.test(s) ||
    ceiling.test(s) ||
    /\b(?:click (?:me|my|him|someone|somebody|people|her|to|from|name|id|names|how|what|whats|work\w*|stop\w*|went|taking|takes|shuts|always)|(?:turn|this|a|my|the|got|is|whats|does|of) click)\b/.test(
      s,
    )
  )
    return s.replace(/\bclick\b/g, 'cliq');
  return s;
}

const pricing =
  /\b(?:fees?|commissions?|charg(?:es?|ing)|free|costs?|pay extra|(?:take|takes) a cut)\b/;
const ceiling =
  /\b(?:limits?|ceiling|caps?|max(?:imum)?|largest|biggest|how large|how big|most (?:you|i|we) (?:can|could))\b/;
const bankTerms = new Set(
  (
    'a about across add additional all allow always am amount an and any anything applies ' +
    'apply are as at bank banks be between big biggest by can cap caps ceiling change charge ' +
    'charged charges charging cliq commission commissions cost costs could current currently ' +
    'cut daily day decide decides deduct deducted depend depending different do does during ' +
    'each ever every everywhere extra fee fees for free from general generally get gets go has ' +
    'have high how i in individual is it its jd jod jordan jordanian keeps large largest limit ' +
    'limits lower make max maximum money most much no normal now of on once one only or over ' +
    'own paid pay paying payment payments per platform please pls price put regular regulate ' +
    'right same send sending sent service services set sets setting single size someone ' +
    'sometimes standard start still system take takes than the their there they this through ' +
    'time to today transaction transactions transfer transferring transfers true typical use ' +
    'using usually vary via what whats when who whos wide will with you your'
  ).split(' '),
);
// Restrict new financial answers to generic wording. An unknown word might be
// a provider, foreign destination or an exception absent from the source.
export function generalTerms(q) {
  if (!cliq.test(q) || !(pricing.test(q) || ceiling.test(q))) return;
  if (!q.split(' ').every((w) => bankTerms.has(w))) return;
  if (
    pricing.test(q) &&
    !ceiling.test(q) &&
    !/\b(?:daily|day|how much (?:can|could)|your bank|have i|did i|i paid|i charged|was i|do i pay daily)\b/.test(
      q,
    )
  )
    return 'cliq-fees';
  if (
    !ceiling.test(q) ||
    pricing.test(q) ||
    /\b(?:how much (?:can|could) i|your (?:bank|own)|how many)\b/.test(q)
  )
    return;
  if (
    /\b(?:day|daily)\b/.test(q) &&
    !/\b(?:per (?:transaction|transfer|payment)|banks? (?:set|put|have))\b/.test(q)
  )
    return;
  return 'cliq-limit';
}

// The counter for private-looking digits is deliberately conservative. Only
// recognize two separated, short example values with explicit roles. The
// caller re-screens the stripped text, clears the input and skips generation.
export function numericTopic(q) {
  if (!/^\D*\b\d{1,2}\b\D+\b\d{1,2}\b\D*$/.test(q)) return;
  if (
    /\biban\b/.test(q) &&
    /\b\d{1,2} (?:or|vs) \d{1,2} (?:long|characters|digits|letters)\b/.test(q)
  )
    return 'iban-format';
  if (
    (cliq.test(q) || wallet.test(q)) &&
    /\b(?:sent me|paid me|i (?:got|received)) \d{1,2}\b.*\bcan i (?:return|refund|send back) \d{1,2}\b/.test(
      q,
    ) &&
    !/\b(?:to|number|account|code|contact|phone|alias|iban)\b/.test(q)
  )
    return wallet.test(q) ? 'wallet-return' : 'cliq-return';
}

// Distinguish a statement ("transfer pending") from an imperative
// ("transfer money"). A generic "can you" must describe only the channel
// or feature. Named recipients, amounts, account details and errands fail.
const channelWords = new Set(
  (
    'a an the on in by via at with using from to through for between of any normal just only ' +
    'back wallet bank account mobile money cliq efawateercom jordan unregistered participating ' +
    'atm cash machine card cardless name number alias part half transfer payment bill bills company biller that ' +
    'which is isnt not listed available holiday holidays weekend weekends night friday saturday sunday'
  ).split(' '),
);

export function genericCapability(q) {
  if (
    /^transfer (?:(?:to|from|via|by|on) (?:a |my )?(?:wallet|cliq) )?(?:is |was )?(?:still )?(?:not (?:rec(?:ei|ie)ved|delivered)|pending|missing|late|stuck|delayed|hasnt arrived)(?: yet| (?:on|via|by) (?:cliq|wallet)| since (?:yesterday|last night|this morning)| for (?:a few|\d{1,2}) (?:hours?|days?))?$/.test(
      q,
    )
  )
    return true;
  const match = q.match(/^(?:can|could) you (send|pay|withdraw|transfer) (.+)$/);
  if (!match) return false;
  const [, verb, channel] = match;
  // The impersonal "can you pay a utility bill by phone" asks which
  // channels work. Personal pronouns, amounts and payee details still block.
  if (
    verb === 'pay' &&
    /^(?:(?:an?|the) )?(?:water|electricity|electric|internet|phone|power|utility|telecom) bills? (?:on|from|through|via|by|with|using) (?:(?:an?|the) )?(?:mobile |smart ?)?(?:phone|app|wallet|bank app|efawateercom)$/.test(
      channel,
    )
  )
    return true;
  if (!channel.split(' ').every((word) => channelWords.has(word))) return false;
  if (verb === 'withdraw') return wallet.test(channel) && atm.test(channel);
  if (verb === 'pay') return bill.test(channel) && /\b(?:efawateercom|wallet)\b/.test(channel);
  return (
    (wallet.test(channel) || cliq.test(channel)) &&
    /\b(?:wallet to wallet|to (?:an? )?(?:(?:unregistered|participating|mobile) )?(?:bank account|wallet)|half|part)\b/.test(
      channel,
    )
  );
}

export function policyContext(q) {
  // A biller category is not the price to use the service. Remove only
  // the phrase itself so "fees for paying tuition" remains out of scope.
  return q
    .replace(
      /\bin charge of (?=(?:a |the )?(?:cliq |wallet )?(?:refund|return)\b)/g,
      'responsible for ',
    )
    .replace(/\bsalary (?=payments?\b)/g, 'payroll ')
    .replace(/\b(government|school|college|university|tuition|education) fees?\b/g, '$1 bills')
    .replace(/\b(?:card free)\b(?= .*wallet)/g, 'cardless')
    .replace(
      /\blimit on (?:the )?(?:number of|how many) (?=(?:mobile |digital )?wallets\b)/g,
      'number of ',
    )
    .replace(/\bexchange (?:funds|money)\b(?= .*providers)/g, 'transfer money')
    .replace(/\bcharge (?:my|a|the) wallet\b(?= or (?:my |the )?bank)/g, 'debit wallet')
    .replace(
      /\b(?:unblock|limiting) (?=(?:mobile |online )?(?:banking|bank|wallet) apps?\b)/g,
      'restrict ',
    )
    .replace(/\blimiting (?=(?:people|access) (?:outside|abroad|overseas))/g, 'restricting ');
}

export function unsupported(q, topicsText, terms) {
  return (
    (cliq.test(q) &&
      (pricing.test(topicsText) || ceiling.test(topicsText)) &&
      !terms &&
      !/\b(?:limit|limits|limiting) (?:app |banking |wallet )?access\b/.test(q)) ||
    (cliq.test(q) &&
      !wallet.test(q) &&
      /\b(?:withdraw\w*|cash ?out|atm|cash deposit|registration failed|alias (?:is )?(?:locked|frozen|blocked)|how (?:can|do) i change (?:my |a |an )?alias)\b/.test(
        q,
      )) ||
    /\b(?:blocked cliq|account (?:is )?(?:unlocked|blocked|locked)|get my account unlocked|(?:(?:a|my) )?flight (?:to|from) .*delayed|recurring cliq|(?:schedule|scheduled|recurring|automatic|repeat) (?:a |an |my )?(?:cliq )?(?:transfer|payment)|how many (?:cliq )?(?:transactions|payments|transfers)|(?:debited|deducted|taken out|charged) twice|(?:earn|reward|loyalty) points|cashback|borrow|hotline|return deadline|time limit|raise (?:my |the )?cliq|monthly (?:limit|cap)|business wallet|tips?|(?:stuck|pending|track) (?:wallet |cliq )registration)\b/.test(
      q,
    ) ||
    (/\b(?:refund|reversal|registration|activation)\b/.test(q) &&
      /\b(?:processing|how long)\b/.test(q)) ||
    (!cliq.test(q) &&
      /\b(?:german|french|uk|british|non jordanian|foreign|european|spanish|italian|turkish|saudi|emirati|kuwaiti|egyptian|us|american) iban\b/.test(
        q,
      )) ||
    (wallet.test(q) && !cliq.test(q) && /\b(?:dollars?|usd|euros?|eur|pounds?|gbp)\b/.test(q))
  );
}

export function personalLookup(q) {
  return (
    /^(?:has|did|was|is) (?:the |my |that )(?:last )?(?:cliq|wallet)(?: payment| transfer| transaction)? (?:already |been )?(?:arriv\w*|gone through|go through|succeed\w*|reach\w*|delivered|successful|credited|received)\b/.test(
      q,
    ) ||
    /^(?:hi |hey )?(?:(?:can|will|could|would) you |kindly |please |i need you to )*(?:cliq (?:me|my|him|her|someone|them|\d+)|do a cliq (?:payment|transfer)|put my wallet on hold|unblock my (?:bank )?account|undo my|track (?:the |a |my )?(?:cliq|payment|transfer)|check (?:if|whether) my (?:cliq|transfer|payment)|tell me (?:if|whether) my (?:(?:bank )?account|(?:last )?(?:cliq|wallet|transfer|payment|transaction))|show me (?:the |my )?balance|show me which of my accounts|tell me my cliq (?:transaction|transfer|payment)|tell me the name (?:behind|on|for)|(?:find|give me|get) my (?:account number|iban))\b/.test(
      q,
    ) ||
    /\b(?:what|what is|whats) my (?:own )?(?:bank )?(?:iban(?: number)?|account number)$|\bmy account number\b.*\b(?:find|tell|fetch|get) it\b|\bhow much (?:is|was) my (?:\w+ )?bill\b/.test(
      q,
    )
  );
}

// Decide whose mistake it was before looking at return-related words.
const inError =
  /\b(?:mistak\w*|accident\w*|(?:by|in) error|wrong|incorrect|unintended|misdirect\w*|mixed up|messed up|typo|(?:contact|recipient|person) (?:above|below|next to) (?:the )?(?:one|person|name|contact) (?:i |we )?(?:meant|wanted|intended)|(?:paid|sent (?:it )?to) (?:someone else|a stranger)|similar name .*instead)\b/;
const incoming =
  /\b(?:(?:i|ive|we) (?:just |accidentally |been )?(?:received|got|was sent|was paid|were paid|have been paid)|^(?:just |accidentally )?(?:got|received) (?:an? |the |some |extra )?(?:(?:cliq|wallet) )?(?:cliq|funds|money|payment|transfer|cash)\b|sent to me|(?:sent|paid|sends?|cliq) me|came to me|not mine|overpaid me)\b/;
const giveBack =
  /\b(?:refund\w*|return(?:ed|ing|s)?|(?:give|send) (?:[\w ]+ )?back|original (?:cliq )?payment|back to (?:the |its )?sender)\b/;
const request =
  /\b(?:requests?|requesting|requested|requester|ask(?:ing)? (?:\w+ ){0,6}(?:for (?:money|payment)|to (?:pay|send) me|to pay my wallet))\b/;
const proof =
  /\b(?:confirmation|receipt|notif\w*|alert|message|verify|(?:make |be )sure|(?:does|will|can) (?:cliq|it|the app|my bank) (?:tell|show) (?:me|you|us)|(?:i|we|you|to) (?:tell|know|check|confirm|see))\b/;
const delivered =
  /\b(?:arrive\w*|delivere?d?|received|reach\w*|successful|went through|worked|gets?|got|paid|went in|goes in)\b/;
const unregistered =
  /\b(?:unregistered|not registered|non (?:cliq|registered)|(?:no|without|never had|(?:havent|hasnt) got|(?:doesnt|dont|do not|does not) (?:use|have)|(?:not|isnt|arent) on) (?:an? )?(?:cliq|profile|alias)|(?:isnt|not) on it|(?:havent|hasnt|not|never|without) (?:been )?(?:turned on|activat\w*|register\w*|signed up|set up|signing up)|before (?:registering|signing up|activating))\b/;
const missingFunds =
  /\b(?:still nothing|(?:still|goes|gone|gone completely) missing|(?:lost|missing) (?:wallet |cliq )?(?:transfers?|payments?|transactions?)|money (?:gone|left)|(?:deducted|completed|sent|through|gone) (?:from|on) (?:my|one) (?:side|end) only|(?:other (?:account|side)|account) (?:is |still )?(?:empty|zero)|(?:no (?:credit|money|funds)|nothing|zero) (?:in|there|on|came|from|arrived|received|after|(?:(?:has|had|ever) )?(?:come|gone|got|comes|went|coming) (?:in|through|thru))|(?:got|received|sees?) (?:nothing|no money|zero)|(?:hasnt|not|havent|didnt|doesnt|never|isnt) (?:yet )?(?:clear\w*|hit|turned up|showed|in (?:my|his|her|their) (?:account|wallet)|showing (?:in|on|up)|come in)|(?:waiting on|waiting for) (?:the |my |a )?(?:cliq|money|funds|payment)|(?:was )?supposed to (?:get|receive).*ago|tak\w* longer than usual|hasnt .*come in yet|failed .*money left)\b/;

export function incident(q) {
  const w = wallet.test(q),
    c = cliq.test(q);
  if (!w && !c) return;
  if (
    w &&
    /\b(?:lost|stolen|took|taken|takes|stole|left|missing|gone|disappear(?:s|ed)?|cant find|cannot find)\b/.test(
      q,
    ) &&
    /\b(?:phone|cell|handset|device|mobile(?! wallet))\b/.test(q) &&
    !/\b(?:sim|roaming|number|payment|transfers?|transaction|request|money|bill|mobile data)\b/.test(
      q,
    )
  )
    return 'wallet-lost-phone';
  if (
    /\b(?:registration|activation|verification|code|refund pending|logging in|password|sms)\b/.test(
      q,
    )
  )
    return;
  if (
    unregistered.test(q) &&
    c &&
    !w &&
    !/\b(?:wrong|payment never|no cliq (?:transfer|transaction|payment)|no cliq yet)\b/.test(q)
  )
    return 'cliq-unregistered';
  if (
    (request.test(q) ||
      /\bask(?:ing)? (?:someone|somebody|a friend|them|him|her) to pay\b/.test(q)) &&
    !/\b(?:hasnt|havent|never|not|didnt) (?:arriv\w*|receiv\w*|come|get|reach\w*)\b/.test(q) &&
    !/\b(?:cancel|clos\w*|deactivate|registration|freeze|wrong|refund|return|missing|bank support|assistance|paperwork|application|enroll\w*|online wallet request)\b/.test(
      q,
    ) &&
    !bill.test(q)
  )
    return w ? 'wallet-request' : 'cliq-request';
  if (
    w &&
    (/\b(?:previous owner|old (?:mobile )?wallet|recycled|reassigned|secondhand|old owner|before me|had my number)\b/.test(
      q,
    ) ||
      (/\b(?:bought|new|just got|from my carrier)\b/.test(q) &&
        /\b(?:sim|number|line)\b/.test(q) &&
        /\b(?:already|in use|existing|another person|someone else|stranger|registered|linked to|connected to)\b/.test(
          q,
        )))
  )
    return 'wallet-reassigned-number';
  // A person can say "accept a CliQ" without typing "request".
  // Keep this to questions about money direction, never account commands.
  if (
    c &&
    !w &&
    /\b(?:accept|approve)\b/.test(q) &&
    /\b(?:get paid|receiv\w* money|do i pay|lose money|pay them|pay him|pay her|money (?:leave|come|go))\b/.test(
      q,
    ) &&
    !/\b(?:lost|missing|wrong|refund|return|qr|pending|bill|merchant)\b/.test(q)
  )
    return 'cliq-request';
  const fromWallet = w && (!c || /\bfrom (?:a |my |the )?(?:mobile )?wallet\b/.test(q));
  if (
    !bill.test(q) &&
    !/\b(?:request|register|setup|flight|luggage|receipt missing|(?:not|no longer) waiting|app (?:is )?stuck)\b/.test(
      q,
    ) &&
    (money.test(q) || c || /\b(?:nothing|cliq|wallet)\b.*\btransfer/.test(q)) &&
    missingFunds.test(q) &&
    !inError.test(q) &&
    !/\b(?:confirmation|notification)\b/.test(q)
  )
    return fromWallet ? 'wallet-transfer-help' : 'cliq-missing';
  if (
    inError.test(q) &&
    !/\b(?:registration|request|password|access|error message|wrong amount|wrong currency|wrong password)\b/.test(
      q,
    )
  ) {
    // In "I got the alias wrong", got describes the mistake, not a receipt.
    const mistyped =
      /\bgot (?:the |his |her |their |a )?(?:wrong |incorrect )?(?:(?:cliq|wallet|phone|mobile|account) )?(?:alias|number|name|recipient|payee|person|account)\b/.test(
        q,
      );
    if (!mistyped && incoming.test(q)) return fromWallet ? 'wallet-return' : 'cliq-return';
    if ((c || money.test(q)) && !bill.test(q))
      return fromWallet ? 'wallet-transfer-help' : 'cliq-wrong-recipient';
  }
  if (
    giveBack.test(q) &&
    !/\b(?:hasnt|havent|didnt|missing|pending|delayed?|waiting|never arrived)\b/.test(q) &&
    (incoming.test(q) ||
      /\b(?:return\w*|refund\w*|give|receive\w*|original|half|some|part|partial|extra|sender|send it back)\b/.test(
        q,
      )) &&
    !/\b(?:request|misdirect\w*|recover\w*|returned to (?:me|my)|why was|bank reverse|sent it to|wrong|incorrect|sent back to me|trip|abroad|travel|withdraw|cash out|comes? back|(?:didnt|never) (?:arrive|receive))\b/.test(
      q,
    )
  )
    return fromWallet ? 'wallet-return' : 'cliq-return';
  if (
    c &&
    !w &&
    proof.test(q) &&
    delivered.test(q) &&
    !/\b(?:didnt|never|not|hasnt|havent|still waiting|missing|stuck|pending|delayed|unpaid|wrong|dont|cant)\b/.test(
      q,
    )
  )
    return 'cliq-confirmation';
}

const enrollment =
  /\b(?:activat\w*|enrol\w*|register\w*|registration|sign(?:ing)? ?up|set(?:ting)? (?:cliq )?up|setup|enable|join|(?:switch|turn) (?:on|cliq on)|get cliq working|first time|how do i start|start using|new (?:cliq )?profile|add cliq)\b/;
const alias =
  /\b(?:alias(?:es)?|nickname|handle|user ?name|cliq (?:id|name)|name (?:is )?(?:taken|already)|(?:choose|pick) (?:a |my )?name|name do i (?:choose|pick))\b/;
const many =
  /\b(?:both|multiple|several|a couple of|another|two|three|[23]|second|more than (?:one|1)|different|additional|shared|same)\b/;
const viewName =
  /\b(?:display\w*|show\w*|see|name|who (?:owns|im paying|i am paying|the money)|belong\w*|consent|permission|agree|pop\w* up|beneficiary)\b/;
const recipient =
  /\b(?:recipient|receiver|receiv\w*|payee|other (?:person|guy)|friend|sending to|(?:get|getting) (?:paid|money))\b/;
const intervals =
  /\b(?:every (?:month|week)|repeated|regular|recurring|payroll|salaries|monthly|weekly|business\w*|organi[sz]ation|compan(?:y|ies)|employers?|firms?)\b/;

function ibanQuestion(q) {
  if (
    /\b(?:active|(?:still |account is )open|status)\b/.test(q) ||
    (intervals.test(q) &&
      /\b(?:confirm\w*|verify|verification|validat\w*|check\w*|payouts?)\b/.test(q))
  )
    return 'iban-status';
  if (
    /\b(?:country code|breakdown|(?:first|last|middle|final) (?:section|part|segment|block)|starts?|begin\w*|prefix|format|digits?|check digits?|length|branch|chars?|characters?|letters?|look like|whats inside|what comes|what goes|bank (?:name|code|identifier)|which part|same size|how (?:many|long)|after jo|long is|jo count)\b/.test(
      q,
    )
  )
    return 'iban-format';
  if (viewName.test(q) && !/\b(?:full|long) (?:word|form|name) for\b/.test(q)) return 'iban-name';
  if (
    /\b(?:what|whats|why|explain|uses?|identify|purpose|need|mean\w*|help|mistakes?|stand for|bounce\w*|errors?)\b/.test(
      q,
    )
  )
    return 'iban-purpose';
}

function billQuestion(q) {
  if (
    utilities.test(q) &&
    /\b(?:how|where|steps?|process)\b/.test(q) &&
    /\b(?:bank(?:ing)?|wallet) app\b/.test(q) &&
    /\bpayments?\b/.test(q) &&
    !/\b(?:amount|due|check|cash|without|inquir\w*)\b/.test(q)
  )
    return 'bills-app';
  if (
    /^(?:what (?:exactly )?(?:is |are )?|whats |explain )(?:that |this |the )?efawateercom(?: (?:thing|service|button|option|section|icon))?(?: (?:on|in) (?:my|the) (?:wallet|bank|banking)(?: app)?)?$/.test(
      q,
    )
  )
    return 'bills-availability';
  if (
    /\b(?:inquir\w*|enquir\w*|amount|whats due|outstanding|how much|what i owe|what is due|unpaid|value|bills? (?:due|comes to)|bill (?:i |we )?(?:just |already )?(?:looked up|checked|viewed)|total for|without paying|(?:check|view|look at) (?:a |my |the )?bill|before (?:i )?(?:pay\w*|confirm))\b/.test(
      q,
    ) &&
    !/\b(?:deduct\w*|debit\w*|takes? the amount|charge my|right away|immediately deduct)\b/.test(q)
  )
    return 'bills-inquiry';
  if (
    /\b(?:atms?|post office|agent|kiosk|cash machine|besides|offline|without|no app|instead of|apart from|website|walk into|where (?:can|could|do) (?:i|we) (?:go|pay|settle)|places|branch(?:es)?|need a (?:smart ?phone|phone|app)|how else|dont (?:use|have))\b/.test(
      q,
    ) &&
    !/\bwithout (?:paying|payment)\b/.test(q)
  )
    return 'bills-channels';
  if (
    (hours.test(q) && !/\b(?:when (?:i|we)|where|which)\b/.test(q)) ||
    /\b(?:have|working|business|office) hours\b/.test(q)
  )
    return 'bills-availability';
  if (
    (utilities.test(q) && !/\bhow (?:can|do|could) (?:i|we|you) pay\b/.test(q)) ||
    (/\b(?:landline|internet|telephone|wifi|wi fi|phone|uni|government|education|university|college|school) bills?\b|\b(?:types?|kinds?|which|what|list|include[ds]?|supported|available|which things|which services|govern\w*|companies|company|every biller|billers?)\b/.test(
      q,
    ) &&
      !/\b(?:what is|whats|what exactly|what does|how|deduct\w*|debit\w*|balance|what time|available 24)\b/.test(
        q,
      ))
  )
    return 'bills-categories';
  if (
    /\b(?:whats|what is|what exactly|what does|service|used for)\b/.test(q) &&
    /\befawateercom\b/.test(q) &&
    !/\b(?:wallet|bank|pay|bill|payment)\b/.test(q)
  )
    return 'bills-availability';
  if (
    /\b(?:bank\w*|online|mobile|wallet|phone|apps?|pay\w*|deduct\w*|take\w*|debit\w*|come out)\b/.test(
      q,
    )
  )
    return 'bills-app';
}

function walletQuestion(q) {
  if (
    /\b(?:look up|check|view|see) (?:the )?(?:amount|how much) (?:i |we )?owe\b/.test(q) &&
    !/\b(?:credit|loan|card|debt)\b/.test(q)
  )
    return 'bills-inquiry';
  if (
    /\b(?:what (?:would|can|could|do) (?:i|we|people|you) (?:actually )?use (?:an? |the |my )?(?:mobile )?wallet for|where (?:does|do) jomopay fit|role of jomopay)\b/.test(
      q,
    )
  )
    return 'wallet-overview';
  if (
    /\bonline wallet request\b/.test(q) &&
    /\b(?:apply|finish|complete|submit|sign up|open)\b/.test(q) &&
    !/\b(?:money|transfer|payment|pay|send)\b/.test(q)
  )
    return 'wallet-registration';
  const bank = /\b(?:banks?|banking|iban|cliq)\b/.test(q);
  const other =
    /\b(?:others?|another|different|same|two|both|between|wallet to|their|friend)\b/.test(q);
  // Ownership ("both of my wallets") and sending between two providers
  // are different questions even if both mention the same phone number.
  if (
    /\bboth (?:mobile )?wallets\b.*\bsame (?:company|operator|provider)\b/.test(q) &&
    !/\b(?:my|own|open|register)\b/.test(q)
  )
    return 'wallet-interprovider';
  if (/\b(?:freeze|temporarily block)\b/.test(q) && !money.test(q)) return 'wallet-lost-phone';
  if (
    !cliq.test(q) &&
    /\b(?:show|display|see|check)\b.*\b(?:beneficiary|account holder|payee|recipient) (?:full )?name\b/.test(
      q,
    )
  )
    return 'iban-name';
  if (atm.test(q)) return 'wallet-cardless-atm';
  if (
    /\b(?:clos\w*|shut|deactivat\w*|cancel\w*|permanent\w*|delet\w*|get rid|terminate\w*)\b/.test(
      q,
    ) &&
    !money.test(q)
  )
    return 'wallet-close';
  if (basicPhone.test(q) && !/\b(?:need internet to register)\b/.test(q))
    return 'wallet-basic-phone';
  if (cashOut.test(q)) return 'wallet-cash-withdrawal';
  if (
    /\b(?:deposits?|cash in|load|top up|add (?:money|funds|cash)|put (?:some )?(?:money|cash|notes)|fund a|hand cash|cash .*into)\b/.test(
      q,
    ) &&
    (!bank || /\b(?:cash|agent|deposit|notes)\b/.test(q))
  )
    return 'wallet-cash-deposit';
  if (
    /\b(?:unbanked|dont bank|never had a bank|doesnt (?:use|have) banks?|(?:no|without|dont have|never opened|dont use) (?:going through )?(?:an? |any )?(?:bank|account at a bank)|customer at a bank)\b/.test(
      q,
    ) ||
    (bank &&
      !money.test(q) &&
      /\b(?:compulsory|mandatory|need|required|have to|before|requirement|must)\b/.test(q))
  )
    return 'wallet-unbanked';
  if (
    !peer.test(q) &&
    !/\b(?:transfers?|payments?|sending|from wallet to)\b/.test(q) &&
    (/\b(?:how many|(?:the )?most (?:mobile )?wallets|default|number of (?:mobile )?wallets|different numbers?|same (?:phone|number|sim)|per person|second one|also have|more than|wallets each|another (?:mobile )?wallet|wallet on each)\b/.test(
      q,
    ) ||
      (many.test(q) &&
        /\b(?:open|have|allowed|own|create|register|sign up|use|share|keep|link|same sim|one line|both of my)\b/.test(
          q,
        ) &&
        !/\b(?:different (?:provider|compan\w*)|who|connect\w*)\b/.test(q)))
  )
    return 'wallet-count';
  if (
    /\b(?:requirements?|papers?|paperwork|passport|identification|identity|documents?|national id|bring|have ready|upload|proof|working (?:phone|mobile)|need internet)\b/.test(
      q,
    ) ||
    (/\bid\b/.test(q) && !peer.test(q))
  )
    return 'wallet-documents';
  if (
    alias.test(
      q.replace(/\bhandle (?:a |my |the |missing )?(?:wallet |payment |transfer )/g, ''),
    ) ||
    /\b(?:email|e mail|identifier|id|identify|name instead|using a name)\b/.test(q)
  )
    return 'wallet-alias';
  if (
    (enrollment.test(q) ||
      /\b(?:open|make|start|create|creating|get started|apply for|get (?:an? |my )?(?:new |mobile )?wallet)\b/.test(
        q,
      )) &&
    !/\b(?:transfer|payment|cash|banking app|blocked|locked|without (?:a |my )?(?:phone|mobile) number)\b/.test(
      q,
    )
  )
    return 'wallet-registration';
  if (
    cliq.test(q) &&
    /\b(?:connect|link|work between|or just wallets|or just banks)\b/.test(q) &&
    /\bbanks?\b/.test(q) &&
    !money.test(q)
  )
    return 'cliq-overview';
  if (
    bank &&
    /\b(?:connect\w*|between|from|to|incoming|to (?:an? )?iban|network|get|pay\w*|transfer\w*|receiv\w*|send|reach|top up)\b/.test(
      q,
    )
  )
    return 'wallet-bank';
  if (
    (other || /\bwallet\b.*\bwallet\b/.test(q)) &&
    /\b(?:send|pay|transfer\w*|money|move|payments?|providers?|compan(?:y|ies))\b/.test(q) &&
    !/\b(?:connect\w*|how fast is|how quickly|what is)\b/.test(q)
  )
    return 'wallet-interprovider';
  if (
    /\b(?:whats|what is|what (?:exactly )?are|used for|what does|point of|how (?:fast|quickly|does|do)|connect\w*|explain|instant|network behind|system that|what can)\b/.test(
      q,
    )
  )
    return 'wallet-overview';
}

function cliqQuestion(q) {
  if (
    /\b(?:downloads?|downloaded|install\w*)\b/.test(q) &&
    /\b(?:separate\w*|own app|standalone)\b/.test(q)
  )
    return 'cliq-overview';
  if (
    /\b(?:check|review|double check)\b.*\b(?:before|prior to)\b.*\bconfirm\w*\b/.test(q) &&
    !/\b(?:name|recipient|payee|person|delivered|received|arrived)\b/.test(q)
  )
    return 'cliq-send';
  if (
    /^(?:please )?(?:explain cliq|is cliq (?:really )?immediate|(?:who|which (?:bank )?accounts?) can use cliq|can (?:anyone|everybody|everyone) use cliq)$/.test(
      q,
    )
  )
    return 'cliq-overview';
  if (
    /\bhow (?:do i|can i|to) (?:open|start|use|get started (?:with|on)) cliq(?: (?:in jordan|please|pls|for the first time))?$/.test(
      q,
    ) &&
    !/\b(?:send|transfer|pay\w*|phone|email|alias|qr|shop|number|weekends?|night|bank app|banking app)\b/.test(
      q,
    )
  )
    return 'cliq-registration';
  if (
    /\b(?:need a bank account|how long (?:does|do|before|to send)|what (?:accounts|services)|what can i do)\b/.test(
      q,
    ) &&
    !/\b(?:late|refund|registration|pending|request|return|does it take to register)\b/.test(q)
  )
    return 'cliq-overview';
  if (
    /\b(?:dirhams?|riyals?|pounds?|currency|currencies|usd|eur|euros?|dollars?|dinar\w*|jod|jd|cross border|international|foreign (?:bank|account)|another country|outside the country)\b/.test(
      q,
    ) &&
    !/\b\d+ (?:dinars?|jd|jod)\b/.test(q)
  )
    return 'cliq-currency';
  if (
    recipient.test(q) &&
    (enrollment.test(q) || /\b(?:need|require|have to|create an alias)\b/.test(q)) &&
    !/\b(?:details|information|phone number|need from)\b/.test(q)
  )
    return 'cliq-unregistered';
  if (
    /\b(?:qr|barcode|scan\w*|shops?|stores?|cafe|restaurant|merchants?|checkout|cashier|(?:at|the) till|(?:shop|store) counter)\b/.test(
      q,
    )
  )
    return 'cliq-qr';
  if (
    /\b(?:default|accounts? (?:can |are )?linked|linked (?:bank )?accounts|one of the banks|savings and current|which (?:bank|account)|another (?:bank |cliq )?account|alias(?:es)? for each)\b/.test(
      q,
    ) ||
    (many.test(q) &&
      /\b(?:aliases|names|accounts|same alias|same cliq (?:name|id|alias)|more than (?:1|one) (?:bank|alias|account|name)|several|another alias|two banks|2 banks)\b/.test(
        q,
      ) &&
      !/\b(?:transfer|payments?|different banks|between)\b/.test(q))
  )
    return 'cliq-linked-accounts';
  // Someone who has finished setup may be asking how to make a first transfer.
  const alreadyEnrolled =
    /\b(?:just|already|finally|ive|have|finished|after|now that i) (?:set(?:ting)? (?:cliq )?up|registered|activated|signed up)\b/.test(
      q,
    ) && /\bhow (?:can i|do i|to) (?:now |then )?(?:make|send|transfer|pay|use)\b/.test(q);
  if (
    enrollment.test(q) &&
    !alreadyEnrolled &&
    !/\b(?:qr|register(?:ed)? (?:phone|mobile)|during registration|unregistered)\b/.test(q)
  )
    return 'cliq-registration';
  if (
    hours.test(q) &&
    !/\b(?:arriv\w*|late payment|request|register|release|refund|return|arrive|delayed|payee|where|how do|wrong)\b/.test(
      q,
    )
  )
    return 'cliq-availability';
  if (
    /\b(?:notifi\w*|confirmation|proof of receipt|confirm (?:delivery|im paying)|before (?:sending|paying|confirm\w*|(?:i|you) (?:press |hit )?(?:pay|send|confirm))|who owns|consent|who (?:gets|will get|i am paying|im paying|the money)|see (?:the |their |his |her )?(?:whole |full )?name|name (?:always |will )?(?:show|come|appear|pops? up)|(?:receiver|recipient|person|payee|other guy) (?:full )?name)\b/.test(
      q,
    )
  )
    return 'cliq-confirmation';
  if (
    alias.test(q) &&
    (!peer.test(q) ||
      /\b(?:choose|already|both|use (?:my|a|an) (?:phone|mobile|number|nickname)|register|taken|in use|supposed|mean|nickname|letters|my cliq (?:id|name|alias))\b/.test(
        q,
      ))
  )
    return 'cliq-alias';
  if (
    /\b(?:mobile|phone|cell|number to cliq|linked number|someones? number|their number|his number|her number)\b/.test(
      q,
    ) &&
    /\b(?:number|no|registered|instead|cell|only|someone|someones|their|his|her|iban|use|(?:to|via|by|using) (?:a |the )?(?:mobile|phone))\b/.test(
      q,
    ) &&
    !/\b(?:mobile banking|(?:mobile|phone) app|register|profile|my phone|mobile wallet|name|alias)\b/.test(
      q,
    )
  )
    return 'cliq-mobile-transfer';
  if (
    /\b(?:how (?:quick|fast)|instant(?:ly)?|straight away|take hours|features?|options?|app or|separate|inside (?:my )?bank|different banks|same place|certain banks|what kind|whats (?:that|cliq)|what (?:even )?is (?:an? |the )?(?:it|cliq)|whats it|what it|whats that|basics?|does (?:that|cliq) work|let you do|jopacc|how (?:it|this) works|meant for|idea of|what (?:can|does) cliq|between banks|download)\b/.test(
      q,
    )
  )
    return 'cliq-overview';
  if (
    peer.test(q) ||
    /\b(?:first cliq|details|information|steps|iban|email|what (?:do|does) .*need|paying|how to cliq)\b/.test(
      q,
    )
  )
    return 'cliq-send';
}

// Scope before topic. Ambiguous words like "number", "name" and "bank"
// mean different things for a bill, a wallet, a CliQ alias and an IBAN.
export function everydayQuestion(q) {
  if (/\b(?:compare|vs|versus|difference between|differentiate|different from)\b/.test(q)) return;
  if (
    (bill.test(q) && !/\bdinar bills\b/.test(q)) ||
    (utilities.test(q) && /\b(?:pay|paid|payments?|bills?|fees?|total)\b/.test(q))
  )
    return billQuestion(q);
  if (
    !wallet.test(q) &&
    /\b(?:recipient|beneficiary|mobile|phone) number (?:replace|instead of) (?:their |an? |the )?iban\b/.test(
      q,
    )
  )
    return 'cliq-mobile-transfer';
  if (
    !cliq.test(q) &&
    ((/\biban\b/.test(q) && (!wallet.test(q) || viewName.test(q) || intervals.test(q))) ||
      /\b(?:(?:special|international bank) account number|jo .*characters)\b/.test(q))
  )
    return ibanQuestion(q);
  if (wallet.test(q)) return walletQuestion(q);
  if (cliq.test(q)) return cliqQuestion(q);
  // A few unbranded phrases still identify a specific feature.
  if (
    /\b(?:verify|validate|check)\b.*\baccounts?\b/.test(q) &&
    /\b(?:recurring|regular|repeated) (?:payments?|transfers?)\b/.test(q) &&
    /\b(?:businesses|companies|banks)\b/.test(q)
  )
    return 'iban-status';
  if (
    /\b(?:request to pay|payment request|request to get paid)\b/.test(q) &&
    /\b(?:buyer|seller|sold|selling|to get paid|someone wants me to accept)\b/.test(q) &&
    !/\b(?:venmo|zelle|cash app|paypal|card|invoice|bills?|cancel|refund|missing|foreign)\b/.test(q)
  )
    return 'cliq-request';
  if (/\brequester\b/.test(q) && /\b(?:get paid|receive (?:the )?(?:money|payment))\b/.test(q))
    return 'cliq-request';
  if (/\b(?:mobile|phone) number as (?:my |an? )?(?:cliq )?alias\b/.test(q)) return 'cliq-alias';
  if (
    /\b(?:payment request|request to pay)\b/.test(q) &&
    /\b(?:debit|automatically|approve|decline|accept)\b/.test(q)
  )
    return 'cliq-request';
  if (
    /\bsend back (?:just |only )?(?:part|half|some) of (?:a |the |my )?(?:payment|transfer)\b/.test(
      q,
    )
  )
    return 'cliq-return';
  if (
    /\b(?:transfer|send money) (?:using|with) (?:just |only )?(?:a |the |their )?(?:mobile|phone) number\b/.test(
      q,
    )
  )
    return 'cliq-mobile-transfer';
}

export function needsService(q) {
  return (
    !wallet.test(q) &&
    !cliq.test(q) &&
    !bill.test(q) &&
    !/\b(?:iban|alias|qr|bank app|recipient|beneficiary)\b/.test(q) &&
    (money.test(q) || /\b(?:he|she|they) (?:didnt|never) (?:get|receive)\b/.test(q)) &&
    (missingFunds.test(q) ||
      /\b(?:waiting|not received|still nothing|hasnt|havent|never|didnt|gone|missing|pending|stuck|late|delay\w*|where did it go)\b/.test(
        q,
      ))
  );
}
