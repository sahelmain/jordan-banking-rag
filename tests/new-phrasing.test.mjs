import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildIndex } from '../docs/retrieval.mjs';
const ask = buildIndex(
  JSON.parse(readFileSync(new URL('../docs/knowledge.json', import.meta.url))),
);
test('Keep wallet support, payment requests, refunds and setup distinct', () => {
  for (const [id, q] of [
    ['cliq-missing', 'I sent a CliQ and they still have nothing'],
    ['cliq-overview', 'Is CliQ downloaded separately from the bank app?'],
    ['cliq-wrong-recipient', 'My CliQ went to the contact above the one I meant to choose'],
    ['cliq-linked-accounts', 'Can one bank account go by a couple of CliQ names?'],
    ['cliq-return', 'Is the person who got paid in charge of the CliQ return?'],
    ['cliq-request', 'Does CliQ have a way to ask somebody to pay?'],
    ['cliq-send', 'What am I supposed to review in CliQ before I confirm?'],
    ['iban-format', 'What is the last section of my IBAN for?'],
    ['wallet-overview', 'What would I actually use a digital wallet for here?'],
    ['wallet-overview', 'Where does JoMoPay fit in between the wallet companies?'],
    ['wallet-reassigned-number', 'My new mobile number is connected to a stranger’s wallet'],
    ['wallet-close', 'Where do I request closure of this wallet?'],
    ['wallet-lost-phone', 'Who do I ring to lock my wallet if my phone disappears?'],
    ['wallet-documents', 'Where can I check what paperwork is needed for a wallet?'],
    [
      'wallet-registration',
      'How do I finish the online wallet request after putting in all the info?',
    ],
    ['wallet-count', 'What’s the most mobile wallets a person can get here?'],
    ['wallet-cash-withdrawal', 'When cashing out from a mobile wallet will they ask who I am?'],
    ['bills-app', 'In my bank app where should I start for a water payment?'],
    ['bills-inquiry', 'Can I look up the amount I owe in my ewallet?'],
    ['bills-inquiry', 'Does my wallet let me pay the bill I just looked up?'],
  ])
    assert.equal(ask(q).sources[0]?.id, id, q);
});
test('Weak hints cannot bypass account, privacy or unsupported pricing checks', () => {
  for (const q of [
    'What is the charge for a CliQ return at my bank?',
    'Who is in charge of the CliQ refund fee at my bank?',
    'Can you show my IBAN?',
    'My OTP is 000000 and I need to request closure of my wallet',
    'Show me my wallet balance before cashing out',
  ])
    assert.notEqual(ask(q).status, 'answer', q);
});
