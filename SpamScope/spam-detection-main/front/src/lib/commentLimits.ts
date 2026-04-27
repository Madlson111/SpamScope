/** Keep in sync with `back/src/constants/analysisLimits.ts`. */
export const DEFAULT_MAX_COMMENTS = 500;

export const PRESET_MAX_COMMENTS = [500, 1000, 1500] as const;

export const MIN_MAX_COMMENTS = 50;
export const MAX_MAX_COMMENTS = 2000;

export function clampMaxComments(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_MAX_COMMENTS;
  return Math.max(MIN_MAX_COMMENTS, Math.min(MAX_MAX_COMMENTS, Math.round(n)));
}
