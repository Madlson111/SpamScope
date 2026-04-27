import type {
  Platform,
  RawComment,
  AnalysisMode,
  AnalysisStreamProgress,
  CommentAnalysisPayload,
} from '../types/index.js';
import { runMlAnalysis } from './aiAnalyzer.js';
import { runChatGptAnalysis } from './openaiAnalyzer.js';

export async function runAnalysisForMode(
  comments: RawComment[],
  platform: Platform,
  mode: AnalysisMode,
  onProgress?: (e: AnalysisStreamProgress) => void,
): Promise<{
  ml: CommentAnalysisPayload | null;
  ai: CommentAnalysisPayload | null;
  aiSkippedReason?: string;
}> {
  let ml: CommentAnalysisPayload | null = null;
  let ai: CommentAnalysisPayload | null = null;
  let aiSkippedReason: string | undefined;

  if (mode === 'ml' || mode === 'both') {
    const { payload } = await runMlAnalysis(comments, platform, {
      onModelProgress: onProgress,
    });
    ml = payload;
  }

  if (mode === 'ai' || mode === 'both') {
    try {
      ai = await runChatGptAnalysis(comments, onProgress);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI analysis failed';
      if (mode === 'both') {
        aiSkippedReason = msg.includes('OPENAI_API_KEY') ? 'AI unavailable (OPENAI_API_KEY not set)' : msg;
      } else {
        throw err;
      }
    }
  }

  return { ml, ai, aiSkippedReason };
}
