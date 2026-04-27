import type { RawComment, AnalysisStreamProgress, CommentAnalysisPayload } from '../types/index.js';
import { buildCommentAnalysisPayload, normalizeSpamCategory } from '../analysis/analysisPayload.js';
import { classifyCommentsWithOpenAI } from './openaiClient.js';

export async function runChatGptAnalysis(
  comments: RawComment[],
  onProgress?: (p: AnalysisStreamProgress) => void,
): Promise<CommentAnalysisPayload> {
  const rows = await classifyCommentsWithOpenAI(comments, (batchIndex, totalBatches) => {
    onProgress?.({ step: 'ai_batch', batchIndex, totalBatches });
  });

  const normalized = rows.map((c) => ({
    isSpam: c.isSpam,
    spamCategory: c.isSpam ? normalizeSpamCategory(c.spamCategory ?? undefined) : null,
    sentiment: c.isSpam ? null : c.sentiment,
  }));

  return buildCommentAnalysisPayload(comments, normalized);
}

