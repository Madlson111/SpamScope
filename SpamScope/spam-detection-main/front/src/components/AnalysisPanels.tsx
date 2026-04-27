import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { SpamGauge } from './SpamGauge';
import { SentimentBar } from './SentimentBar';
import { SpamPieChart } from './SpamPieChart';
import { SpammerLeaderboard } from './SpammerLeaderboard';
import { AttackTimeline } from './AttackTimeline';
import { CommentExplorer } from './CommentExplorer';
import { SPAM_CATEGORY_HELP, SPAM_CATEGORIES_ORDERED } from '../lib/spamCategories';
import type { CommentAnalysisPayload } from '../types';

interface AnalysisPanelsProps {
  slice: CommentAnalysisPayload;
}

export function AnalysisPanels({ slice }: AnalysisPanelsProps) {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-1">
          <CardContent className="p-0">
            <SpamGauge slice={slice} />
          </CardContent>
        </Card>
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Genuine Audience Sentiment</CardTitle>
          </CardHeader>
          <CardContent>
            <SentimentBar slice={slice} />
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle>Spam by category</CardTitle>
            <p className="text-xs text-txt-muted font-normal leading-relaxed mt-2 space-y-1">
              {SPAM_CATEGORIES_ORDERED.map((cat) => (
                <span key={cat} className="block">
                  <span className="font-medium text-txt-secondary">{cat}:</span> {SPAM_CATEGORY_HELP[cat]}
                </span>
              ))}
            </p>
          </CardHeader>
          <CardContent>
            <SpamPieChart slice={slice} />
          </CardContent>
        </Card>
        <Card className="md:col-span-1">
          <CardContent className="pt-6">
            <SpammerLeaderboard slice={slice} />
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Timeline of activity</CardTitle>
        </CardHeader>
        <CardContent>
          <AttackTimeline slice={slice} />
        </CardContent>
      </Card>

      {slice.classifiedComments && slice.classifiedComments.length > 0 && (
        <CommentExplorer slice={slice} />
      )}
    </div>
  );
}
