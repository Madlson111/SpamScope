import type { AnalysisMode, AnalysisResult, ClassifiedComment, CommentAnalysisPayload } from '../types/index.js';
import { normalizeSpamCategory, SPAM_CATEGORIES } from '../analysis/analysisPayload.js';

function normalizeClassifiedList(raw: unknown): ClassifiedComment[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const out: ClassifiedComment[] = [];
  for (const row of raw) {
    if (!row || typeof row !== 'object') continue;
    const r = row as Record<string, unknown>;
    if (typeof r.username !== 'string' || typeof r.text !== 'string' || typeof r.timestamp !== 'string') continue;
    const isSpam = Boolean(r.isSpam);
    const spamCategory =
      isSpam && typeof r.spamCategory === 'string'
        ? normalizeSpamCategory(r.spamCategory)
        : isSpam
          ? normalizeSpamCategory(null)
          : null;
    const sentiment =
      !isSpam && (r.sentiment === 'positive' || r.sentiment === 'negative' || r.sentiment === 'neutral')
        ? r.sentiment
        : null;
    out.push({ username: r.username, text: r.text, timestamp: r.timestamp, isSpam, spamCategory, sentiment });
  }
  return out.length ? out : undefined;
}

/** Convert DB shape (including pre-refactor flat documents) into `AnalysisResult`. */
export function normalizeStoredAnalysis(raw: Record<string, unknown>): AnalysisResult {
  const url = String(raw.url ?? '');
  const maxComments = typeof raw.maxComments === 'number' ? raw.maxComments : 500;
  const platform = raw.platform as AnalysisResult['platform'];
  const cachedAt =
    typeof raw.cachedAt === 'string' ? raw.cachedAt : new Date(raw.cachedAt as Date).toISOString();

  const mode = raw.analysisMode;
  if (mode === 'ml' || mode === 'ai' || mode === 'both') {
    return {
      url,
      maxComments,
      platform,
      cachedAt,
      analysisMode: mode,
      ml: raw.ml != null && typeof raw.ml === 'object' ? (raw.ml as CommentAnalysisPayload) : null,
      ai: raw.ai != null && typeof raw.ai === 'object' ? (raw.ai as CommentAnalysisPayload) : null,
      aiSkippedReason: typeof raw.aiSkippedReason === 'string' ? raw.aiSkippedReason : undefined,
    };
  }

  const totalComments = Number(raw.totalComments ?? 0);
  const spamPercentage = Number(raw.spamPercentage ?? 0);
  const spamCount = Math.round((spamPercentage / 100) * totalComments);

  const spamBreakdownLegacy = Array.isArray(raw.spamBreakdown) ? raw.spamBreakdown : [];
  const counts = new Map<string, number>();
  for (const row of spamBreakdownLegacy) {
    if (row && typeof row === 'object' && 'category' in row && 'count' in row) {
      const cat = normalizeSpamCategory(String((row as { category: string }).category));
      counts.set(cat, (counts.get(cat) ?? 0) + Number((row as { count: number }).count));
    }
  }

  let sum = 0;
  const spamBreakdown = SPAM_CATEGORIES.map((category) => {
    const c = counts.get(category) ?? 0;
    sum += c;
    return { category, count: c };
  });
  if (sum !== spamCount && spamCount > 0) {
    const bot = spamBreakdown.find((b) => b.category === 'Bot Chains');
    if (bot) bot.count += spamCount - sum;
  }

  const ml: CommentAnalysisPayload = {
    totalComments,
    spamCount,
    spamPercentage,
    spamBreakdown,
    timeline: (raw.timeline as CommentAnalysisPayload['timeline']) ?? [],
    spammerLeaderboard: (raw.spammerLeaderboard as CommentAnalysisPayload['spammerLeaderboard']) ?? [],
    sentiment: (raw.sentiment as CommentAnalysisPayload['sentiment']) ?? {
      positive: 0,
      negative: 0,
      neutral: 100,
    },
    classifiedComments: normalizeClassifiedList(raw.classifiedComments),
  };

  return {
    url,
    maxComments,
    platform,
    cachedAt,
    analysisMode: 'ml',
    ml,
    ai: null,
  };
}
