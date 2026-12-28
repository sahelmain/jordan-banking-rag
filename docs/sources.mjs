// Shared by the initial catalogue, full search and command-line checks.
export const products = {
  cliq: 'CliQ',
  wallet: 'Mobile wallets',
  bills: 'Bill payments',
  iban: 'IBAN',
};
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
