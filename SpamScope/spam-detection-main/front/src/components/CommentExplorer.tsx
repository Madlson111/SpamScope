import { useState, useMemo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import type { CommentAnalysisPayload, ClassifiedComment, SpamCategory } from '../types';
import { SPAM_CATEGORIES_ORDERED } from '../lib/spamCategories';

interface CommentExplorerProps {
  slice: CommentAnalysisPayload;
}

interface CommentGroup {
  label: string;
  variant: string;
  comments: ClassifiedComment[];
}

const SPAM_COLORS: Record<SpamCategory, string> = {
  'Phishing Links': 'text-warning',
  'Bot Chains': 'text-accent',
  'Self-Promotion': 'text-purple',
};

const SENTIMENT_COLORS: Record<string, string> = {
  positive: 'text-safe',
  negative: 'text-danger',
  neutral: 'text-txt-tertiary',
};

function formatDate(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function CommentCard({ comment }: { comment: ClassifiedComment }) {
  return (
    <div className="flex flex-col gap-1.5 px-3.5 py-3 rounded-lg bg-bg-tertiary/50 border border-border-secondary hover:border-border-primary transition-colors">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-mono text-accent truncate">@{comment.username}</span>
        <span className="text-[10px] text-txt-muted shrink-0">{formatDate(comment.timestamp)}</span>
      </div>
      <p className="text-sm text-txt-secondary leading-relaxed break-words">{comment.text}</p>
    </div>
  );
}

const MAX_VISIBLE = 10;

export function CommentExplorer({ slice }: CommentExplorerProps) {
  const comments = slice.classifiedComments;
  if (!comments || comments.length === 0) return null;

  const groups = useMemo(() => {
    const spamGroups: CommentGroup[] = [];
    const sentimentGroups: CommentGroup[] = [];

    const spamByCategory = new Map<SpamCategory, ClassifiedComment[]>();
    const genuineBySentiment = new Map<string, ClassifiedComment[]>();

    for (const c of comments) {
      if (c.isSpam && c.spamCategory) {
        const list = spamByCategory.get(c.spamCategory) ?? [];
        list.push(c);
        spamByCategory.set(c.spamCategory, list);
      } else if (!c.isSpam && c.sentiment) {
        const list = genuineBySentiment.get(c.sentiment) ?? [];
        list.push(c);
        genuineBySentiment.set(c.sentiment, list);
      }
    }

    for (const cat of SPAM_CATEGORIES_ORDERED) {
      const list = spamByCategory.get(cat);
      if (list && list.length > 0) {
        spamGroups.push({ label: cat, variant: 'spam', comments: list });
      }
    }

    const sentimentOrder = ['positive', 'negative', 'neutral'] as const;
    for (const s of sentimentOrder) {
      const list = genuineBySentiment.get(s);
      if (list && list.length > 0) {
        sentimentGroups.push({
          label: s.charAt(0).toUpperCase() + s.slice(1),
          variant: s,
          comments: list,
        });
      }
    }

    return [...spamGroups, ...sentimentGroups];
  }, [comments]);

  const [activeTab, setActiveTab] = useState(0);
  const [expanded, setExpanded] = useState(false);

  if (groups.length === 0) return null;

  const active = groups[activeTab];
  const visibleComments = expanded ? active.comments : active.comments.slice(0, MAX_VISIBLE);
  const hasMore = active.comments.length > MAX_VISIBLE;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Comment explorer</CardTitle>
        <p className="text-sm text-txt-tertiary mt-1">
          {comments.length} comments — grouped by spam category and sentiment
        </p>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2 mb-4">
          {groups.map((group, i) => {
            const isSpam = group.variant === 'spam';
            const isActive = i === activeTab;
            return (
              <button
                key={group.label}
                type="button"
                onClick={() => { setActiveTab(i); setExpanded(false); }}
                className={`
                  inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all
                  ${isActive
                    ? 'bg-bg-hover border-border-primary text-txt-primary shadow-sm'
                    : 'bg-transparent border-border-secondary text-txt-tertiary hover:border-border-primary hover:text-txt-secondary'
                  }
                `}
              >
                <span
                  className={`
                  w-1.5 h-1.5 rounded-full
                  ${isSpam
                    ? 'bg-danger'
                    : group.variant === 'positive'
                      ? 'bg-safe'
                      : group.variant === 'negative'
                        ? 'bg-danger'
                        : 'bg-txt-muted'}
                `}
                />
                {group.label}
                <Badge variant="default" className="ml-1 text-[10px] px-1.5 py-0">
                  {group.comments.length}
                </Badge>
              </button>
            );
          })}
        </div>

        <div className="mb-3 flex items-center gap-2">
          {active.variant === 'spam' ? (
            <span className={`text-xs font-medium ${SPAM_COLORS[active.label as SpamCategory] ?? 'text-danger'}`}>
              Spam
            </span>
          ) : (
            <span className={`text-xs font-medium ${SENTIMENT_COLORS[active.variant] ?? 'text-txt-tertiary'}`}>
              Genuine
            </span>
          )}
          <span className="text-xs text-txt-muted">
            Showing {visibleComments.length} of {active.comments.length}
          </span>
        </div>

        <div className="space-y-2 max-h-[480px] overflow-y-auto pr-1">
          {visibleComments.map((c, i) => (
            <CommentCard key={`${c.username}-${i}`} comment={c} />
          ))}
        </div>

        {hasMore && !expanded && (
          <button
            type="button"
            onClick={() => setExpanded(true)}
            className="mt-3 text-xs text-accent hover:text-accent-hover transition-colors"
          >
            Show all {active.comments.length} comments
          </button>
        )}
        {expanded && hasMore && (
          <button
            type="button"
            onClick={() => setExpanded(false)}
            className="mt-3 text-xs text-txt-tertiary hover:text-txt-secondary transition-colors"
          >
            Collapse
          </button>
        )}
      </CardContent>
    </Card>
  );
}
