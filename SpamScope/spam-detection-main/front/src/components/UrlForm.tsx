import { useState, FormEvent } from 'react';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Badge } from './ui/badge';
import { PlatformIcon } from './PlatformIcon';
import { Alert, AlertDescription } from './ui/alert';
import { detectPlatform } from '../lib/platformDetector';
import {
  PRESET_MAX_COMMENTS,
  DEFAULT_MAX_COMMENTS,
  MIN_MAX_COMMENTS,
  MAX_MAX_COMMENTS,
  clampMaxComments,
} from '../lib/commentLimits';
import type { AnalysisMode, Platform } from '../types';

interface UrlFormProps {
  onSubmit: (url: string, maxComments: number, analysisMode: AnalysisMode) => void;
  loading: boolean;
  error: string | null;
}

const platformLabels: Record<Platform, string> = {
  youtube: 'YouTube',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  x: 'X',
  unknown: 'Unknown',
};

type LimitChoice = (typeof PRESET_MAX_COMMENTS)[number] | 'custom';

const ANALYSIS_MODES: { id: AnalysisMode; label: string; hint: string }[] = [
  { id: 'both', label: 'ML + AI', hint: 'Compare both engines' },
  { id: 'ml', label: 'ML only', hint: 'Hugging Face' },
  { id: 'ai', label: 'AI only', hint: 'Gemini' },
];

export function UrlForm({ onSubmit, loading, error }: UrlFormProps) {
  const [url, setUrl] = useState('');
  const [limitChoice, setLimitChoice] = useState<LimitChoice>(DEFAULT_MAX_COMMENTS as LimitChoice);
  const [customLimit, setCustomLimit] = useState(String(DEFAULT_MAX_COMMENTS));
  const [analysisMode, setAnalysisMode] = useState<AnalysisMode>('both');
  const [localError, setLocalError] = useState<string | null>(null);

  const platform = detectPlatform(url);

  function resolveMaxComments(): number | null {
    if (limitChoice !== 'custom') return limitChoice;
    const n = parseInt(customLimit.trim(), 10);
    if (!Number.isFinite(n)) return null;
    return clampMaxComments(n);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLocalError(null);
    const trimmed = url.trim();
    if (!trimmed) return;

    if (limitChoice === 'custom') {
      const raw = parseInt(customLimit.trim(), 10);
      if (!Number.isFinite(raw)) {
        setLocalError('Enter a valid number for the custom limit.');
        return;
      }
      if (raw < MIN_MAX_COMMENTS || raw > MAX_MAX_COMMENTS) {
        setLocalError(`Custom limit must be between ${MIN_MAX_COMMENTS} and ${MAX_MAX_COMMENTS}.`);
        return;
      }
    }

    const max = resolveMaxComments();
    if (max == null) {
      setLocalError('Enter a valid number for the custom limit.');
      return;
    }
    onSubmit(trimmed, max, analysisMode);
  }

  const combinedError = error ?? localError;

  return (
    <form onSubmit={handleSubmit} className="w-full max-w-xl space-y-4">
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Input
            type="url"
            placeholder="Paste a YouTube, Instagram, TikTok, or X post URL..."
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={loading}
            className="pr-10 font-mono text-sm"
          />
          {url.trim() && platform !== 'unknown' && (
            <div className="absolute right-3 top-1/2 -translate-y-1/2">
              <PlatformIcon platform={platform} size={18} />
            </div>
          )}
        </div>
        <Button type="submit" disabled={loading || !url.trim()}>
          {loading ? 'Analyzing...' : 'Analyze'}
        </Button>
      </div>

      <div className="rounded-xl border border-border-primary bg-bg-card/50 px-4 py-3 space-y-3">
        <p className="text-xs font-medium text-txt-secondary">Analysis flow</p>
        <div className="flex flex-wrap gap-2">
          {ANALYSIS_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={loading}
              onClick={() => {
                setAnalysisMode(m.id);
                setLocalError(null);
              }}
              aria-pressed={analysisMode === m.id}
              className={`rounded-lg border px-3 py-1.5 text-left transition-colors disabled:opacity-50 ${
                analysisMode === m.id
                  ? 'border-accent bg-accent/10 text-accent'
                  : 'border-border-primary text-txt-secondary hover:bg-bg-hover hover:text-txt-primary'
              }`}
            >
              <span className="block text-xs font-semibold">{m.label}</span>
              <span className="block text-[10px] text-txt-muted font-normal">{m.hint}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border-primary bg-bg-card/50 px-4 py-3 space-y-3">
        <p className="text-xs font-medium text-txt-secondary">Comments to analyze</p>
        <div className="flex flex-wrap gap-2">
          {PRESET_MAX_COMMENTS.map((n) => (
            <button
              key={n}
              type="button"
              disabled={loading}
              onClick={() => {
                setLimitChoice(n);
                setLocalError(null);
              }}
              aria-pressed={limitChoice === n}
              className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                limitChoice === n
                  ? 'border-accent bg-accent/10 text-accent'
                  : 'border-border-primary text-txt-secondary hover:bg-bg-hover hover:text-txt-primary'
              }`}
            >
              {n}
            </button>
          ))}
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setLimitChoice('custom');
              setLocalError(null);
            }}
            aria-pressed={limitChoice === 'custom'}
            className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
              limitChoice === 'custom'
                ? 'border-accent bg-accent/10 text-accent'
                : 'border-border-primary text-txt-secondary hover:bg-bg-hover hover:text-txt-primary'
            }`}
          >
            Custom
          </button>
        </div>
        {limitChoice === 'custom' && (
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
            <label htmlFor="custom-comment-limit" className="text-xs text-txt-tertiary shrink-0">
              Max comments ({MIN_MAX_COMMENTS}–{MAX_MAX_COMMENTS})
            </label>
            <Input
              id="custom-comment-limit"
              type="number"
              min={MIN_MAX_COMMENTS}
              max={MAX_MAX_COMMENTS}
              value={customLimit}
              onChange={(e) => {
                setCustomLimit(e.target.value);
                setLocalError(null);
              }}
              disabled={loading}
              className="w-full sm:max-w-[140px] font-mono text-sm"
            />
          </div>
        )}
      </div>

      {url.trim() && (
        <div className="flex items-center gap-2 animate-in">
          <PlatformIcon platform={platform} size={16} />
          <span className="text-sm text-txt-tertiary">Detected:</span>
          <Badge variant={platform === 'unknown' ? 'unknown' : platform}>
            {platformLabels[platform]}
          </Badge>
        </div>
      )}
      {combinedError && (
        <Alert>
          <AlertDescription>{combinedError}</AlertDescription>
        </Alert>
      )}
    </form>
  );
}
