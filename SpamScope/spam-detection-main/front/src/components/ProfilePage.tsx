import { useCallback, useEffect, useState } from 'react';
import { getHistory, getAnalysisById, refreshAnalysis, type HistoryEntry } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { Button } from './ui/button';
import { Card, CardContent, CardHeader } from './ui/card';
import { Badge } from './ui/badge';
import { PlatformIcon } from './PlatformIcon';
import { Dashboard } from './Dashboard';
import { DEFAULT_MAX_COMMENTS } from '../lib/commentLimits';
import type { AnalysisResult, Platform } from '../types';

const platformLabels: Record<string, string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  x: 'X',
  unknown: 'Unknown',
};

function formatUrl(url: string): string {
  try {
    const u = new URL(url);
    return u.hostname + (u.pathname.length > 25 ? u.pathname.slice(0, 25) + '...' : u.pathname);
  } catch {
    return url.length > 50 ? url.slice(0, 50) + '...' : url;
  }
}

function timeSince(dateStr: string): string {
  const seconds = Math.floor((Date.now() - new Date(dateStr).getTime()) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

interface ProfilePageProps {
  onBack: () => void;
  onOpenResult: (result: AnalysisResult) => void;
}

export function ProfilePage({ onBack, onOpenResult }: ProfilePageProps) {
  const { user, refreshUser } = useAuth();
  const [history, setHistory] = useState<HistoryEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<AnalysisResult | null>(null);
  const [selectedAnalysisId, setSelectedAnalysisId] = useState<string | null>(null);
  const [loadingAnalysis, setLoadingAnalysis] = useState(false);

  const loadHistory = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await getHistory();
      setHistory(list);
    } catch {
      setError('Failed to load history');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  async function handleSelect(analysisId: string) {
    setLoadingAnalysis(true);
    setError(null);
    try {
      const result = await getAnalysisById(analysisId);
      setSelected(result);
      setSelectedAnalysisId(analysisId);
    } catch {
      setError('Failed to load analysis');
    } finally {
      setLoadingAnalysis(false);
    }
  }

  const handleReanalyzeSelected = useCallback(() => {
    if (!selectedAnalysisId) return;
    const idAtStart = selectedAnalysisId;
    void (async () => {
      setLoadingAnalysis(true);
      setError(null);
      try {
        const refreshed = await refreshAnalysis(idAtStart);
        const newAnalysisId =
          refreshed._id != null && String(refreshed._id) !== '' ? String(refreshed._id) : idAtStart;
        setSelected(refreshed);
        setSelectedAnalysisId(newAnalysisId);
        setHistory((prev) =>
          prev.map((entry) =>
            entry.analysisId === idAtStart
              ? {
                  ...entry,
                  analysisId: newAnalysisId,
                  cachedAt: refreshed.cachedAt,
                  maxComments: refreshed.maxComments ?? entry.maxComments ?? DEFAULT_MAX_COMMENTS,
                }
              : entry
          )
        );
        refreshUser();
      } catch {
        setError('Failed to refresh analysis');
      } finally {
        setLoadingAnalysis(false);
      }
    })();
  }, [selectedAnalysisId, refreshUser]);

  function handleOpenInAnalyzer(entry: HistoryEntry, e: React.MouseEvent) {
    e.stopPropagation();
    setLoadingAnalysis(true);
    getAnalysisById(entry.analysisId)
      .then((result) => {
        onOpenResult(result);
      })
      .catch(() => {
        setError('Failed to load analysis');
      })
      .finally(() => {
        setLoadingAnalysis(false);
      });
  }

  if (selected) {
    return (
      <div className="min-h-screen px-4 sm:px-6 py-8">
        <div className="max-w-7xl mx-auto">
          {error && <p className="text-danger text-sm mb-4">{error}</p>}
          <div className="flex flex-wrap items-center gap-3 mb-6">
            <button
              type="button"
              onClick={() => {
                setSelected(null);
                setSelectedAnalysisId(null);
                setError(null);
              }}
              className="inline-flex items-center gap-1.5 text-sm text-txt-tertiary hover:text-accent transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5" />
                <path d="M12 19l-7-7 7-7" />
              </svg>
              Back to profile
            </button>
            <button
              type="button"
              onClick={onBack}
              className="text-sm text-txt-tertiary hover:text-accent transition-colors"
            >
              Home
            </button>
          </div>
          <Dashboard result={selected} cached={false} onReanalyze={handleReanalyzeSelected} />
        </div>
        {loadingAnalysis && (
          <div className="fixed inset-0 bg-bg-primary/60 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="flex items-center gap-3 bg-bg-card border border-border-primary rounded-xl px-6 py-4 shadow-lg">
              <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <span className="text-txt-secondary text-sm">Loading analysis...</span>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-screen px-4 sm:px-6 py-8">
      <div className="max-w-3xl mx-auto">
        {/* Profile Card */}
        <Card className="mb-8">
          <CardContent className="p-6">
            <div className="flex items-center gap-4">
              <div className="w-14 h-14 rounded-full bg-accent/10 flex items-center justify-center shrink-0">
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="text-accent">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
              </div>
              <div className="flex-1 min-w-0">
                <h2 className="text-xl font-semibold text-txt-primary">{user?.name ?? 'User'}</h2>
                {user?.email && (
                  <p className="text-sm text-txt-tertiary mt-0.5">{user.email}</p>
                )}
                <div className="flex flex-wrap items-center gap-3 mt-1">
                  <span className="text-sm text-txt-tertiary">
                    {history.length} {history.length === 1 ? 'analysis' : 'analyses'} saved
                  </span>
                  {user?.createdAt && (
                    <span className="text-sm text-txt-muted">
                      Member since {new Date(user.createdAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
              <Button variant="outline" size="sm" onClick={onBack}>
                Home
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* Search History */}
        <h3 className="text-lg font-semibold text-txt-primary mb-4">Search History</h3>

        {loading && (
          <div className="space-y-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="h-24 bg-bg-tertiary rounded-xl animate-pulse" />
            ))}
          </div>
        )}

        {error && (
          <p className="text-danger text-sm mb-4">{error}</p>
        )}

        {!loading && history.length === 0 && !error && (
          <Card>
            <CardContent className="py-12">
              <div className="text-center">
                <div className="w-12 h-12 rounded-xl bg-bg-tertiary flex items-center justify-center mx-auto mb-4">
                  <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-txt-muted">
                    <circle cx="11" cy="11" r="8" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                </div>
                <p className="text-txt-tertiary mb-2">No analyses yet</p>
                <p className="text-txt-muted text-sm">Analyze a URL to see it here.</p>
                <Button size="sm" className="mt-4" onClick={onBack}>
                  Analyze a URL
                </Button>
              </div>
            </CardContent>
          </Card>
        )}

        {!loading && history.length > 0 && (
          <div className="space-y-3">
            {history.map((entry) => (
              <Card
                key={entry.analysisId}
                className="cursor-pointer hover:shadow-md transition-all duration-200 hover:border-accent/30"
                onClick={() => handleSelect(entry.analysisId)}
              >
                <CardHeader className="py-3 px-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <PlatformIcon platform={entry.platform as Platform} size={18} />
                      <Badge variant={entry.platform === 'unknown' ? 'unknown' : (entry.platform as 'youtube' | 'instagram' | 'tiktok' | 'x')}>
                        {platformLabels[entry.platform] ?? entry.platform}
                      </Badge>
                      <span className="text-xs text-txt-muted">
                        {timeSince(entry.cachedAt)}
                        <span className="text-txt-muted/80"> · max {entry.maxComments ?? DEFAULT_MAX_COMMENTS}</span>
                      </span>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={(e) => handleOpenInAnalyzer(entry, e)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs text-txt-tertiary hover:text-accent hover:bg-accent/5 rounded-md transition-colors"
                        title="Open in analyzer view"
                      >
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                          <polyline points="15 3 21 3 21 9" />
                          <line x1="10" y1="14" x2="21" y2="3" />
                        </svg>
                        Open
                      </button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="py-0 pb-3 px-4">
                  <div className="flex items-center gap-1.5">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-txt-muted shrink-0">
                      <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
                      <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
                    </svg>
                    <span className="font-mono text-sm text-txt-secondary truncate" title={entry.url}>
                      {formatUrl(entry.url)}
                    </span>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}

        {loadingAnalysis && (
          <div className="fixed inset-0 bg-bg-primary/60 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="flex items-center gap-3 bg-bg-card border border-border-primary rounded-xl px-6 py-4 shadow-lg">
              <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <span className="text-txt-secondary text-sm">Loading analysis...</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
