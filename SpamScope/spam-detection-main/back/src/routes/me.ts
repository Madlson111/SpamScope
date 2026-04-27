import { Router, Request, Response } from 'express';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Analysis } from '../models/Analysis.js';
import { requireSession } from '../middleware/auth.js';
import { detectPlatform } from '../services/platformDetector.js';
import { fetchComments } from '../services/commentFetcher.js';
import { runAnalysisForMode } from '../services/runAnalysis.js';
import { DEFAULT_MAX_COMMENTS } from '../constants/analysisLimits.js';
import type { AnalysisMode, AnalysisResult } from '../types/index.js';
import { normalizeStoredAnalysis } from '../utils/analysisDocument.js';

export const meRouter = Router();

meRouter.get('/history', requireSession, async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await User.findById(req.sessionUser!._id)
      .select('analysisHistory')
      .lean();
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const history = (user.analysisHistory ?? []).slice().reverse();
    res.json({ history });
  } catch (err) {
    console.error('History error:', err);
    res.status(500).json({ error: 'Failed to load history' });
  }
});

meRouter.get('/analyses/:id', requireSession, async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id;
    const user = await User.findById(req.sessionUser!._id).select('analysisHistory').lean();
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const inHistory = (user.analysisHistory ?? []).some((e) => e.analysisId?.toString() === id);
    if (!inHistory) {
      res.status(404).json({ error: 'Analysis not found in your history' });
      return;
    }
    const analysis = await Analysis.findById(id).lean();
    if (!analysis) {
      res.status(404).json({ error: 'Analysis not found' });
      return;
    }
    const result = normalizeStoredAnalysis(analysis as Record<string, unknown>);
    res.json(result);
  } catch (err) {
    console.error('Get analysis error:', err);
    res.status(500).json({ error: 'Failed to load analysis' });
  }
});

meRouter.post('/analyses/:id/refresh', requireSession, async (req: Request, res: Response): Promise<void> => {
  try {
    const id = req.params.id;
    const user = await User.findById(req.sessionUser!._id).select('analysisHistory').lean();
    if (!user) {
      res.status(404).json({ error: 'User not found' });
      return;
    }
    const historyEntry = (user.analysisHistory ?? []).find((e) => e.analysisId?.toString() === id);
    if (!historyEntry) {
      res.status(404).json({ error: 'Analysis not found in your history' });
      return;
    }

    const existing = await Analysis.findById(id).lean();
    const maxComments =
      existing && typeof (existing as { maxComments?: number }).maxComments === 'number'
        ? (existing as { maxComments: number }).maxComments
        : DEFAULT_MAX_COMMENTS;

    const analysisMode: AnalysisMode =
      existing &&
      typeof (existing as { analysisMode?: string }).analysisMode === 'string' &&
      ((existing as { analysisMode: string }).analysisMode === 'ml' ||
        (existing as { analysisMode: string }).analysisMode === 'ai' ||
        (existing as { analysisMode: string }).analysisMode === 'both')
        ? (existing as { analysisMode: AnalysisMode }).analysisMode
        : 'both';

    await Analysis.deleteOne({ _id: id });

    const url = historyEntry.url;
    const platform = detectPlatform(url);
    if (platform === 'unknown') {
      res.status(400).json({ error: 'Unsupported platform for refresh' });
      return;
    }

    const comments = await fetchComments(url, platform, maxComments);
    const { ml, ai, aiSkippedReason } = await runAnalysisForMode(comments, platform, analysisMode);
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
    const created = await Analysis.create(toSave);
    const newDoc = created.toObject?.() ?? (created as unknown as Record<string, unknown>);

    const priorId = new mongoose.Types.ObjectId(id);
    const updated = await User.updateOne(
      { _id: req.sessionUser!._id, 'analysisHistory.analysisId': priorId },
      {
        $set: {
          'analysisHistory.$.analysisId': created._id,
          'analysisHistory.$.cachedAt': cachedAt.toISOString(),
          'analysisHistory.$.maxComments': maxComments,
        },
      },
    );
    if (updated.matchedCount === 0) {
      console.error('Refresh: history entry not updated for analysis', id);
      res.status(500).json({ error: 'Failed to update history after refresh' });
      return;
    }

    res.json({
      ...normalizeStoredAnalysis(newDoc as unknown as Record<string, unknown>),
      cached: false,
      _id: String(created._id),
    });
  } catch (err) {
    console.error('Refresh analysis error:', err);
    res.status(500).json({ error: 'Failed to refresh analysis' });
  }
});
