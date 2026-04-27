import type { SpamCategory } from '../types';

/** Fixed order for charts and explorer. */
export const SPAM_CATEGORIES_ORDERED: SpamCategory[] = ['Phishing Links', 'Bot Chains', 'Self-Promotion'];

/** Short definitions shown next to category charts. */
export const SPAM_CATEGORY_HELP: Record<SpamCategory, string> = {
  'Phishing Links': 'Suspicious or shortened URLs, obvious phishing or malware links.',
  'Bot Chains': 'Coordinated or copy-paste spam, mass mentions, repetitive bot templates.',
  'Self-Promotion': 'Unsolicited promotion, follow-me spam, scams — including crypto/NFT offers.',
};
