import type { CommentAnalysisPayload } from '../types';

interface SpammerLeaderboardProps {
  slice: CommentAnalysisPayload;
}

export function SpammerLeaderboard({ slice }: SpammerLeaderboardProps) {
  const list = slice.spammerLeaderboard.slice(0, 5);
  const maxCount = list[0]?.spamCount ?? 1;

  return (
    <div>
      <h3 className="text-lg font-semibold text-txt-primary mb-4">Top Spammers</h3>
      <ol className="space-y-3">
        {list.map((s, i) => (
          <li key={s.username} className="flex flex-col gap-1">
            <div className="flex items-center justify-between text-sm">
              <span className="text-txt-muted font-mono w-6">{i + 1}.</span>
              <span className="font-mono text-txt-primary truncate flex-1 mx-2">
                {s.username}
              </span>
              <span className="font-mono text-danger font-medium">{s.spamCount}</span>
            </div>
            <div className="h-1.5 rounded-full bg-bg-tertiary overflow-hidden">
              <div
                className="h-full rounded-full bg-danger/60 transition-all duration-500"
                style={{ width: `${(s.spamCount / maxCount) * 100}%` }}
              />
            </div>
          </li>
        ))}
      </ol>
      {list.length === 0 && (
        <p className="text-txt-tertiary text-sm">No spammer data.</p>
      )}
    </div>
  );
}
