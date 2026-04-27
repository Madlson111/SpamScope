import type { AnalysisMode } from '../types/index.js';

export function parseAnalysisModeFromBody(body: unknown): AnalysisMode {
  const m =
    typeof body === 'object' && body !== null && 'analysisMode' in body
      ? (body as { analysisMode?: unknown }).analysisMode
      : undefined;
  if (m === 'ml' || m === 'ai' || m === 'both') return m;
  return 'both';
}
