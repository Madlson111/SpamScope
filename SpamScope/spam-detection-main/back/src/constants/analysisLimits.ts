/** Default when the client omits `maxComments` (matches previous hard-coded cap). */
export const DEFAULT_MAX_COMMENTS = 500;

export const PRESET_MAX_COMMENTS = [500, 1000, 1500] as const;

export const MIN_MAX_COMMENTS = 50;
export const MAX_MAX_COMMENTS = 2000;

export function clampMaxComments(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_MAX_COMMENTS;
  return Math.max(MIN_MAX_COMMENTS, Math.min(MAX_MAX_COMMENTS, Math.round(n)));
}

export function parseMaxCommentsFromBody(body: unknown): number {
  if (typeof body !== 'object' || body === null) return DEFAULT_MAX_COMMENTS;
  const raw = (body as { maxComments?: unknown }).maxComments;
  if (raw === undefined || raw === null) return DEFAULT_MAX_COMMENTS;
  const n = typeof raw === 'number' ? raw : typeof raw === 'string' ? parseInt(String(raw).trim(), 10) : NaN;
  return clampMaxComments(n);
}
