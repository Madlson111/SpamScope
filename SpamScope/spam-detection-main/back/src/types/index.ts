export type Platform = 'youtube' | 'instagram' | 'tiktok' | 'x' | 'unknown';

/** Spam buckets used in charts and classifiers (crypto/NFT promos map into Self-Promotion). */
export type SpamCategory = 'Phishing Links' | 'Bot Chains' | 'Self-Promotion';

export type SentimentLabel = 'positive' | 'negative' | 'neutral';

export type AnalysisMode = 'ml' | 'ai' | 'both';

export interface SpamBreakdown {
  category: SpamCategory;
  count: number;
}

export interface TimelinePoint {
  timestamp: string;
  spamCount: number;
  realCount: number;
}

export interface Spammer {
  username: string;
  spamCount: number;
}

export interface Sentiment {
  positive: number;
  negative: number;
  neutral: number;
}

export interface RawComment {
  username: string;
  text: string;
  timestamp: string;
}

export interface ClassifiedComment {
  username: string;
  text: string;
  timestamp: string;
  isSpam: boolean;
  spamCategory: SpamCategory | null;
  sentiment: SentimentLabel | null;
}

/** One engine’s output (ML or AI). */
export interface CommentAnalysisPayload {
  totalComments: number;
  /** Count of comments marked spam; category counts in spamBreakdown sum to this. */
  spamCount: number;
  spamPercentage: number;
  spamBreakdown: SpamBreakdown[];
  timeline: TimelinePoint[];
  spammerLeaderboard: Spammer[];
  sentiment: Sentiment;
  classifiedComments?: ClassifiedComment[];
}

export interface AnalysisResult {
  url: string;
  /** Upper bound on comments fetched and analyzed for this run. */
  maxComments: number;
  platform: Platform;
  cachedAt: string;
  analysisMode: AnalysisMode;
  ml: CommentAnalysisPayload | null;
  ai: CommentAnalysisPayload | null;
  /** Present when user asked for AI but it could not run (e.g. missing API key). */
  aiSkippedReason?: string;
}

/** Progress events for SSE streaming during a fresh analysis (not emitted for cache hits beyond cache_hit). */
export type AnalysisStreamProgress =
  | { step: 'cache_hit' }
  | { step: 'fetch_comments' }
  | { step: 'spam_model'; commentIndex: number; totalComments: number }
  | { step: 'sentiment_model'; commentIndex: number; totalComments: number }
  | { step: 'spam_category_model'; commentIndex: number; totalComments: number }
  | { step: 'ai_batch'; batchIndex: number; totalBatches: number };
