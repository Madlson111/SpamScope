import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Tooltip,
  Legend,
} from 'recharts';
import { useTheme } from '../contexts/ThemeContext';
import type { CommentAnalysisPayload } from '../types';

const COLORS_DARK = ['#38bdf8', '#fbbf24', '#a78bfa'];
const COLORS_LIGHT = ['#0ea5e9', '#f59e0b', '#8b5cf6'];

interface SpamPieChartProps {
  slice: CommentAnalysisPayload;
}

export function SpamPieChart({ slice }: SpamPieChartProps) {
  const { theme } = useTheme();
  const colors = theme === 'dark' ? COLORS_DARK : COLORS_LIGHT;

  const spamTotal = slice.spamCount;
  const data = slice.spamBreakdown
    .filter((d) => d.count > 0)
    .map((d) => ({
      name: d.category,
      value: d.count,
      pct: spamTotal ? Math.round((d.count / spamTotal) * 100) : 0,
    }));

  if (data.length === 0) {
    return (
      <div className="h-[280px] w-full flex items-center justify-center text-sm text-txt-muted">
        No spam comments in this sample
      </div>
    );
  }

  return (
    <div className="h-[280px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            cx="50%"
            cy="50%"
            innerRadius={50}
            outerRadius={90}
            paddingAngle={2}
            dataKey="value"
          >
            {data.map((_, i) => (
              <Cell key={i} fill={colors[i % colors.length]} stroke="transparent" />
            ))}
          </Pie>
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload;
              return (
                <div className="rounded-lg border border-border-primary bg-bg-card px-3 py-2 shadow-lg">
                  <span className="font-mono text-sm text-txt-primary">
                    {d.name}: {d.value} ({d.pct}% of spam)
                  </span>
                </div>
              );
            }}
          />
          <Legend
            formatter={(value) => {
              const item = data.find((d) => d.name === value);
              return (
                <span className="text-txt-secondary text-sm">
                  {value} — {item?.value ?? 0}
                </span>
              );
            }}
          />
        </PieChart>
      </ResponsiveContainer>
      <p className="text-center text-xs text-txt-muted mt-1 tabular-nums">
        Shares sum to {spamTotal} spam comment{spamTotal === 1 ? '' : 's'}
      </p>
    </div>
  );
}
