export type Platform = 'youtube' | 'instagram' | 'tiktok' | 'x' | 'unknown';

/** Crypto/NFT-style promos are grouped under Self-Promotion (no separate crypto bucket). */
export type SpamCategory = 'Phishing Links' | 'Bot Chains' | 'Self-Promotion';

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

export interface ClassifiedComment {
  username: string;
  text: string;
  timestamp: string;
  isSpam: boolean;
  spamCategory: SpamCategory | null;
  sentiment: 'positive' | 'negative' | 'neutral' | null;
}

export interface CommentAnalysisPayload {
  totalComments: number;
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
  maxComments: number;
  platform: Platform;
  cachedAt: string;
  analysisMode: AnalysisMode;
  ml: CommentAnalysisPayload | null;
  ai: CommentAnalysisPayload | null;
  aiSkippedReason?: string;
}

/** Mirrors backend SSE `progress` events during analysis. */
export type AnalysisStreamProgress =
  | { step: 'cache_hit' }
  | { step: 'fetch_comments' }
  | { step: 'spam_model'; commentIndex: number; totalComments: number }
  | { step: 'sentiment_model'; commentIndex: number; totalComments: number }
  | { step: 'spam_category_model'; commentIndex: number; totalComments: number }
  | { step: 'ai_batch'; batchIndex: number; totalBatches: number };
