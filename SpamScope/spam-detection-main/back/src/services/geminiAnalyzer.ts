import type { RawComment, AnalysisStreamProgress, CommentAnalysisPayload } from '../types/index.js';
import { buildCommentAnalysisPayload, normalizeSpamCategory } from '../analysis/analysisPayload.js';
import { classifyCommentsWithGemini } from './geminiClient.js';

export async function runGeminiAnalysis(
  comments: RawComment[],
  onProgress?: (p: AnalysisStreamProgress) => void,
): Promise<CommentAnalysisPayload> {
  const rows = await classifyCommentsWithGemini(comments, (batchIndex, totalBatches) => {
    onProgress?.({ step: 'ai_batch', batchIndex, totalBatches });
  });

  const normalized = rows.map((c) => ({
    isSpam: c.isSpam,
    spamCategory: c.isSpam ? normalizeSpamCategory(c.spamCategory ?? undefined) : null,
    sentiment: c.isSpam ? null : c.sentiment,
  }));

  return buildCommentAnalysisPayload(comments, normalized);
}
