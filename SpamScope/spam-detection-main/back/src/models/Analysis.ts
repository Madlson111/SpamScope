import mongoose, { Schema } from 'mongoose';
import type {
  AnalysisResult,
  SpamBreakdown,
  TimelinePoint,
  Spammer,
  Sentiment,
  ClassifiedComment,
  CommentAnalysisPayload,
} from '../types/index.js';

const SpamBreakdownSchema = new Schema<SpamBreakdown>({
  category: { type: String, required: true },
  count: { type: Number, required: true },
});

const TimelinePointSchema = new Schema<TimelinePoint>({
  timestamp: { type: String, required: true },
  spamCount: { type: Number, required: true },
  realCount: { type: Number, required: true },
});

const SpammerSchema = new Schema<Spammer>({
  username: { type: String, required: true },
  spamCount: { type: Number, required: true },
});

const SentimentSchema = new Schema<Sentiment>({
  positive: { type: Number, required: true },
  negative: { type: Number, required: true },
  neutral: { type: Number, required: true },
});

const ClassifiedCommentSchema = new Schema<ClassifiedComment>({
  username: { type: String, required: true },
  text: { type: String, required: true },
  timestamp: { type: String, required: true },
  isSpam: { type: Boolean, required: true },
  spamCategory: { type: String, default: null },
  sentiment: { type: String, default: null },
});

const CommentAnalysisPayloadSchema = new Schema<CommentAnalysisPayload>(
  {
    totalComments: { type: Number, required: true },
    spamCount: { type: Number, required: true },
    spamPercentage: { type: Number, required: true },
    spamBreakdown: { type: [SpamBreakdownSchema], required: true },
    timeline: { type: [TimelinePointSchema], required: true },
    spammerLeaderboard: { type: [SpammerSchema], required: true },
    sentiment: { type: SentimentSchema, required: true },
    classifiedComments: { type: [ClassifiedCommentSchema], default: undefined },
  },
  { _id: false },
);

const AnalysisSchema = new Schema<AnalysisResult>({
  url: { type: String, required: true },
  maxComments: { type: Number, required: true, default: 500 },
  platform: { type: String, required: true },
  cachedAt: { type: String, required: true },
  analysisMode: { type: String, required: true },
  ml: { type: CommentAnalysisPayloadSchema, default: null },
  ai: { type: CommentAnalysisPayloadSchema, default: null },
  aiSkippedReason: { type: String, required: false },
});

AnalysisSchema.index({ url: 1, maxComments: 1, analysisMode: 1 }, { unique: true });

export const Analysis = mongoose.model<AnalysisResult>('Analysis', AnalysisSchema);
