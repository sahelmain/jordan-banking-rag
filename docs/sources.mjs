// Shared by the initial catalogue, full search and command-line checks.
export const products = {
  cliq: 'CliQ',
  wallet: 'Mobile wallets',
  bills: 'Bill payments',
  iban: 'IBAN',
};
export const topics = { ...products, travel: 'Access abroad' };

// Only the specific reports used to write the dated travel notes are allowed.
const travelReports = new Set([
  'https://en.royanews.com/The-Central-Bank-of-Jordan-reveals-the-reasons-for-the-restrictions/',
  'https://www.petra.gov.jo/about/index.php/en/news/central-bank-announces-expanded-overseas-access-to-banking-financial-apps-starting-jan-10',
]);
export const references = (note) => [note, note.handbook, note.background].filter(Boolean);

export function trustedSource(doc) {
  if (doc.topic === 'travel') return travelReports.has(doc.url);
  try {
    const url = new URL(doc.url);
    return url.origin === 'https://www.jopacc.com' && !url.username && !url.password;
  } catch {
    return false;
  }
}
