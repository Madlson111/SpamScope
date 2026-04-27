import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { useTheme } from '../contexts/ThemeContext';
import type { CommentAnalysisPayload } from '../types';

interface SpamPoint {
  hour: string;
  spam: number;
  real: number;
}

interface AttackTimelineProps {
  slice: CommentAnalysisPayload;
}

function formatHour(ts: string): string {
  try {
    const d = new Date(ts);
    return d.getHours().toString().padStart(2, '0') + ':00';
  } catch {
    return ts;
  }
}

export function AttackTimeline({ slice }: AttackTimelineProps) {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const data: SpamPoint[] = slice.timeline.map((t) => ({
    hour: formatHour(t.timestamp),
    spam: t.spamCount,
    real: t.realCount,
  }));

  const gridColor = isDark ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.06)';
  const axisColor = isDark ? '#475569' : '#94a3b8';
  const tickColor = isDark ? '#94a3b8' : '#64748b';
  const tooltipBg = isDark ? 'rgba(18,18,30,0.95)' : 'rgba(255,255,255,0.95)';
  const tooltipBorder = isDark ? 'rgba(255,255,255,0.1)' : 'rgba(0,0,0,0.1)';
  const spamColor = isDark ? '#f87171' : '#ef4444';
  const realColor = isDark ? '#38bdf8' : '#0ea5e9';

  return (
    <div className="w-full h-[280px]">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={gridColor} />
          <XAxis
            dataKey="hour"
            stroke={axisColor}
            tick={{ fill: tickColor, fontSize: 12 }}
            tickLine={false}
          />
          <YAxis
            stroke={axisColor}
            tick={{ fill: tickColor, fontSize: 12 }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            contentStyle={{
              background: tooltipBg,
              border: `1px solid ${tooltipBorder}`,
              borderRadius: '8px',
              color: tickColor,
            }}
            labelStyle={{ color: tickColor }}
            formatter={(value: number, name: string) => [
              value,
              name === 'spam' ? 'Spam' : 'Real',
            ]}
            labelFormatter={(label) => `Hour: ${label}`}
          />
          <Legend
            formatter={(value) => (
              <span className="text-txt-secondary text-sm">
                {value === 'spam' ? 'Spam' : 'Real'}
              </span>
            )}
          />
          <Area
            type="monotone"
            dataKey="spam"
            stackId="1"
            stroke={spamColor}
            fill={spamColor}
            fillOpacity={0.3}
          />
          <Area
            type="monotone"
            dataKey="real"
            stackId="2"
            stroke={realColor}
            fill={realColor}
            fillOpacity={0.2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
