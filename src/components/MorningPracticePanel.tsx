import React from 'react';
import { CheckCircle2, Compass, Sparkles, Sun, Volume2, Wind, X } from 'lucide-react';
import {
  DAILY_BONUS_XP,
  evaluateDaoXingRealm,
  evaluateMorningQuests,
} from '../data/morningPractice';
import { DailyPracticeProgress, MorningQuestId } from '../types/zen';

interface MorningPracticePanelProps {
  open: boolean;
  onClose: () => void;
  daoXing: number;
  dailyProgress: DailyPracticeProgress;
  onClaimQuest: (questId: MorningQuestId) => void;
  onClaimDailyBonus: () => void;
  onQuickAction: (questId: MorningQuestId) => void;
}

export const MorningPracticePanel: React.FC<MorningPracticePanelProps> = ({
  open,
  onClose,
  daoXing,
  dailyProgress,
  onClaimQuest,
  onClaimDailyBonus,
  onQuickAction,
}) => {
  if (!open) return null;

  const questEval = evaluateMorningQuests(dailyProgress);
  const realm = evaluateDaoXingRealm(daoXing);

  return (
    <div className="fixed top-20 right-4 z-30 w-[calc(100vw-2rem)] max-w-sm rounded-2xl border border-[#D8B37C]/35 bg-[#121714]/97 p-4 shadow-2xl space-y-3.5">
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <Sun className="w-4 h-4 text-[#D8B37C]" />
            <h3 className="font-display text-sm text-[#F4F1EA]">今日晨课 · 日行一善</h3>
          </div>
          <p className="text-[11px] text-[#9C988F] mt-0.5">
            {dailyProgress.dateKey} · 每日圆满可得丰厚道行
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-md text-[#9C988F] hover:text-white hover:bg-white/10 cursor-pointer"
          aria-label="关闭晨课面板"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* DaoXing Cultivation Realm Card */}
      <div className="rounded-xl border border-[#5B8C7A]/35 bg-[#17201C] p-3 space-y-2">
        <div className="flex items-center justify-between">
          <div>
            <span className="text-[11px] text-[#8BB8A6]">当前道行境界</span>
            <div className="font-display text-sm text-[#F4F1EA] mt-0.5">
              {realm.realmTitle}
            </div>
          </div>
          <div className="text-right">
            <span className="text-[11px] text-[#9C988F]">累计道行</span>
            <div className="font-tabular text-base font-medium text-[#D8B37C]">
              {realm.xp}
            </div>
          </div>
        </div>

        <div className="h-1.5 w-full rounded-full bg-[#101412] overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#5B8C7A] to-[#D8B37C] transition-all duration-300"
            style={{ width: `${Math.round(realm.progress * 100)}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[10px] text-[#9C988F]">
          <span>{realm.realmDesc}</span>
          {realm.nextRealmTitle && realm.nextRealmXp !== null ? (
            <span className="font-tabular text-[#CFCBC2]">
              距 {realm.nextRealmTitle}：{realm.xp}/{realm.nextRealmXp}
            </span>
          ) : (
            <span className="text-[#D8B37C]">已至最高境界</span>
          )}
        </div>
      </div>

      {/* 3 Daily Morning Quests */}
      <div className="space-y-2">
        {questEval.quests.map((q) => {
          const pct = Math.min(100, Math.round((q.current / q.target) * 100));
          return (
            <div
              key={q.id}
              className={`rounded-xl border p-3 space-y-2 transition-colors ${
                q.claimed
                  ? 'border-[#5B8C7A]/30 bg-[#151E19] opacity-80'
                  : q.completed
                    ? 'border-[#D8B37C]/55 bg-[#1E251F]'
                    : 'border-white/10 bg-[#161B18]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-start gap-2 min-w-0">
                  <div
                    className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                      q.completed
                        ? 'border-[#D8B37C]/45 bg-[#2A261D] text-[#D8B37C]'
                        : 'border-white/10 bg-[#121614] text-[#8BB8A6]'
                    }`}
                  >
                    {q.id === 'woodfish' ? (
                      <Volume2 className="w-3.5 h-3.5" />
                    ) : q.id === 'meditate' ? (
                      <Wind className="w-3.5 h-3.5" />
                    ) : (
                      <Compass className="w-3.5 h-3.5" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-medium text-[#F4F1EA]">
                        {q.title}
                      </span>
                      <span className="text-[10px] rounded px-1.5 py-0.5 bg-[#D8B37C]/15 text-[#D8B37C] font-tabular">
                        +{q.rewardXp} 道行
                      </span>
                    </div>
                    <p className="text-[11px] text-[#9C988F] mt-0.5 leading-snug">
                      {q.subtitle}
                    </p>
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="h-1 w-full rounded-full bg-[#101412] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      q.completed ? 'bg-[#D8B37C]' : 'bg-[#5B8C7A]'
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="font-tabular text-[11px] text-[#B8B2A6]">
                    {q.unitLabel}
                  </span>

                  {q.claimed ? (
                    <span className="inline-flex items-center gap-1 text-[11px] text-[#8BB8A6]">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>已领道行</span>
                    </span>
                  ) : q.completed ? (
                    <button
                      type="button"
                      onClick={() => onClaimQuest(q.id)}
                      className="inline-flex items-center gap-1 rounded-md bg-[#D8B37C] hover:bg-[#C6A069] px-2.5 py-1 text-[11px] font-medium text-[#151816] cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>领取 +{q.rewardXp} 道行</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => onQuickAction(q.id)}
                      className="rounded-md border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-[11px] text-[#EAE6DF] cursor-pointer"
                    >
                      {q.actionLabel}
                    </button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Daily Full Completion Bonus */}
      <div className="rounded-xl border border-white/10 bg-[#141A17] px-3 py-2.5 flex items-center justify-between gap-2">
        <div>
          <div className="text-xs text-[#F0ECE4]">每日晨课圆满礼</div>
          <div className="text-[11px] text-[#9C988F]">
            完成并领取全部 3 项晨课（+{DAILY_BONUS_XP} 道行）
          </div>
        </div>

        {dailyProgress.dailyBonusClaimed ? (
          <span className="inline-flex items-center gap-1 text-[11px] text-[#D8B37C] shrink-0">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>今日圆满</span>
          </span>
        ) : questEval.canClaimDailyBonus ? (
          <button
            type="button"
            onClick={onClaimDailyBonus}
            className="rounded-lg bg-[#D8B37C] hover:bg-[#C6A069] px-3 py-1.5 text-[11px] font-medium text-[#151816] shrink-0 cursor-pointer"
          >
            领取 +{DAILY_BONUS_XP} 道行
          </button>
        ) : (
          <span className="font-tabular text-[11px] text-[#8BB8A6] shrink-0">
            {questEval.completedCount} / 3
          </span>
        )}
      </div>
    </div>
  );
};
