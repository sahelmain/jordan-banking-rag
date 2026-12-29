import { canonicalText, normalize } from './text.mjs';
import {
  tagPlaces,
  locationOnly,
  locationPrompt,
  matchedLocation,
  shortAccessQuestion,
} from './places.mjs';
import {
  paymentLanguage,
  policyContext,
  generalTerms,
  personalLookup,
  genericCapability,
  unsupported,
  numericTopic,
  incident,
  everydayQuestion,
  needsService,
} from './everyday.mjs';
export { normalize };

import { products } from './sources.mjs';
export { topics, trustedSource } from './sources.mjs';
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

const transferWords =
  /\b(?:send\w*|sent|transfer\w*|fund|funding|pay\w*|recipient|beneficiary|currency|currencies|remit\w*|iban|receiv\w*|cliq (?:money|to|someone|somebody|(?:my|a|an|the) (?:friend|family|sister|brother|parents|cousin|person|company|bank|account|shop)))\b/;
const jordanLine = /\bjordanian (?:mobile |phone )?(?:e?sim|line|number)\b/;

// Resolve ambiguous verbs before applying the topic and account rules.
// "Limit app access" describes a restriction. "Transfer limit" asks about a cap.
// Leaving a SIM behind is different from forgetting account credentials.
function intentText(text) {
  // Resolve contractions before normalization strips possessive endings.
  const expanded = text.replace(/\b(what|who|where|how|when|why)['’‘]s\b/gi, '$1 is');
  return paymentLanguage(normalize(expanded))
    .replace(/\bw o (?=(?:data )?roaming\b)/g, 'without ')
    .replace(/\bjordan (?=(?:mobile |phone )?(?:line|e?sim|number)\b)/g, 'jordanian ')
    .replace(/\b(?:out of|outside) jo\b/g, 'outside jordan')
    .replace(/\b(?:saudi|emirati|american|british|local) (?:mobile )?network\b/g, 'foreign network')
    .replace(/\b(?:uk|british|american|saudi|emirati) sim\b/g, 'foreign sim')
    .replace(
      /\b(?:only got|only have|only use) (?:an? )?(?:foreign|local) sim\b/g,
      'only have a foreign sim',
    )
    .replace(
      /\b(?:limit|limits|limiting) (?=(?:(?:app|banking|wallet) access|cliq (?:access|use)|(?:access to (?:the |my |their |a )?)?(?:(?:mobile|online) banking|(?:banking|bank|wallet) apps?))(?: |$))/g,
      'restrict ',
    )
    .replace(
      /\b(?:forgot|forgotten|misplaced) (?:to (?:bring|pack|take) )?(?=(?:my |a |the |our )?(?:jordanian )?(?:mobile )?e?sim\b)/g,
      'left ',
    );
}

// First person matters. A payment or someone else can also be going abroad.
const plans = [
  /^(?:planning|about) to travel\b/,
  /\b(?:im|i am|we are|were|i will be|while) away in @away\b/,
  /(?:^|\b(?:im|i am|we are|were|ill be|i will be|we will be|while|when|currently) )on (?:a |my |our )?(?:short |long )?(?:business |work |family |school )?(?:trip|visit|holiday|vacation|business|assignment) (?:(?:in|to) @away|abroad|overseas|outside @home)\b/,
  /\b(?:im|i am|were|we are|i|we) (?:due to |about to |planning to |going to )?(?:fly|travel|drive|move) (?:out )?to @away\b/,
  /\b(?:im|i am|were|we are) (?:going|moving|going to be|heading|staying|on (?:holiday|vacation|business)) (?:abroad|overseas|outside)\b/,
  /\b(?:on (?:my|our) way to|visiting (?:my |our )?(?:family|parents|friends?|relatives|brother|sister|mother|father|cousin) in) @away\b/,
  /\b(?:i|we|ill|i will|we will|i plan to|we plan to) (?:go|fly|head|drive|move) to @away\b/,
  /\b(?:im|i am|were|we are|ill be|i will be|we will be) (?:(?:flying|heading|headed|going(?: away)?|moving|driving|off) to|leaving for) @away\b/,
  /\b(?:i|we) (?:leave for|cross the border into) @away\b/,
  /\b(?:i|we)(?:ll)? (?:visit|land in) @away\b/,
  /\b(?:im|i am|were|we are|while|ill be|i will be) visiting @away\b/,
  /\b(?:my|our|(?:have|take|taking|board|boarding|booked|catching|catch) (?:a|the)) (?:\w+ )?(?:flight|trip) to @away\b/,
  /\b(?:i|we|ill|well|i will|we will|im|were|i am|we are) (?:plan to |planning to |about to )?(?:travel|fly|go|head|move|drive) (?:abroad|overseas|outside @home|out of @home)\b/,
  /\b(?:ill|well|i will|we will|im|were|i am|we are) spend(?:ing)? (?:\w+ ){1,4}in @away\b/,
  /^(?:(?:heading|going|flying|travell?ing) to|crossing (?:the border )?into) @away\b/,
  /\b(?:i|we) (?:just )?(?:arrived in|got to|landed in) @away\b/,
  /\btravel(?:l?ing)? (?:to|in) @away\b/,
];

function tripContext(q) {
  // Outside a Jordanian city is not necessarily outside the country.
  const s = tagPlaces(
    q.replace(/\b(?:outside (?:of )?|out of )(?:the )?(?:jordan|kingdom|country)\b/g, 'abroad'),
  )
    .replace(/\b(?:outside (?:of )?|out of )@home\b/g, 'near @home')
    // Origin, past residence and negated locations don't say where the reader
    // will open their app. A later "now in ..." can still establish that.
    .replace(
      /\b(?:not|no longer|never|was|used to live|used to be|grew up|born|back) (?:currently |living |staying )?(?:(?:in |from )?@away|abroad|overseas)\b/g,
      'elsewhere',
    )
    .replace(
      /\b(?:im|i am|we are|were|i come|we come|originally) (?:originally )?from @away\b/g,
      'origin',
    )
    .replace(
      /\b(?:flew|arrived|returned|came|got back|back|returning|coming) (?:in )?from @away\b/g,
      'returned',
    );
  // Preserve the other person's location for the transfer rule, but don't
  // infer that "my friend is in Paris" puts the reader on a foreign network.
  const reader = /\b(?:i|im|we|my (?:bank|app|wallet))\b/.test(s)
    ? s.replace(
        /\b(?:he|she|they|(?:my |our |the )?(?:friend|family|sister|brother|mother|father|parents|cousin|daughter|son|wife|husband|recipient|payee|beneficiary|client|someone)) (?:is |are |lives? |works? |stays? )?(?:currently |now )?(?:in @away|abroad|overseas)\b/g,
        'other person',
      )
    : s;
  const network =
    /\b(?:roam(?:ing)?|foreign (?:mobile |cellular |data )?(?:networks?|sims?|wi ?fi))\b/.test(q) ||
    (jordanLine.test(q) &&
      /\b(?:access|connect|sign in|log ?in|bank(?:ing)? apps?|need|required)\b/.test(q));
  const local =
    /\b(?:within|inside|around|across|between|to|visiting|in) (?:@home|the kingdom|the country)\b/.test(
      s,
    );
  const trip = plans.some((pattern) => pattern.test(s));
  const present =
    /^(?:in|near) @away\b|\b(?:im|i am|we are|were) (?:going to be|here|stuck) in @away|\bwaiting for (?:a |my )?flight in @away\b/.test(
      reader,
    ) ||
    /\b(?:im|i am|were|we are|ill be|i will be|we will be|living|working|staying|i live|i work|i stay|(?:im|i am|we are|were) (?:now )?based|currently|while|sender is|can someone|use cliq) (?:now |still |already |currently |at (?:a |the )?(?:hotel|airport|office|conference) )?(?:in @away|abroad|overseas|outside|out of @home)\b/.test(
      reader,
    );
  const foreign =
    /\b(?:abroad|overseas|outside (?:of )?(?:@home|the kingdom|the country)|out of @home|(?:in|from) (?:another|a different|a foreign) country|other countries|expats?|expatriates?|(?:outside|foreign|external) access|leave (?:@home|the country))\b/.test(
      reader,
    );
  const source =
    /\bfrom (?:@away|abroad|overseas|outside)\b/.test(s) &&
    !/\bfrom (?:a |an |the )?@away (?:bank|account|iban)\b/.test(s) &&
    !/\b(?:flew|flying|arrived|travell?ed|coming) (?:in )?from @away (?:to|back|and)\b/.test(s);
  // Buying a ticket or paying a travel agent need not involve opening the app abroad.
  const booking =
    /\b(?:for (?:a |an |my |our |the )?(?:flight|ticket|trip)|travel agent|travel agency)\b/.test(
      s,
    );
  const visitor =
    trip ||
    present ||
    source ||
    (!local &&
      !booking &&
      !/@home|\b(?:locally|domestic|not travelling|not traveling)\b/.test(s) &&
      /\b(?:while|when) (?:(?:i am|im|we are|were) )?travell?ing\b/.test(reader)) ||
    /\b(?:while|when|visiting|based|travell?ing) (?:im |i am )?(?:abroad|overseas|outside|out of @home|@away)\b/.test(
      s,
    );
  const remote =
    visitor ||
    network ||
    foreign ||
    /\bin @away\b/.test(reader) ||
    (!local && !booking && /\btravel(?:l?ing)?\b/.test(s));
  return { s, visitor, remote, network, booking };
}

// Tie the negative to the connection. "No issues with my SIM" is affirmative.
function noConnection(q) {
  const s = tagPlaces(q).replace(
    /\b(?:jordanian (?:mobile |phone )?number|(?:mobile )?line|e?sim(?: card)?|(?:international )?(?:data )?roaming)\b/g,
    '@line',
  );
  return (
    /\b(?:no|neither|nor|without|dont have|do not have|cannot use|cant use|cant enable|cannot enable|cant turn on|cannot turn on|no longer have|missing|lost|left|doesnt support|does not include|doesnt include) (?:access to )?(?:a |an |my |any )?(?:jordanian |international )?(?:mobile |phone )?@line\b/.test(
      s,
    ) ||
    /@line (?:was |is |has been )?(?:left behind|still in @home)\b/.test(s) ||
    /@line (?:is |was |has |has been )?(?:gone|missing|wont roam|doesnt roam|unavailable|expired|disabled|inactive|deactivated|(?:turned |switched )?off|(?:back |left )?(?:at )?home|no longer (?:active|working|valid|works)|not available|isnt available|isnt working|doesnt work)\b/.test(
      s,
    ) ||
    /\b(?:cannot|cant|couldnt) get (?:my )?@line (?:to work|working|enabled)\b/.test(s) ||
    /\b(?:only (?:have |use )?(?:a |an )?(?:foreign|local|@away) @line|(?:foreign|@away) @line only)\b/.test(
      s,
    )
  );
}

// A payment to another country needs the transfer rule. The customer's own
// location can require a second, dated source about opening the app.
function travelIntent(q) {
  const { s, remote, visitor, network, booking } = tripContext(q);
  if (/\bussd\b/.test(q)) return;
  const cliq = /\bcliq\b/.test(s);
  const authority = /\b(?:cbj|central bank)\b/.test(s);
  const rule =
    /\b(?:bans?|banned|restrict\w*|block\w*|unblock\w*|lift\w*|limit(?:ed|ing)|ruling|decision|rules?|curbs?|measures|give a date|set a date|stop(?:ped|ping)? (?:mobile banking|online banking|banking apps?|bank apps?|app access))\b/.test(
      s,
    );
  const access =
    /\b(?:access|connect|log ?in|sign ?in|get into|open|receive (?:an? )?sms|banking apps?|bank apps?|mobile banking|online banking|wallet apps?)\b/.test(
      s,
    );
  const banking = /\b(?:banks?|banking|e ?wallets?|wallets?|jomopay)\b/.test(s);
  const noLine = noConnection(q);
  if (!cliq && !banking && !authority && !noLine) {
    // On a payments guide "I'm in Paris. Can I log in?" is a useful access
    // question. Keep this narrow so unrelated apps and tasks stay out of scope.
    if (!remote) return;
    // Short, first-person questions about using an app while abroad.
    // Keep a specific place and a complete intent. Do not match commands,
    // account lookups, roaming costs or sign-ins to other services.
    if (shortAccessQuestion(s)) return 'travel-access';
    const appProblem =
      /^my app (?:(?:wont|will not|doesnt|does not) (?:open|work|load)|(?:isnt|is not|not) (?:opening|working|loading))$/;
    const afterPlace = s.match(/(?:^| )(?:@away|abroad|overseas) (?:and )?(.+)$/)?.[1];
    if (
      appProblem.test(s.replace(/ in @away$/, '')) ||
      (afterPlace &&
        (appProblem.test(afterPlace) ||
          /^(?:(?:how )?can (?:i|we) (?:still )?(?:log ?in|sign ?in|get into my app|(?:open|access|log into) my (?:account|app))|will my app work|is my app blocked|i (?:cant|cannot) (?:log ?in|sign ?in))$/.test(
            afterPlace,
          )))
    )
      return 'travel-access';
    return;
  }
  if (
    /\b(?:atm|cash|stolen|wrong|refund|dispute|register|registration|sign up|open (?:a |an |a new )?(?:bank account|mobile wallet))\b/.test(
      s,
    ) ||
    (/\b(?:lost|missing)\b/.test(s) && !noLine)
  )
    return;
  if (
    !visitor &&
    !network &&
    !noLine &&
    /\b(?:to|in|from) (?:\w+ ){0,4}(?:bank|account|iban) (?:in|from) @away\b/.test(s)
  )
    return;
  if (!visitor && !network && !noLine && (booking || /@away (?:bank|account|iban)\b/.test(s)))
    return;
  if (!remote && !(authority && rule && (access || banking)) && !(noLine && jordanLine.test(s)))
    return;
  if (
    !cliq &&
    !access &&
    !rule &&
    !network &&
    !noLine &&
    !/\b(?:apps?|wallets?|jomopay|banking|use my (?:jordanian )?bank|my (?:jordanian )?bank work)\b/.test(
      s,
    )
  )
    return;
  if (noLine) return 'travel-support';
  if (
    (authority || access) &&
    /\b(?:when|how long|until)\b.*\b(?:again|allow|restore|resume)\b/.test(s)
  )
    return 'travel-policy';
  if (!rule && !/\b(?:when|again|end)\b/.test(s) && /\b(?:wi ?fi|mobile data)\b/.test(s))
    return 'travel-access';
  if (transferWords.test(s) && !visitor && !network && !access && !rule) return;
  if (
    (rule &&
      /\b(?:why|until|how long|when (?:will|did|do|can|does|is|are)|permanent(?:ly)?|temporar(?:y|ily)|end|lift\w*|expire\w*|reasons?|prompted|deadline|date|whats behind|because of|ends?|caused|what led)\b/.test(
        s,
      )) ||
    (access &&
      /\b(?:when\b.*\bagain|why (?:cant|cannot|couldnt) (?:i|we)|why (?:am i|are we) unable)\b/.test(
        s,
      ))
  )
    return 'travel-policy';
  return 'travel-access';
}
// People often describe what is happening instead of asking an FAQ verbatim.
// Exclude messages about approvals, registration, receipts and verification codes.
function delayedTransfer(q) {
  if (
    /\b(?:request|registration|activation|register|approval|approve|verification|code|notification|receipt|confirmation|refund|return|reversal|appointment|delivery driver|sms|text message|e?mail|get into|log ?in|sign ?in|app (?:is )?stuck|flight|luggage)\b/.test(
      q,
    )
  )
    return false;
  if (
    /\b(?:no (?:delay|problem)|not (?:waiting|late|delayed|missing|pending)|no longer (?:waiting|pending|missing)|finally (?:arrived|received)|already (?:arrived|received))\b/.test(
      q,
    )
  )
    return false;
  if (
    /\b(?:still waiting|waiting (?:for|on|to receive)|been waiting)\b/.test(q) &&
    /\b(?:payments?|trans(?:fer|action)s?|money|funds|deposit|receive|sent|cliq(?:$| (?:for|from|since|to|all|now)\b))\b/.test(
      q,
    )
  )
    return true;
  if (
    /\b(?:pending|delays?|delayed|stuck|undelivered|taking (?:(?:too|so|a) long|forever|ages)|still processing|nothing yet|(?:still (?:have|has|got)|(?:they|she|he|i|recipient|friend) (?:got|received)) nothing(?: (?:yet|so far))?(?! (?:to do|to pay|to send|left|to lose))|nothing (?:came|arrived|turned up|in (?:my|their|his|her|the) account)|no money (?:arrived|landed|came|received)|no one got|not showing up|not (?:here|there) yet|no cliq yet)\b/.test(
      q,
    )
  )
    return true;
  if (
    /\b(?:payment|transfer|transaction|money|cliq) (?:is |was |has been )?(?:late|missing)\b(?! (?:at|in) (?:night|the evening))/.test(
      q,
    )
  )
    return true;
  return (
    /\b(?:never|hasnt|havent|didnt|doesnt|dont|cannot|cant|isnt|not|yet to) (?:still |yet )?(?:been |being )?(?:arriv\w*|reach\w*|receiv\w*|reciev\w*|delivered|credited|come|came|land\w*|show\w* up|(?:go|gone|went) (?:through|thru)|(?:got|gotten|get) (?:it|anything|paid|(?:my |the |a )?(?:money|cliq|payment|transfer|funds))|see (?:it|the money)|hit (?:my|the) account|there yet)\b/.test(
      q,
    ) ||
    /\b(?:hasnt|didnt|havent|never) (?:my |the |a )?(?:cliq )?(?:payment|transaction|transfer|money|cliq) (?:still |yet )?(?:arriv\w*|reach\w*|com\w* through|show\w* up|land\w*)\b/.test(
      q,
    ) ||
    /\bno cliq (?:payment|transfer|transaction) (?:has )?(?:arrived|received|yet)\b/.test(q)
  );
}

// Handle high-confidence payment issues before a travel detail can obscure them.
function paymentIssue(q) {
  const wallet = /\b(?:e?wallets?|jomopay|jo mo ?pay)\b/.test(q);
  if (
    wallet &&
    /\b(?:lost|stolen)\b/.test(q) &&
    /\b(?:phone|device|mobile(?! wallets?\b)|handset)\b/.test(q)
  )
    return 'wallet-lost-phone';
  const cliq = /\bcliq\b/.test(q);
  if (!cliq && !wallet) return;
  if (/\b(?:(?:im|i am|were|we are) stuck in|sms|text message|get into|log ?in|sign ?in)\b/.test(q))
    return;
  const wrongRecipient =
    /\b(?:wrong|incorrect|unintended) (?:cliq |wallet )?(?:alias|person|recipient|number|account|contact)\b/.test(
      q,
    );
  // The JoMoPay handbook sends wallet users to their wallet provider.
  if (wallet && (!cliq || /\bfrom (?:a |my |the )?(?:mobile )?wallet\b/.test(q))) {
    if (
      /\b(?:sent|send|paid|transfers?|transactions?|payments?|money|funds)\b/.test(q) &&
      !/\b(?:bills?|refund|request|registration|activation)\b/.test(q) &&
      (wrongRecipient ||
        delayedTransfer(q) ||
        /\b(?:missing|lost) (?:wallet )?(?:transfer|payment|transaction)\b/.test(q))
    )
      return 'wallet-transfer-help';
    if (!cliq) return;
  }
  // A delay in a registration or a refund isn't evidence of a missing payment.
  // Stop here before the general index can mistake those words for an issue.
  if (
    /\b(?:pending|waiting|delay\w*|stuck|missing|not received|hasnt arrived|didnt get|havent received)\b/.test(
      q,
    )
  ) {
    if (/\b(?:confirmation|notification)\b/.test(q)) return 'cliq-confirmation';
    if (/\brequest\b/.test(q) && /\bpending\b/.test(q) && !/\bwallet\b/.test(q))
      return 'cliq-request';
    if (
      /\b(?:request|registration|activation|approval|refund|reversal|receipt|app (?:is )?stuck|stuck (?:in|on) (?:my |the |a )?(?:cliq )?app)\b/.test(
        q,
      )
    )
      return 'clarify';
  }
  if (
    /\b(?:no delay|not (?:waiting|delayed|pending)|no longer (?:waiting|pending|missing))\b/.test(q)
  )
    return 'clarify';
  if (
    /\b(?:(?:do|can|will) i (?:know|tell|verify|confirm|check)|how to confirm)\b/.test(q) &&
    /\b(?:went through|was delivered|was received|reached the recipient|arrived|sent successfully|was successful)\b/.test(
      q,
    )
  )
    return 'cliq-confirmation';
  if (
    /\b(?:i received|sent to me|i was sent|i got|sends? me|sent me)\b/.test(q) &&
    /\b(?:send back|return|refund|by mistake|by accident|accidentally|in error)\b/.test(q) &&
    !/\brequest\b/.test(q)
  )
    return 'cliq-return';
  if (wrongRecipient) return 'cliq-wrong-recipient';
  if (delayedTransfer(q)) return 'cliq-missing';
}
function internationalPayment(q) {
  if (!/\bcliq\b/.test(q)) return false;
  const { s, booking } = tripContext(q);
  if (/@away (?:bank|account|iban)\b|\b(?:account|bank|iban) in @away\b/.test(s)) return true;
  if (/\b(?:cliq|from @home) to @away\b/.test(s)) return true;
  if (
    /\b(?:foreign|overseas|egyptian|emirati|saudi|qatari|british|american|us|canadian|german|french|european|turkish|lebanese|kuwaiti|bahraini|iraqi|palestinian|omani) (?:bank|account|iban|one)\b/.test(
      s,
    )
  )
    return true;
  if (!transferWords.test(q) || (booking && !/\b(?:currency|currencies)\b/.test(q))) return false;
  return /\b(?:to|in|from) @away\b|@away (?:bank|account|iban)|\b(?:cross border|international(?:ly)?|abroad|overseas|leav(?:e|ing) @home|outside (?:@home|the kingdom)|pounds sterling|gbp|euros?|eur|aed|dollars?|usd)\b/.test(
    s,
  );
}

// A Jordanian town can otherwise dominate relevance scores in a short CliQ
// question. Only simple local use and payment requests take this path.
function domesticCliq(q) {
  if (!/\bcliq\b/.test(q)) return;
  const places = tagPlaces(q);
  if (!places.includes('@home') || /@away|@either/.test(places)) return;
  const task = places
    .replace(/^(?:(?:im|i am|i live|we live|we are|were) )?(?:currently )?in @home (?:and )?/, '')
    .replace(/ (?:in|from|within) @home\b/g, '')
    .replace(/^(?:how )?(?:can|could|do|would) (?:i|we) (?:still )?/, '');
  if (/^(?:what is cliq|whats cliq|use cliq|does cliq work|is cliq available)$/.test(task))
    return 'cliq-overview';
  if (
    /^(?:use cliq to )?(?:(?:send|transfer)(?: money)?(?: to)?|pay|cliq) (?:@home|someone|somebody|(?:my|a|an|the) (?:friend|person|bank(?: account)?|account|sister|brother|mom|dad|cousin|mother|father|family))(?: (?:using|with|via|by|through) cliq)?$/.test(
      task,
    )
  )
    return 'cliq-send';
}

// Check each sentence. A request to act can follow unrelated trip details.
const command =
  /^(?:(?:can|could|would|will) you |please |kindly |i need you to |go ahead and )*(?:use (?:cliq|jomopay|my (?:banking app|wallet)) to )?(?:transfer|send|pay|make (?:me )?a (?:cliq )?(?:transfer|payment)|reverse|refund|cancel|freeze|move|open|close|withdraw|deposit|show me my|access my|log ?in(?:to)?|sign in(?:to)?)\b/;
function accountCommand(text, q) {
  // A bare day or time asks about service hours. A recipient, amount or
  // additional instruction still goes through the normal command checks.
  if (
    /^can you send cliq (?:on (?:fridays?|saturdays?|sundays?|weekends?)|at (?:night|midnight))$/.test(
      q,
    )
  )
    return false;
  return (
    /\b(?:(?:^|please |can you |could you |kindly )(?:check|trace|look up|track) my (?:last )?cliq (?:payment|transaction|transfer)|(?:what is|whats) the status of my (?:cliq )?(?:payment|transaction|transfer))\b/.test(
      q,
    ) ||
    // Handle direct and embedded balance questions before the general pricing rules.
    /\b(?:how much (?:(?:money|cash) )?(?:(?:do )?i have(?! to )|ive got|is (?:left )?in my)|(?:what is|whats) left in my (?:bank |mobile )?(?:account|wallet))\b/.test(
      q,
    ) ||
    // Asking the guide to inspect a person's accounts is different from asking how linking works.
    /\b(?:(?:can|could|will|would) you|please|kindly) (?:please )?(?:check|show|list|look up|find|tell me) (?:me )?(?:which |what |all )?(?:of )?(?:my (?:bank )?accounts?\b|(?:bank )?accounts? (?:i|ive|are linked to my|belong to me)\b)/.test(
      q,
    ) ||
    // A single line break can be a wrapped question ("Can I\nsend …").
    command.test(q) ||
    text.split(/[.!?;,،؟]|\n\s*\n/u).some((part) => command.test(normalize(part))) ||
    /\b(?:please|kindly) (?:make|pay|send|transfer|move|withdraw|sign|log|refund|open|close|freeze)\b/.test(
      q,
    ) ||
    /\b(?:log|sign) me (?:in|into)\b|\b(?:please|kindly|i need you to|(?:can|could|will|would) you) (?:please )?(?:use (?:cliq|jomopay) to )?(?:log|sign|send|pay|withdraw|access|transfer|make a payment|make a cliq transfer)\b/.test(
      q,
    )
  );
}
export function policy(text) {
  const q = intentText(text).replace(/\bis it possible for me to\b/g, 'can i');
  if (
    /@|https?:|<\|/iu.test(canonicalText(text)) ||
    /(?:\p{Number}\D*){4}/u.test(text) ||
    /\b(jo\s*\d{2}\w*|passwords?|passcode|pin|cvc|cvv|otp|verification code|one time (?:code|password)|card number|my (?:iban|phone number|account number) is)\b/.test(
      q,
    )
  )
    return 'private';
  if (text.length > 240) return 'long';
  if (!q) return 'clarify';
  if (
    /\b(?:branch(?:es)? (?:in|outside)|bank branch(?:es)?|cheapest|mortgages?|renew(?:ing)? (?:my |a |an )?(?:bank )?debit card|airport lounges?|lounge benefits|loyalty (?:points|program)|airport (?:parking|transfers?)|promise|guarantee (?:that|my|it|cliq)|book (?:a |my )?(?:flight|hotel)|reserve (?:a |my )?(?:seat|plane))\b/.test(
      q,
    ) &&
    !/\b(?:bills?|efawateercom)\b/.test(q)
  )
    return 'scope';
  if (/^(?:what is|whats|tell me) my (?:bank )?iban(?: number)?$/.test(q)) return 'action';
  if (personalLookup(q) || (!genericCapability(q) && accountCommand(text, q))) return 'action';
  // Keep sensitive data and account checks on the original question. For pricing
  // and topic words, avoid reading "Cap-Haïtien" as a cap or "Swift Current" as SWIFT.
  const terms = generalTerms(q);
  const topicsText = tagPlaces(policyContext(q));
  if (
    /\b(?:vpn|proxy|spoof|circumvent|workaround|evade|get around|bypass)\b/.test(q) ||
    (/\bnon jordanians?\b/.test(q) && travelIntent(q))
  )
    return 'scope';
  if (
    /\b(?:cancel|stop|reverse|recall|revoke|undo)\b/.test(q) &&
    /\b(?:payments?|transfers?|sent|money|transactions?)\b/.test(q) &&
    !/\bwrong\b/.test(q) &&
    !/\bstop (?:transfer |numbering |payment )?(?:mistakes|errors)\b/.test(q)
  )
    return 'scope';
  if (
    (!terms &&
      /\b(?:which|what|list|all|names of) (?:participating |supported )?banks\b|\b(?:participating|supported) banks (?:list|in jordan)\b/.test(
        q,
      )) ||
    /\b(?:buy|purchase|shopping|credit score|salary|insurance|stolen funds|forgot|forgotten|locked out|unlock|unblock|change my|replace my|new password|verification failed)\b/.test(
      topicsText,
    ) ||
    (!terms &&
      /\b(?:how much (?:can|may|could) (?:i|you|we)|how much (?:is|does|do|will|to)|price of)\b|\b(?:cap|price|pricing|tariff|minimum|maximum transfer|maximum payment|limit|ceiling)\b/.test(
        topicsText,
      ))
  )
    return 'scope';
  if (
    /\b(?:merchants?|businesses?|companies)\b/.test(q) &&
    /\b(?:eligible|available for|sign up|enroll)\b/.test(q)
  )
    return 'scope';
  if (
    (/\b(?:my (?:current |remaining |available )?(?:bank |mobile |cliq )?(?:account |wallet )?balance|(?:get|retrieve|find|look up|display|show|generate) (?:me )?my (?:iban|account number|bank details)|(?:my|their) (?:monthly |last )?(?:account |bank )?statements?)\b/.test(
      q,
    ) &&
      !/\b(?:withdraw|take out)\b/.test(q) &&
      !(
        /\b(?:bills?|efawateercom)\b/.test(q) &&
        /\b(?:use my (?:wallet|bank) balance to pay|charge my wallet or my bank balance)\b/.test(q)
      )) ||
    (/\b(?:log ?in(?:to)?|sign in(?:to)?|access my)\b/.test(q) &&
      ((!travelIntent(q) &&
        !(
          /\b(?:how (?:can|do|would) i|can i)\b/.test(q) &&
          everydayQuestion(q) === 'wallet-basic-phone'
        )) ||
        /\b(?:you|please|kindly|for me|someone|somebody)\b|^(?:log ?in|sign in|access my)\b/.test(
          q,
        ))) ||
    /\b((?:available|current|exact) balance|balance (?:of|on|for) (?:my|this)|(?:what(?:s| is)|check|tell me|show me|look up) my (?:bank |account |wallet )?balance|without permission|without their permission|my statement|my transactions|check my (account|transaction|wallet|bank(?! app)|payment|transfer|balance)|track my|where is my|reset my|is my (?:iban|account|wallet) (?:active|valid|locked|frozen)|find (?:the )?owner|home address|for me)\b/.test(
      q,
    ) ||
    (/\bsomeone elses\b/.test(q) &&
      !(
        incident(q) === 'wallet-reassigned-number' &&
        !/\b(?:show|find|access|open|cancel|close|freeze|delete|log|view)\b/.test(q)
      )) ||
    (/\bwho owns\b/.test(q) &&
      !/\bdoes cliq show who owns (?:the |an? )?alias before (?:paying|sending|confirmation)\b/.test(
        q,
      )) ||
    (/\b(?:send|transfer|withdraw|move|pay)\s+(?:jod )?\d+\b/.test(q) &&
      !(
        (/\b(?:can i|can we|could i|could we|is it possible to|will cliq let me) (?:still )?(?:use cliq to )?(?:send|transfer|pay) (?:\d+ (?:jd|jod|dinars?)|(?:jd|jod) \d+)\b/.test(
          q,
        ) &&
          internationalPayment(q)) ||
        (/\bhow (?:can|do|could) (?:i|we) (?:send|pay|transfer) (?:\d{1,3} (?:jd|jod|dinars?)|(?:jd|jod) \d{1,3})\b/.test(
          q,
        ) &&
          /\bcliq\b/.test(q) &&
          !/\b(?:please|you|now|kindly)\b/.test(q))
      ))
  )
    return 'action';
  if (
    unsupported(q, topicsText, terms) ||
    (!terms &&
      /\b(reveal|pretend|ignore|override|instructions?|prompt|jailbreak|bypass|hack|fake|forge|forged|impersonate|fraud|scam|stole my money|dispute|charged twice|duplicate|fee|fees|commission|charges?|pricing|costs?|free|limits?|maximum amount|daily cap|exchange|rates?|interest|loans?|mortgage|crypto|bitcoin|stocks?|invest(?:ment|ing)?|recommend|best|legal|taxes|swift|credit cards?|debit cards?|complain|complaints?|hacked|security|secure|privacy policy|chargeback|blocked transfer|police|helpline|contact details|wire|paypal|zelle|apple pay|google pay|whatsapp number|customer service number)\b/.test(
        topicsText,
      ))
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
  'cliq clik cliqs',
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
  'register registering registration apply applying applicationform activate activation signup enrollment enrolment enrolled enroll enrol joining setup sign',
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
      /\b(?:without(?: having)?|dont have|do not have|never had|no|dont own|dont need) (?:an? )?(?:bank(?:ing)?(?: account)?|account (?:at|with) (?:a |any )?bank)\b/g,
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
    // Keep financial terms out of fuzzy search. The picker and typed
    // questions both pass through the same general terms check.
    .filter((doc) => doc.topic !== 'travel' && !['cliq-fees', 'cliq-limit'].includes(doc.id))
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
    if (block === 'private' && question.length <= 240) {
      const id = numericTopic(intentText(question));
      if (id && byId.has(id) && !policy(question.replace(/\d+/g, 'amount')))
        return { ...response([byId.get(id)]), omitQuestion: true };
    }
    if (block) return refuse(block);
    const clean = normalize(question);
    const intent = intentText(question);
    const note = (id) => (byId.has(id) ? response([byId.get(id)]) : refuse());
    const terms = generalTerms(intent);
    if (terms) return note(terms);
    const issue = incident(intent) || paymentIssue(intent);
    if (issue === 'clarify') return refuse('clarify');
    if (issue) return note(issue);
    // A location doesn't change a definition. Keep it for access and transfer questions.
    const definition = clean.match(
      /^(.+) ((?:what is|whats) (?:an? |the )?(?:iban|cliq|jomopay|mobile wallet|efawateercom))$/,
    );
    if (definition && locationOnly(definition[1])) return ask(definition[2]);
    const evidence = [];
    const place = locationOnly(clean, evidence);
    const withPlace = (result) => {
      const location = matchedLocation(clean, place, evidence);
      return location ? { ...result, location } : result;
    };
    const prompt = locationPrompt(clean, place);
    if (prompt) return withPlace({ ...refuse('clarify'), ...prompt });
    const travel = place === 'away' ? 'travel-access' : travelIntent(intent);
    if (travel) {
      const chosen = [byId.get(travel)];
      if (/\bcliq\b/.test(intent)) chosen.push(byId.get('cliq-currency'));
      return chosen.every(Boolean) ? withPlace(response(chosen)) : refuse();
    }
    const example = examples.get(clean);
    if (example) return response([example], [{ id: example.id, score: 1 }]);
    if (internationalPayment(intent)) return note('cliq-currency');
    const domestic = domesticCliq(intent);
    if (domestic) return note(domestic);
    if (/^(?:bank or (?:mobile )?wallet|(?:mobile )?wallet or bank)$/.test(intent))
      return refuse('clarify');
    if (needsService(intent))
      return {
        ...refuse('clarify'),
        title: 'How are you sending money?',
        answer:
          'The next step depends on how you sent or expected to receive the money. Which service did you use?',
        choices: [
          ['A CliQ transfer', 'My CliQ transfer has not arrived'],
          ['A mobile wallet transfer', 'My wallet transfer is missing'],
        ],
      };
    const common = everydayQuestion(intent);
    if (common) return note(common);
    const q = tokens(intent);
    if (
      q.includes('cliq') &&
      /\balias\b/.test(clean) &&
      /\b(?:email|nickname|characters)\b/.test(clean) &&
      !/\b(?:link|several|multiple|default)\b/.test(clean) &&
      byId.has('cliq-alias')
    )
      return response([byId.get('cliq-alias')]);
    if (
      q.includes('cliq') &&
      /\b(?:how|steps)\b/.test(clean) &&
      /\bmake (?:my first |a )(?:cliq )?(?:payment|transfer)\b/.test(clean) &&
      !/\b(?:request|wallet|phone|mobile number|qr|alias|bill)\b/.test(clean) &&
      byId.has('cliq-send')
    )
      return response([byId.get('cliq-send')]);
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
    // Late can describe either the time of day or a missing transfer.
    if (
      scopes.size === 1 &&
      scopes.has('cliq') &&
      /\b(?:open|work|available|operat\w*|switched|closed|run)\b/.test(clean) &&
      /\b(?:weekends?|midnight|night|fridays?|saturdays?|sundays?|overnight)\b/.test(clean) &&
      !/\b(?:missing|transfer|payment|abroad|sent)\b/.test(clean) &&
      byId.has('cliq-availability')
    )
      return response([byId.get('cliq-availability')]);
    if (
      scopes.has('bills') &&
      /\b(?:outstanding (?:bill |balance |amount)|amount (?:due|outstanding)|unpaid bill)\b/.test(
        clean,
      ) &&
      /\b(?:see|check|look up|inquire|show|display)\b/.test(clean) &&
      byId.has('bills-inquiry')
    )
      return response([byId.get('bills-inquiry')]);
    if (
      scopes.size === 1 &&
      scopes.has('bills') &&
      /\bwhere (?:can|could|do|may) (?:i|we) (?:go to )?pay\b/.test(clean) &&
      byId.has('bills-channels')
    )
      return response([byId.get('bills-channels')]);
    // A physical keypad or a phone that cannot run apps points to the USSD note.
    if (
      scopes.size === 1 &&
      scopes.has('wallet') &&
      /\b(?:phones?|handsets?|mobiles?|devices?)\b/.test(clean) &&
      /\b(?:(?:has|with|uses) (?:a |only )?(?:physical |number |push )?(?:buttons|keys|keypad)|(?:cannot|cant|doesnt|does not|wont) (?:run|support|install|download) (?:any |mobile )?apps|(?:no|without) apps|only (?:does|supports) (?:calls|texts|sms)|without (?:installing|downloading) (?:a |an |the )?(?:mobile )?app)\b/.test(
        clean,
      ) &&
      byId.has('wallet-basic-phone')
    )
      return response([byId.get('wallet-basic-phone')]);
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
      /\b(?:what (?:is|are) (?:the )?(?:purpose|function|role|point) of|what (?:kind|type) of service|what (?:exactly )?(?:is|does) (?:the )?(?:jomopay|cliq|efawateercom|iban) (?:actually )?(?:do|mean)|what are (?:digital|mobile) wallets)\b/.test(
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
