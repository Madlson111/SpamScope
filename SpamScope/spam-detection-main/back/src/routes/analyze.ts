import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { Analysis } from '../models/Analysis.js';
import { User } from '../models/User.js';
import { detectPlatform } from '../services/platformDetector.js';
import { fetchComments } from '../services/commentFetcher.js';
import { runAnalysisForMode } from '../services/runAnalysis.js';
import { DEFAULT_MAX_COMMENTS, parseMaxCommentsFromBody } from '../constants/analysisLimits.js';
import { parseAnalysisModeFromBody } from '../constants/analysisMode.js';
import type { AnalysisResult, AnalysisStreamProgress, AnalysisMode } from '../types/index.js';
import { normalizeStoredAnalysis } from '../utils/analysisDocument.js';

export const analyzeRouter = Router();

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

type AnalysisLean = Record<string, unknown> & { _id?: unknown };

function isMongoDuplicateKey(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'code' in err &&
    (err as { code: number }).code === 11_000
  );
}

function streamErrorMessage(err: unknown): string {
  if (err instanceof Error && err.message) return err.message;
  return 'Analysis failed. Please try again.';
}

/** Insert analysis; retry if Mongo still has a legacy unique index on `url` only. */
async function persistNewAnalysis(toSave: AnalysisResult): Promise<AnalysisLean> {
  try {
    const created = await Analysis.create(toSave);
    return (created.toObject?.() ?? created) as unknown as AnalysisLean;
  } catch (err) {
    if (!isMongoDuplicateKey(err)) throw err;
    console.warn(
      'Analysis.create duplicate key (often legacy url-only unique index). Replacing documents for this URL.',
    );
    // If the DB still has a legacy UNIQUE index on `url` (e.g. `url_1`), we must delete ALL rows
    // with this url, regardless of analysisMode/maxComments, otherwise the insert will still fail.
    await Analysis.deleteMany({ url: toSave.url });
    const created = await Analysis.create(toSave);
    return (created.toObject?.() ?? created) as unknown as AnalysisLean;
  }
}

async function findCachedAnalysis(
  url: string,
  maxComments: number,
  analysisMode: AnalysisMode,
): Promise<AnalysisLean | null> {
  let doc = (await Analysis.findOne({ url, maxComments, analysisMode }).lean()) as AnalysisLean | null;

  if (!doc && maxComments === DEFAULT_MAX_COMMENTS) {
    doc = (await Analysis.findOne({
      url,
      analysisMode,
      $or: [{ maxComments: { $exists: false } }, { maxComments: DEFAULT_MAX_COMMENTS }],
    }).lean()) as AnalysisLean | null;
  }

  /** Pre-refactor documents: flat metrics, no nested `ml`. */
  if (!doc && analysisMode !== 'ai') {
    doc = (await Analysis.findOne({ url, maxComments, ml: { $exists: false } }).lean()) as AnalysisLean | null;
  }
  if (!doc && analysisMode !== 'ai' && maxComments === DEFAULT_MAX_COMMENTS) {
    doc = (await Analysis.findOne({
      url,
      ml: { $exists: false },
      $or: [{ maxComments: { $exists: false } }, { maxComments: DEFAULT_MAX_COMMENTS }],
    }).lean()) as AnalysisLean | null;
  }

  return doc;
}

async function syncUserHistory(
  req: Request,
  analysisDoc: AnalysisLean,
  result: AnalysisResult,
): Promise<void> {
  if (!req.sessionUser || !analysisDoc._id) return;

  const userId = req.sessionUser._id;
  const user = await User.findById(userId);
  if (!user) return;

  const limit = result.maxComments;
  const hist = user.analysisHistory ?? [];
  const idx = hist.findIndex((e) => e.url === result.url && (e.maxComments ?? DEFAULT_MAX_COMMENTS) === limit);

  const oid = analysisDoc._id as mongoose.Types.ObjectId;

  if (idx === -1) {
    hist.push({
      analysisId: oid,
      url: result.url,
      platform: result.platform,
      cachedAt: result.cachedAt,
      maxComments: limit,
    });
  } else {
    hist[idx].analysisId = oid;
    hist[idx].cachedAt = result.cachedAt;
    hist[idx].maxComments = limit;
  }

  user.analysisHistory = hist;
  try {
    await user.save();
  } catch (err) {
    console.error('syncUserHistory: failed to save user history (analysis still stored):', err);
  }
}

function toResult(analysisDoc: AnalysisLean): AnalysisResult {
  return normalizeStoredAnalysis(analysisDoc);
}

type ExecuteOutcome =
  | { ok: true; result: AnalysisResult; cached: boolean; analysisDoc: AnalysisLean }
  | { ok: false; status: number; error: string };

