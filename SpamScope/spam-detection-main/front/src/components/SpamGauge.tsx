import { useTheme } from '../contexts/ThemeContext';
import type { CommentAnalysisPayload } from '../types';

interface SpamGaugeProps {
  slice: CommentAnalysisPayload;
}

function getGaugeColor(pct: number): string {
  if (pct > 30) return '#ef4444';
  if (pct >= 15) return '#f59e0b';
  return '#22c55e';
}

function getGaugeLabel(pct: number): string {
  if (pct > 30) return 'High Risk';
  if (pct >= 15) return 'Moderate';
  return 'Clean';
}

export function SpamGauge({ slice }: SpamGaugeProps) {
  const { theme } = useTheme();
  const pct = slice.spamPercentage;
  const color = getGaugeColor(pct);
  const label = getGaugeLabel(pct);
  const strokeDash = (pct / 100) * 251.2;
  const circumference = 251.2;
  const trackColor = theme === 'dark' ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.06)';

  return (
    <div className="flex flex-col items-center justify-center p-6">
      <div className="relative w-44 h-44">
        <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
          <circle cx="50" cy="50" r="40" fill="none" stroke={trackColor} strokeWidth="8" />
          <circle
            cx="50"
            cy="50"
            r="40"
            fill="none"
            stroke={color}
            strokeWidth="8"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={circumference - strokeDash}
            className="transition-all duration-700"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-mono text-3xl font-bold" style={{ color }}>
            {pct}%
          </span>
          <span className="text-xs text-txt-tertiary font-medium mt-0.5">{label}</span>
        </div>
      </div>
      <p className="text-txt-tertiary text-sm mt-3 text-center">
        of all comments are spam
        <span className="block text-txt-muted text-xs mt-1 tabular-nums">
          {slice.spamCount} spam · {slice.totalComments} total
        </span>
      </p>
    </div>
  );
}
