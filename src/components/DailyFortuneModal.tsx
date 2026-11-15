import React, { useState } from 'react';
import { BookOpen, CheckCircle2, Sparkles } from 'lucide-react';
import { ZenFortuneLot } from '../types/zen';

interface DailyFortuneModalProps {
  todayLot: ZenFortuneLot | null;
  drawing: boolean;
  onDrawLot: () => void;
  onRedrawExtraLot: () => void;
  onOpenArchive: () => void;
}

const TIER_BADGE_STYLE: Record<ZenFortuneLot['tier'], string> = {
  上上签: 'border-[#D8B37C]/70 bg-[#2C2416] text-[#F3D8A6]',
  上吉签: 'border-[#8BB8A6]/65 bg-[#192822] text-[#B3DDD0]',
  中吉签: 'border-[#9FB6C8]/55 bg-[#1B2228] text-[#C8DAE6]',
  澄心签: 'border-[#C8A882]/55 bg-[#231F1B] text-[#E6CEAE]',
};

export const DailyFortuneModal: React.FC<DailyFortuneModalProps> = ({
  todayLot,
  drawing,
  onDrawLot,
  onRedrawExtraLot,
  onOpenArchive,
}) => {
  const [shaking, setShaking] = useState(false);

  const triggerShakeAndDraw = (redraw = false) => {
    if (shaking || drawing) return;
    setShaking(true);
    window.setTimeout(() => {
      setShaking(false);
      if (redraw) onRedrawExtraLot();
      else onDrawLot();
    }, 620);
  };

  if (!todayLot) {
    return (
      <div className="max-w-lg mx-auto py-6 px-2 flex flex-col items-center text-center space-y-6">
        {/* Bamboo Fortune Cylinder Graphic */}
        <div
          className={`relative w-32 h-40 rounded-2xl border border-[#D8B37C]/35 bg-gradient-to-b from-[#241E17] to-[#161916] flex flex-col items-center justify-center shadow-xl transition-transform duration-150 ${
            shaking ? 'animate-bounce scale-105' : ''
          }`}
        >
          <div className="flex items-end gap-1.5 mb-2">
            <span className="w-1.5 h-12 rounded-t bg-[#D8B37C]/85 -rotate-6" />
            <span className="w-1.5 h-14 rounded-t bg-[#E6C78F] rotate-2" />
            <span className="w-1.5 h-11 rounded-t bg-[#B98D4F] rotate-12" />
            <span className="w-1.5 h-13 rounded-t bg-[#D8B37C]/75 -rotate-12" />
          </div>
          <div className="w-20 h-14 rounded-b-xl border border-[#D8B37C]/45 bg-[#3A2B1D] flex items-center justify-center">
            <span className="font-display text-sm tracking-widest text-[#F0D3A0]">
              禅签
            </span>
          </div>
        </div>

        <div className="space-y-2">
          <h3 className="font-display text-xl text-[#F5F1E8]">
            诚心一念 · 摇动栖云禅签筒
          </h3>
          <p className="text-xs text-[#A8A39A] leading-relaxed max-w-sm">
            每日于山门前求一枝禅宗开示签，所得签诗与法语将自动载入「云端档案」的修行印记，并赐予 +15 道行。
          </p>
        </div>

        <button
          type="button"
          onClick={() => triggerShakeAndDraw(false)}
          disabled={shaking || drawing}
          className="inline-flex items-center gap-2 px-7 py-3 rounded-xl bg-[#D8B37C] hover:bg-[#C7A168] disabled:opacity-60 text-[#151816] text-sm font-semibold tracking-wide transition-colors cursor-pointer"
        >
          <Sparkles className="w-4 h-4" />
          <span>{shaking ? '摇签感应中...' : '虔诚求取今日一签'}</span>
        </button>
      </div>
    );
  }

  return (
    <div className="max-w-xl mx-auto py-3 px-1 space-y-5">
      {/* Revealed Zen Fortune Card */}
      <div className="rounded-2xl border border-[#D8B37C]/45 bg-gradient-to-b from-[#1B211E] to-[#131815] p-5 sm:p-6 space-y-4 shadow-xl">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-base text-[#D8B37C]">
              {todayLot.lotNumber}
            </span>
            <span
              className={`text-xs px-2.5 py-0.5 rounded-md border ${TIER_BADGE_STYLE[todayLot.tier]}`}
            >
              {todayLot.tier}
            </span>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#8BB8A6]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>已收录至修行印记</span>
          </span>
        </div>

        <div className="space-y-2">
          <h3 className="font-display text-xl sm:text-2xl text-[#F5F1E8] tracking-wide">
            {todayLot.title}
          </h3>
          <blockquote className="rounded-xl border border-white/10 bg-[#111614] px-4 py-3 font-display text-sm sm:text-base text-[#EED5A7] leading-relaxed">
            「{todayLot.verse}」
          </blockquote>
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-medium text-[#9FD0BE]">禅宗开示</div>
          <p className="text-xs sm:text-sm text-[#EAE6DF] leading-relaxed">
            {todayLot.teaching}
          </p>
        </div>

        <div className="rounded-lg border border-[#5B8C7A]/35 bg-[#17231E] px-3.5 py-2.5 text-xs text-[#BBE0D2]">
          {todayLot.practiceAdvice}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => triggerShakeAndDraw(true)}
          disabled={shaking}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-xs text-[#CFCBC2] hover:text-white transition-colors cursor-pointer"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#D8B37C]" />
          <span>{shaking ? '再摇一签...' : '再求一签（并存印记）'}</span>
        </button>

        <button
          type="button"
          onClick={onOpenArchive}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B8C7A] hover:bg-[#4E7A6A] text-xs text-white transition-colors cursor-pointer"
        >
          <BookOpen className="w-3.5 h-3.5" />
          <span>前往云端档案查看记录</span>
        </button>
      </div>
    </div>
  );
};
