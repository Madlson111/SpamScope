import { useState, useEffect } from 'react';
import { Card, CardContent } from './ui/card';
import { Badge } from './ui/badge';
import { PlatformIcon } from './PlatformIcon';
import { AnalysisPanels } from './AnalysisPanels';
import { DEFAULT_MAX_COMMENTS } from '../lib/commentLimits';
import type { AnalysisResult } from '../types';

interface DashboardProps {
  result: AnalysisResult;
  cached: boolean;
  onReanalyze?: () => void;
}

const platformLabels: Record<AnalysisResult['platform'], string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  x: 'X',
  unknown: 'Unknown',
};

function formatUrl(url: string): { domain: string; path: string } {
  try {
    const u = new URL(url);
    return { domain: u.hostname, path: u.pathname.length > 30 ? u.pathname.slice(0, 30) + '...' : u.pathname };
  } catch {
    return { domain: url.length > 40 ? url.slice(0, 40) + '...' : url, path: '' };
  }
}

type EngineTab = 'ml' | 'ai';

export function Dashboard({ result, cached, onReanalyze }: DashboardProps) {
  const { domain, path } = formatUrl(result.url);
  const cap = result.maxComments ?? DEFAULT_MAX_COMMENTS;

  const canMl = result.ml != null;
  const canAi = result.ai != null;
  const [tab, setTab] = useState<EngineTab>(() => (canMl ? 'ml' : 'ai'));

  useEffect(() => {
    if (!canMl && canAi) setTab('ai');
    if (canMl && !canAi) setTab('ml');
  }, [canMl, canAi]);

  const activeSlice = tab === 'ml' ? result.ml : result.ai;

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden">
        <CardContent className="px-4 py-3 sm:px-5 sm:py-3.5">
          <div className="flex flex-wrap items-center content-center gap-x-3 gap-y-2.5 sm:gap-x-4">
            <div
              className="flex shrink-0 items-center gap-2"
              title={platformLabels[result.platform]}
            >
              <PlatformIcon platform={result.platform} size={20} aria-hidden />
              {result.platform === 'unknown' ? (
                <Badge variant="unknown">{platformLabels.unknown}</Badge>
              ) : (
                <span className="sr-only">{platformLabels[result.platform]}</span>
              )}
            </div>

            <span className="hidden h-5 w-px shrink-0 bg-border-primary sm:block" aria-hidden />

            <a
              href={result.url}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex min-w-0 max-w-full flex-1 basis-full items-center gap-2 text-sm text-txt-secondary hover:text-accent transition-colors sm:basis-auto sm:max-w-md md:max-w-xl"
              title={result.url}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0 text-txt-secondary opacity-80 group-hover:text-accent group-hover:opacity-100 transition-colors"
                aria-hidden
              >
                <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
                <polyline points="15 3 21 3 21 9" />
                <line x1="10" y1="14" x2="21" y2="3" />
              </svg>
              <span className="min-w-0 truncate font-mono text-xs tabular-nums sm:text-sm">
                <span className="text-txt-secondary">{domain}</span>
                <span className="text-txt-secondary/90">{path}</span>
              </span>
            </a>

            <span className="hidden h-5 w-px shrink-0 bg-border-primary sm:block" aria-hidden />

            <div className="flex shrink-0 items-center gap-2 text-sm text-txt-secondary">
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="shrink-0 text-txt-secondary opacity-80"
                aria-hidden
              >
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              <span>
                {(result.ml ?? result.ai)?.totalComments ?? 0}{' '}
                {(result.ml ?? result.ai)?.totalComments === 1 ? 'comment' : 'comments'}
                <span className="text-txt-muted font-sans"> · max {cap}</span>
              </span>
            </div>

            {(cached || onReanalyze) && (
              <div className="flex w-full flex-wrap items-center gap-2 border-t border-border-primary pt-2.5 sm:ml-auto sm:w-auto sm:border-0 sm:pt-0 sm:pl-2">
                {cached && <Badge variant="default">Cached</Badge>}
                <Badge variant="default" className="text-[10px]">
                  Mode: {result.analysisMode}
                </Badge>
                {onReanalyze && (
                  <button
                    type="button"
                    onClick={onReanalyze}
                    className="inline-flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs font-medium text-txt-secondary hover:bg-bg-hover hover:text-accent transition-colors"
                    title="Fetch fresh data and re-analyze"
                  >
                    <svg
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden
                    >
                      <polyline points="23 4 23 10 17 10" />
                      <path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10" />
                    </svg>
                    Re-analyze
                  </button>
                )}
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      {result.aiSkippedReason && (
        <p className="text-sm text-warning border border-border-primary rounded-lg px-3 py-2 bg-bg-card">
          AI pass skipped: {result.aiSkippedReason}
        </p>
      )}

      {(canMl || canAi) && (
        <div className="flex flex-wrap gap-2 border-b border-border-primary pb-1">
          <button
            type="button"
            disabled={!canMl}
            onClick={() => canMl && setTab('ml')}
            className={[
              'rounded-t-lg px-4 py-2 text-sm font-medium transition-colors',
              tab === 'ml' && canMl
                ? 'bg-bg-card border border-b-0 border-border-primary text-txt-primary -mb-px'
                : 'text-txt-tertiary hover:text-txt-secondary',
              !canMl ? 'opacity-40 cursor-not-allowed' : '',
            ].join(' ')}
          >
            ML analysis
            <span className="block text-[10px] font-normal text-txt-muted">Hugging Face models</span>
          </button>
          <button
            type="button"
            disabled={!canAi}
            onClick={() => canAi && setTab('ai')}
            className={[
              'rounded-t-lg px-4 py-2 text-sm font-medium transition-colors',
              tab === 'ai' && canAi
                ? 'bg-bg-card border border-b-0 border-border-primary text-txt-primary -mb-px'
                : 'text-txt-tertiary hover:text-txt-secondary',
              !canAi ? 'opacity-40 cursor-not-allowed' : '',
            ].join(' ')}
          >
            AI analysis
            <span className="block text-[10px] font-normal text-txt-muted">Gemini</span>
          </button>
        </div>
      )}

      {activeSlice ? (
        <AnalysisPanels slice={activeSlice} />
      ) : (
        <p className="text-sm text-txt-muted">No results for this engine.</p>
      )}
    </div>
  );
}
