import { Router, Request, Response } from 'express';
import { getSpamScores } from '../services/huggingFaceClient.js';

export type ExtensionLabel = 'spam' | 'maybe-spam' | 'clean';

interface ExtensionComment {
  id: string;
  text: string;
  username?: string;
}

interface ClassifyRequestBody {
  comments: ExtensionComment[];
}

export interface ExtensionVerdict {
  id: string;
  label: ExtensionLabel;
  confidence: number;
  reason: string;
}

/** Bands are deliberately wide so the UI errs on "maybe" rather than "hide". */
const SPAM_HIGH = 0.80;
const SPAM_LOW = 0.45;
const MAX_BATCH = 50;

/**
 * Fallback scorer used when Hugging Face is unreachable or misconfigured. Shares the
 * same signal shape as the `aiAnalyzer` heuristic but collapses to a 0..1 pseudo-score
 * so the calling banding logic is identical in both code paths.
 */
function heuristicSpamScore(text: string): number {
  const t = (text ?? '').toLowerCase();
  if (!t) return 0;

  let score = 0;
  if (/https?:\/\/|bit\.ly|t\.co|tinyurl\./i.test(t)) score += 0.5;
  if (/crypto|nft|bitcoin|ethereum|giveaway|investment|passive income|earn \$|крипт|биткоин/i.test(t)) score += 0.4;
  if (/(subscribe|follow me|check my|link in bio|dm me|check out my|подпиш|ссылка в профиле)/i.test(t)) score += 0.35;
  if ((t.match(/@\w+/g)?.length ?? 0) >= 4) score += 0.5;
  if (/^(.)\1{7,}$/.test(t.replace(/\s/g, ''))) score += 0.4;

  return Math.min(score, 0.99);
}

function bandScore(score: number): { label: ExtensionLabel; reason: string } {
  if (score >= SPAM_HIGH) {
    return {
      label: 'spam',
      reason: `High spam confidence (${score.toFixed(2)}).`,
    };
  }
  if (score >= SPAM_LOW) {
    return {
      label: 'maybe-spam',
      reason: 'Looks suspicious. Review carefully before trusting.',
    };
  }
  return { label: 'clean', reason: '' };
}

function parseComments(body: unknown): ExtensionComment[] {
  if (!body || typeof body !== 'object') return [];
  const arr = (body as { comments?: unknown }).comments;
  if (!Array.isArray(arr)) return [];

  const out: ExtensionComment[] = [];
  for (const raw of arr) {
    if (!raw || typeof raw !== 'object') continue;
    const id = String((raw as ExtensionComment).id ?? '').trim();
    if (!id) continue;
    const text = String((raw as ExtensionComment).text ?? '');
    const rawUsername = (raw as ExtensionComment).username;
    const parsed: ExtensionComment = { id, text };
    if (typeof rawUsername === 'string' && rawUsername.length > 0) {
      parsed.username = rawUsername;
    }
    out.push(parsed);
  }
  return out;
}

export const extensionRouter = Router();

extensionRouter.post('/extension/classify', async (req: Request, res: Response): Promise<void> => {
  try {
    const comments = parseComments(req.body as ClassifyRequestBody | undefined);
    if (!comments.length) {
      res.json({ results: [] });
      return;
    }
    if (comments.length > MAX_BATCH) {
      res.status(413).json({ error: `Batch too large; max ${MAX_BATCH} comments per request.` });
      return;
    }

    const texts = comments.map((c) => c.text);

    let scores: number[];
    try {
      scores = await getSpamScores(texts);
    } catch (err) {
      console.warn('HF spam scoring unavailable, using heuristic:', err);
      scores = texts.map(heuristicSpamScore);
    }

    const results: ExtensionVerdict[] = comments.map((c, i) => {
      const raw = scores[i];
      const score = Number.isFinite(raw) ? (raw as number) : heuristicSpamScore(c.text);
      const { label, reason } = bandScore(score);
      return {
        id: c.id,
        label,
        confidence: Number(score.toFixed(3)),
        reason,
      };
    });

    res.json({ results });
  } catch (err) {
    console.error('extension/classify error:', err);
    res.status(500).json({
      error: err instanceof Error ? err.message : 'Classification failed',
    });
  }
});