async function executeAnalyze(
  req: Request,
  url: string,
  forceRefresh: boolean,
  maxComments: number,
  analysisMode: AnalysisMode,
  onProgress?: (e: AnalysisStreamProgress) => void,
): Promise<ExecuteOutcome> {
  const safeProgress = onProgress
    ? (e: AnalysisStreamProgress) => {
        try {
          onProgress(e);
        } catch (writeErr) {
          console.warn('Progress event skipped (SSE client may have disconnected):', writeErr);
        }
      }
    : undefined;

  let analysisDoc = await findCachedAnalysis(url, maxComments, analysisMode);

  if (analysisDoc && !forceRefresh) {
    const cachedTime = new Date(String(analysisDoc.cachedAt)).getTime();
    const isExpired = Date.now() - cachedTime > CACHE_TTL_MS;
    if (isExpired) {
      await Analysis.deleteOne({ _id: analysisDoc._id });
      analysisDoc = null;
    }
  }

  if (forceRefresh && analysisDoc) {
    await Analysis.deleteOne({ _id: analysisDoc._id });
    analysisDoc = null;
  }

  const fromCache = !!analysisDoc;

  if (analysisDoc && fromCache) {
    onProgress?.({ step: 'cache_hit' });
  }

  if (!analysisDoc) {
    const platform = detectPlatform(url);
    if (platform === 'unknown') {
      return { ok: false, status: 400, error: 'Unsupported platform' };
    }

    onProgress?.({ step: 'fetch_comments' });
    const comments = await fetchComments(url, platform, maxComments);

    let ml;
    let ai;
    let aiSkippedReason: string | undefined;
    try {
      ({ ml, ai, aiSkippedReason } = await runAnalysisForMode(comments, platform, analysisMode, safeProgress));
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Analysis failed';
      const isAiKey = message.includes('OPENAI_API_KEY');
      return {
        ok: false,
        status: analysisMode === 'ai' && isAiKey ? 503 : 500,
        error:
          analysisMode === 'ai' && isAiKey
            ? 'AI analysis requires OPENAI_API_KEY on the server.'
            : message,
      };
    }

    const cachedAt = new Date();
    const toSave: AnalysisResult = {
      url,
      maxComments,
      platform,
      cachedAt: cachedAt.toISOString(),
      analysisMode,
      ml,
      ai,
      aiSkippedReason,
    };

    analysisDoc = await persistNewAnalysis(toSave);
  }

  const result = toResult(analysisDoc);
  await syncUserHistory(req, analysisDoc, result);

  return { ok: true, result, cached: fromCache, analysisDoc };
}

function writeSse(res: Response, event: string, data: unknown): void {
  res.write(`event: ${event}\n`);
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

analyzeRouter.post('/analyze', async (req: Request, res: Response): Promise<void> => {
  try {
    const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
    const forceRefresh = req.body?.forceRefresh === true;
    if (!url) {
      res.status(400).json({ error: 'URL is required' });
      return;
    }

    const maxComments = parseMaxCommentsFromBody(req.body);
    const analysisMode = parseAnalysisModeFromBody(req.body);

    const outcome = await executeAnalyze(req, url, forceRefresh, maxComments, analysisMode);
    if (!outcome.ok) {
      res.status(outcome.status).json({ error: outcome.error });
      return;
    }

    res.json({ ...outcome.result, cached: outcome.cached });
  } catch (err) {
    console.error('Analyze error:', err);
    res.status(500).json({ error: streamErrorMessage(err) });
  }
});

analyzeRouter.post('/analyze/stream', async (req: Request, res: Response): Promise<void> => {
  const url = typeof req.body?.url === 'string' ? req.body.url.trim() : '';
  const forceRefresh = req.body?.forceRefresh === true;
  if (!url) {
    res.status(400).json({ error: 'URL is required' });
    return;
  }

  const maxComments = parseMaxCommentsFromBody(req.body);
  const analysisMode = parseAnalysisModeFromBody(req.body);

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  res.flushHeaders?.();

  try {
    const outcome = await executeAnalyze(req, url, forceRefresh, maxComments, analysisMode, (p) =>
      writeSse(res, 'progress', p),
    );
    if (!outcome.ok) {
      writeSse(res, 'error', { error: outcome.error, status: outcome.status });
      res.end();
      return;
    }
    writeSse(res, 'complete', { ...outcome.result, cached: outcome.cached });
    res.end();
  } catch (err) {
    console.error('Analyze stream error:', err);
    const message = streamErrorMessage(err);
    writeSse(res, 'error', { error: message, status: 500 });
    res.end();
  }
});
