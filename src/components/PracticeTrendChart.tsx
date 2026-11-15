import React, { useMemo } from 'react';
import { CalendarDays, Flame } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { PracticeLogEntry } from '../types/zen';

export interface FirestoreSessionSummary {
  id: string;
  kind: string;
  durationSeconds: number;
  createdAtMs: number;
}

interface PracticeTrendChartProps {
  dailySecondsMap: Record<string, number>;
  practiceLogs: PracticeLogEntry[];
  firestoreSessions: FirestoreSessionSummary[];
}

interface DayPoint {
  dateKey: string;
  shortLabel: string;
  fullLabel: string;
  minutes: number;
  seconds: number;
}

const WEEKDAY_ZH = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];

export function toLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatDurationBadge(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  if (m === 0) return `${rem} 秒`;
  if (rem === 0) return `${m} 分钟`;
  return `${m} 分 ${rem} 秒`;
}

export const PracticeTrendChart: React.FC<PracticeTrendChartProps> = ({
  dailySecondsMap,
  practiceLogs,
  firestoreSessions,
}) => {
  const { data, weeklyMinutes, avgMinutes, streakDays, todayMinutes, encouragement } =
    useMemo(() => {
      const sqlByDay: Record<string, number> = {};
      practiceLogs.forEach((log) => {
        if (!log.createdAt || !log.durationSeconds) return;
        const dt = new Date(log.createdAt);
        if (Number.isNaN(dt.getTime())) return;
        const key = toLocalDateKey(dt);
        sqlByDay[key] = (sqlByDay[key] || 0) + Math.max(0, Number(log.durationSeconds));
      });

      const fsByDay: Record<string, number> = {};
      firestoreSessions.forEach((sess) => {
        if (!sess.createdAtMs || !sess.durationSeconds) return;
        const dt = new Date(sess.createdAtMs);
        if (Number.isNaN(dt.getTime())) return;
        const key = toLocalDateKey(dt);
        fsByDay[key] = (fsByDay[key] || 0) + Math.max(0, Number(sess.durationSeconds));
      });

      const now = new Date();
      const todayKey = toLocalDateKey(now);
      const points: DayPoint[] = [];

      for (let offset = 6; offset >= 0; offset--) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - offset);
        const key = toLocalDateKey(d);
        const combinedSec = Math.max(
          dailySecondsMap[key] || 0,
          sqlByDay[key] || 0,
          fsByDay[key] || 0
        );
        const mins = Math.round((combinedSec / 60) * 10) / 10;
        const weekday = WEEKDAY_ZH[d.getDay()];
        points.push({
          dateKey: key,
          shortLabel: offset === 0 ? '今日' : weekday,
          fullLabel: `${d.getMonth() + 1}月${d.getDate()}日 · ${weekday}`,
          minutes: mins,
          seconds: combinedSec,
        });
      }

      const totalSec = points.reduce((sum, p) => sum + p.seconds, 0);
      const weeklyMins = Math.round((totalSec / 60) * 10) / 10;
      const avgMins = Math.round((totalSec / 60 / 7) * 10) / 10;
      const todaySecs = points[points.length - 1]?.seconds || 0;
      const todayMins = Math.round((todaySecs / 60) * 10) / 10;

      // Compute consecutive practice days ending today (or yesterday if today hasn't started)
      let streak = 0;
      const startIdx = todaySecs > 0 ? points.length - 1 : points.length - 2;
      for (let i = startIdx; i >= 0; i--) {
        if (points[i].seconds > 0) streak++;
        else break;
      }

      let message = '今日尚未入定，静坐三五分钟，便是最好的开始。';
      if (todaySecs > 0 && streak >= 3) {
        message = `已连续修行 ${streak} 日，水滴石穿，心境渐入澄明。`;
      } else if (todaySecs > 0) {
        message = `今日已静坐 ${formatDurationBadge(todaySecs)}，日日微修，自有清凉。`;
      } else if (streak > 0) {
        message = `已保持 ${streak} 日修行印记，今日入座片刻即可延续不断。`;
      }

      // Guard reference to todayKey for clarity
      void todayKey;

      return {
        data: points,
        weeklyMinutes: weeklyMins,
        avgMinutes: avgMins,
        streakDays: streak,
        todayMinutes: todayMins,
        encouragement: message,
      };
    }, [dailySecondsMap, practiceLogs, firestoreSessions]);

  const maxY = Math.max(8, ...data.map((d) => Math.ceil(d.minutes + 1)));

  return (
    <div className="rounded-xl border border-[#5B8C7A]/30 bg-[#161C19] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="w-4 h-4 text-[#8BB8A6]" />
            <h3 className="font-display text-sm text-[#F4F1EA]">七日修行趋势</h3>
          </div>
          <p className="text-[11px] text-[#9C988F] mt-0.5">
            过去七日每日静坐修行时长（分钟）
          </p>
        </div>

        <div className="inline-flex items-center gap-1 rounded-md border border-[#D8B37C]/30 bg-[#D8B37C]/10 px-2 py-1 text-[11px] text-[#D8B37C]">
          <Flame className="w-3 h-3" />
          <span className="font-tabular">连续 {streakDays} 日</span>
        </div>
      </div>

      {/* KPI Summary Strip */}
      <div className="grid grid-cols-3 gap-2">
        <div className="rounded-lg bg-[#121614] px-2.5 py-2">
          <div className="text-[10px] text-[#9C988F]">七日累计</div>
          <div className="font-tabular text-sm text-[#EAE6DF] mt-0.5">
            {weeklyMinutes} <span className="text-[10px] text-[#9C988F]">分</span>
          </div>
        </div>
        <div className="rounded-lg bg-[#121614] px-2.5 py-2">
          <div className="text-[10px] text-[#9C988F]">日均静坐</div>
          <div className="font-tabular text-sm text-[#8BB8A6] mt-0.5">
            {avgMinutes} <span className="text-[10px] text-[#9C988F]">分</span>
          </div>
        </div>
        <div className="rounded-lg bg-[#121614] px-2.5 py-2">
          <div className="text-[10px] text-[#9C988F]">今日已修</div>
          <div className="font-tabular text-sm text-[#D8B37C] mt-0.5">
            {todayMinutes} <span className="text-[10px] text-[#9C988F]">分</span>
          </div>
        </div>
      </div>

      {/* Recharts 7-Day Area Trend */}
      <div className="w-full h-44 pt-1">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 8, left: -24, bottom: 0 }}>
            <defs>
              <linearGradient id="zenPracticeFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="#5B8C7A" stopOpacity={0.55} />
                <stop offset="95%" stopColor="#5B8C7A" stopOpacity={0.04} />
              </linearGradient>
            </defs>
            <CartesianGrid
              stroke="rgba(255,255,255,0.06)"
              strokeDasharray="3 3"
              vertical={false}
            />
            <XAxis
              dataKey="shortLabel"
              tick={{ fill: '#9C988F', fontSize: 11 }}
              axisLine={{ stroke: 'rgba(255,255,255,0.1)' }}
              tickLine={false}
            />
            <YAxis
              domain={[0, maxY]}
              tick={{ fill: '#7E7B73', fontSize: 10 }}
              axisLine={false}
              tickLine={false}
            />
            <ReferenceLine
              y={5}
              stroke="#D8B37C"
              strokeOpacity={0.45}
              strokeDasharray="4 4"
            />
            <Tooltip
              cursor={{ stroke: 'rgba(216,179,124,0.35)', strokeWidth: 1 }}
              content={({ active, payload }) => {
                if (!active || !payload || !payload.length) return null;
                const pt = payload[0].payload as DayPoint;
                return (
                  <div className="rounded-lg border border-[#D8B37C]/40 bg-[#121714] px-3 py-2 shadow-xl text-xs">
                    <div className="text-[#9C988F]">{pt.fullLabel}</div>
                    <div className="font-tabular text-[#EAE6DF] mt-1">
                      修行时长：
                      <span className="text-[#D8B37C] font-medium">
                        {formatDurationBadge(pt.seconds)}
                      </span>
                    </div>
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="minutes"
              stroke="#8BB8A6"
              strokeWidth={2}
              fill="url(#zenPracticeFill)"
              dot={{ r: 3, fill: '#D8B37C', stroke: '#161C19', strokeWidth: 1.5 }}
              activeDot={{ r: 5, fill: '#F0D3A0', stroke: '#5B8C7A', strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>

      {/* Gentle Habit Encouragement Banner */}
      <div className="flex items-center justify-between gap-2 rounded-lg bg-[#121614] px-3 py-2 text-[11px] text-[#CFCBC2]">
        <span>{encouragement}</span>
        <span className="text-[10px] text-[#D8B37C] shrink-0">虚线：每日 5 分微修</span>
      </div>
    </div>
  );
};
