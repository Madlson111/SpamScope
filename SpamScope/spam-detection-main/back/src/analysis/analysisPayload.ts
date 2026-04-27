import type {
  ClassifiedComment,
  CommentAnalysisPayload,
  RawComment,
  SpamBreakdown,
  SpamCategory,
  Spammer,
  Sentiment,
  SentimentLabel,
  TimelinePoint,
} from '../types/index.js';

export const SPAM_CATEGORIES: SpamCategory[] = ['Phishing Links', 'Bot Chains', 'Self-Promotion'];

/** Map legacy / model drift labels into the current taxonomy (no separate crypto bucket). */
export function normalizeSpamCategory(raw: string | null | undefined): SpamCategory {
  const s = (raw ?? '').trim();
  if (s === 'Crypto Scams') return 'Self-Promotion';
  if (s === 'Phishing Links' || s === 'Bot Chains' || s === 'Self-Promotion') return s;
  return 'Self-Promotion';
}

export interface ClassificationRow {
  isSpam: boolean;
  spamCategory: SpamCategory | null;
  sentiment: SentimentLabel | null;
}

function getHourBucket(iso: string): string {
  const d = new Date(iso);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const h = String(d.getHours()).padStart(2, '0');
  return `${y}-${m}-${day}T${h}:00:00.000Z`;
}

export function buildCommentAnalysisPayload(
  comments: RawComment[],
  classifications: ClassificationRow[],
): CommentAnalysisPayload {
  const totalComments = comments.length;
  const normalizedClassifications: ClassificationRow[] = classifications.map((c) => ({
    isSpam: c.isSpam,
    spamCategory: c.isSpam ? normalizeSpamCategory(c.spamCategory ?? undefined) : null,
    sentiment: c.isSpam ? null : c.sentiment,
  }));

  const classifiedComments: ClassifiedComment[] = comments.map((c, i) => {
    const text =
      typeof c.text === 'string' && c.text.trim().length > 0 ? c.text.trim() : '(empty comment)';
    const username =
      typeof c.username === 'string' && c.username.trim().length > 0 ? c.username.trim() : 'unknown';
    const timestamp =
      typeof c.timestamp === 'string' && c.timestamp.trim().length > 0
        ? c.timestamp.trim()
        : new Date().toISOString();
    const row = normalizedClassifications[i] ?? {
      isSpam: false,
      spamCategory: null,
      sentiment: 'neutral' as const,
    };
    return {
      username,
      text,
      timestamp,
      isSpam: row.isSpam,
      spamCategory: row.spamCategory,
      sentiment: row.sentiment,
    };
  });

  const spamCount = normalizedClassifications.filter((c) => c.isSpam).length;
  const spamPercentage = totalComments === 0 ? 0 : Math.round((spamCount / totalComments) * 100);

  const categoryCountMap = new Map<SpamCategory, number>();
  for (const cat of SPAM_CATEGORIES) categoryCountMap.set(cat, 0);
  for (const c of normalizedClassifications) {
    if (c.isSpam && c.spamCategory) {
      categoryCountMap.set(c.spamCategory, (categoryCountMap.get(c.spamCategory) ?? 0) + 1);
    }
  }

  const spamBreakdown: SpamBreakdown[] = SPAM_CATEGORIES.map((category) => ({
    category,
    count: categoryCountMap.get(category) ?? 0,
  }));

  const bucketMap = new Map<string, { spam: number; real: number }>();
  for (let i = 0; i < comments.length; i++) {
    const key = getHourBucket(comments[i].timestamp);
    if (!bucketMap.has(key)) bucketMap.set(key, { spam: 0, real: 0 });
    const b = bucketMap.get(key)!;
    if (normalizedClassifications[i]?.isSpam) b.spam += 1;
    else b.real += 1;
  }
  const sortedKeys = [...bucketMap.keys()].sort();
  const timeline: TimelinePoint[] = sortedKeys.map((timestamp) => {
    const b = bucketMap.get(timestamp)!;
    return { timestamp, spamCount: b.spam, realCount: b.real };
  });

  const usernameCount = new Map<string, number>();
  for (let i = 0; i < comments.length; i++) {
    if (!normalizedClassifications[i]?.isSpam) continue;
    const u = comments[i].username;
    usernameCount.set(u, (usernameCount.get(u) ?? 0) + 1);
  }
  const spammerLeaderboard: Spammer[] = [...usernameCount.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([username, sc]) => ({ username, spamCount: sc }));

  const genuineComments = normalizedClassifications.filter((c) => !c.isSpam);
  const genuineTotal = genuineComments.length || 1;
  const positiveCount = genuineComments.filter((c) => c.sentiment === 'positive').length;
  const negativeCount = genuineComments.filter((c) => c.sentiment === 'negative').length;
  const neutralCount = genuineComments.filter((c) => c.sentiment === 'neutral').length;
  const sentiment: Sentiment = {
    positive: Math.round((positiveCount / genuineTotal) * 100),
    negative: Math.round((negativeCount / genuineTotal) * 100),
    neutral: Math.round((neutralCount / genuineTotal) * 100),
  };

  return {
    totalComments,
    spamCount,
    spamPercentage,
    spamBreakdown,
    timeline,
    spammerLeaderboard,
    sentiment,
    classifiedComments,
  };
}
