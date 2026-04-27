import type { CommentAnalysisPayload } from '../types';

interface SentimentBarProps {
  slice: CommentAnalysisPayload;
}

export function SentimentBar({ slice }: SentimentBarProps) {
  const { positive, negative, neutral } = slice.sentiment;
  const total = slice.totalComments;
  const spamCount = slice.spamCount;
  const nonSpamCount = total - spamCount;
  const noGenuine = nonSpamCount <= 0;

  return (
    <div>
      <p className="text-txt-tertiary text-sm mb-4">
        Based on {nonSpamCount} non-spam comments
      </p>
      <div className="flex h-10 rounded-xl overflow-hidden border border-border-primary">
        {noGenuine ? (
          <div className="flex w-full items-center justify-center bg-bg-tertiary text-txt-muted text-sm">
            No genuine comments to score
          </div>
        ) : (
          <>
            <div
              className="flex items-center justify-center bg-safe text-white text-sm font-mono font-medium min-w-0 transition-all duration-500"
              style={{ width: `${positive}%` }}
            >
              {positive > 12 ? `${positive}%` : ''}
            </div>
            <div
              className="flex items-center justify-center bg-txt-muted text-white text-sm font-mono font-medium min-w-0 transition-all duration-500"
              style={{ width: `${neutral}%` }}
            >
              {neutral > 12 ? `${neutral}%` : ''}
            </div>
            <div
              className="flex items-center justify-center bg-danger text-white text-sm font-mono font-medium min-w-0 transition-all duration-500"
              style={{ width: `${negative}%` }}
            >
              {negative > 12 ? `${negative}%` : ''}
            </div>
          </>
        )}
      </div>
      <div className="flex gap-5 mt-3 text-xs text-txt-tertiary">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-safe" /> Positive
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-txt-muted" /> Neutral
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-danger" /> Negative
        </span>
      </div>
    </div>
  );
}
