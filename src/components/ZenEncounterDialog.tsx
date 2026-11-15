import React, { useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Compass,
  Mic,
  MicOff,
  PhoneCall,
  ScrollText,
  Send,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { NpcProfile } from '../types/zen';

export interface EncounterTurn {
  id: string;
  speaker: 'player' | 'npc';
  name: string;
  text: string;
  guidance?: string;
  sources?: { title: string; uri: string }[];
}

export type EncounterSuggestedAction =
  | 'woodfish'
  | 'meditate'
  | 'garden'
  | 'lantern'
  | 'bell'
  | 'bowl';

export interface ZenEncounterState {
  npc: NpcProfile;
  turns: EncounterTurn[];
  loading: boolean;
  suggestedAction?: EncounterSuggestedAction;
  error?: string;
}

interface ZenEncounterDialogProps {
  encounter: ZenEncounterState;
  playerName: string;
  realmTitle: string;
  templeName: string;
  seasonLabel: string;
  shichenLabel: string;
  clockStr: string;
  weatherLabel: string;
  woodfishCount: number;
  meditatedSeconds: number;
  onSelectInquiry: (
    kind: 'heart' | 'scenery' | 'practice' | 'lore' | 'custom',
    promptText: string,
    useSearch?: boolean
  ) => void;
  onAcceptAction: (action: EncounterSuggestedAction) => void;
  onOpenVoiceLive: () => void;
  onOpenArchive: () => void;
  onDismiss: () => void;
}

const ACTION_LABEL: Record<EncounterSuggestedAction, string> = {
  woodfish: '领命前往：大殿敲木鱼',
  bell: '领命前往：钟楼鸣古钟',
  bowl: '领命前往：西崖叩颂钵',
  garden: '领命前往：枯山水理沙',
  lantern: '领命前往：荷塘放莲灯',
  meditate: '领命前往：大殿蒲团入定',
};

export const ZenEncounterDialog: React.FC<ZenEncounterDialogProps> = ({
  encounter,
  playerName,
  realmTitle,
  templeName,
  seasonLabel,
  shichenLabel,
  clockStr,
  weatherLabel,
  woodfishCount,
  meditatedSeconds,
  onSelectInquiry,
  onAcceptAction,
  onOpenVoiceLive,
  onOpenArchive,
  onDismiss,
}) => {
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [customInput, setCustomInput] = useState('');
  const [dictating, setDictating] = useState(false);
  const recorderRef = React.useRef<MediaRecorder | null>(null);
  const chunksRef = React.useRef<Blob[]>([]);

  const isAbbot = encounter.npc.id.startsWith('abbot-');
  const latestNpcTurn = [...encounter.turns]
    .reverse()
    .find((t) => t.speaker === 'npc');
  const latestPlayerTurn = [...encounter.turns]
    .reverse()
    .find((t) => t.speaker === 'player');

  const medMinutes = Math.floor(meditatedSeconds / 60);

  const gossipOptions: {
    id: 'heart' | 'scenery' | 'practice' | 'lore';
    tag: string;
    label: string;
    prompt: string;
    useSearch?: boolean;
  }[] = [
    {
      id: 'heart',
      tag: '问心解惑',
      label: '俗务繁杂、夜难安枕，弟子当如何安顿此心？',
      prompt: '最近俗务繁杂、心中挂碍甚多，夜难安枕，请师父开示安心之法。',
    },
    {
      id: 'scenery',
      tag: '因时观景',
      label: `此时${shichenLabel}${weatherLabel}，${templeName}何处最宜静观？`,
      prompt: `此时正值${seasonLabel}${shichenLabel}、天象${weatherLabel}，请问${templeName}内哪一处殿宇或景致最宜此刻静观？`,
    },
    {
      id: 'practice',
      tag: '修行指点',
      label: `弟子已敲木鱼 ${woodfishCount} 声、静坐 ${medMinutes} 分，下一步如何精进？`,
      prompt: `弟子目前位列「${realmTitle}」，累计木鱼 ${woodfishCount} 声、静坐 ${medMinutes} 分钟，接下来该如何循序精进？`,
    },
    {
      id: 'lore',
      tag: '古刹掌故',
      label: '愿闻尘世清幽古刹典故与山林静修之道（检索史料）',
      prompt: '请结合中国真实古刹文化或历史禅林典故，讲一段适合现代人周末寻访静修的山林故事与心法。',
      useSearch: true,
    },
  ];

  const toggleDictation = async () => {
    if (dictating) {
      recorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const rec = new MediaRecorder(stream, { mimeType });
      chunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setDictating(false);
        const blob = new Blob(chunksRef.current, { type: mimeType });
        if (blob.size < 400) return;
        try {
          const buf = await blob.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let binary = '';
          for (let i = 0; i < bytes.length; i += 0x8000) {
            binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          }
          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64: btoa(binary), mimeType }),
          });
          const data = await res.json();
          if (data.transcript) {
            setCustomInput((prev) => (prev ? `${prev} ${data.transcript}` : data.transcript));
          }
        } catch {
          // ignore dictation errors silently
        }
      };
      recorderRef.current = rec;
      rec.start();
      setDictating(true);
    } catch {
      // ignore microphone refusal
    }
  };

  return (
    <div className="fixed bottom-4 left-1/2 -translate-x-1/2 z-30 w-[calc(100vw-1.5rem)] max-w-4xl">
      {/* Carved Obsidian & Tarnished Bronze RPG Encounter Frame */}
      <div className="relative rounded-md border border-[#B8925A]/60 bg-[#0D110F] shadow-[0_24px_60px_rgba(0,0,0,0.78)]">
        {/* Inner Bronze Hairline Frame */}
        <div className="pointer-events-none absolute inset-[3px] rounded-[4px] border border-[#B8925A]/20" />

        {/* Corner Filigree Ornate Brackets (SVG) */}
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-1 text-[#D8B37C]/80"
        >
          <path d="M1 14V1H14" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="4.5" cy="4.5" r="1.2" fill="currentColor" />
        </svg>
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute top-1 right-1 text-[#D8B37C]/80"
        >
          <path d="M17 14V1H4" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="13.5" cy="4.5" r="1.2" fill="currentColor" />
        </svg>
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 left-1 text-[#D8B37C]/80"
        >
          <path d="M1 4V17H14" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="4.5" cy="13.5" r="1.2" fill="currentColor" />
        </svg>
        <svg
          width="18"
          height="18"
          viewBox="0 0 18 18"
          fill="none"
          aria-hidden="true"
          className="pointer-events-none absolute bottom-1 right-1 text-[#D8B37C]/80"
        >
          <path d="M17 4V17H4" stroke="currentColor" strokeWidth="1.4" />
          <circle cx="13.5" cy="13.5" r="1.2" fill="currentColor" />
        </svg>

        {/* Dual-Interlocutor Encounter Header */}
        <div className="relative flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#B8925A]/28 bg-[#121714]">
          {/* Left: Speaking Zen Master / Monk */}
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-10 h-10 rounded-sm border flex items-center justify-center shrink-0 ${
                isAbbot
                  ? 'border-[#D8B37C]/65 bg-[#231B12] text-[#F0D3A0]'
                  : 'border-[#5B8C7A]/55 bg-[#16231D] text-[#9FD0BE]'
              }`}
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M12 4C9.8 7 8.8 10 12 13C15.2 10 14.2 7 12 4Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
                <path
                  d="M5 13C7.5 11.5 10 12.2 12 14.2C14 12.2 16.5 11.5 19 13C17.2 17.5 14.5 19.5 12 19.5C9.5 19.5 6.8 17.5 5 13Z"
                  stroke="currentColor"
                  strokeWidth="1.4"
                />
              </svg>
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-base text-[#F5EFE2] tracking-wide">
                  {encounter.npc.name}
                </h3>
                <span className="text-xs text-[#D8B37C]">· {encounter.npc.title}</span>
              </div>
              <p className="text-[11px] text-[#9C988F] mt-0.5 truncate">
                {templeName} · {seasonLabel} · {shichenLabel} {clockStr} · {weatherLabel}
              </p>
            </div>
          </div>

          {/* Right: Player Interlocutor & Controls */}
          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-2 pr-3 border-r border-white/10 text-right">
              <div>
                <div className="text-xs text-[#EAE6DF]">
                  修行者 · {playerName}
                </div>
                <div className="text-[10px] text-[#8BB8A6]">
                  境界：{realmTitle}
                </div>
              </div>
              <div className="w-8 h-8 rounded-sm border border-[#D8B37C]/40 bg-[#1B221E] flex items-center justify-center text-[#F0D3A0]">
                <UserIcon className="w-3.5 h-3.5" />
              </div>
            </div>

            {encounter.turns.length > 2 && (
              <button
                type="button"
                onClick={() => setHistoryExpanded((v) => !v)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm border border-white/10 bg-[#161C18] hover:bg-[#1E2621] text-[11px] text-[#CFCBC2] cursor-pointer"
              >
                <ScrollText className="w-3.5 h-3.5 text-[#D8B37C]" />
                <span>往来 ({Math.floor(encounter.turns.length / 2)})</span>
                {historyExpanded ? (
                  <ChevronDown className="w-3 h-3" />
                ) : (
                  <ChevronUp className="w-3 h-3" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onDismiss}
              title="拱手辞别 (Esc)"
              className="p-1.5 rounded-sm border border-white/10 bg-[#161C18] hover:bg-[#232B26] text-[#A8A39A] hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Collapsible Dialogue Chronicle */}
        {historyExpanded && encounter.turns.length > 1 && (
          <div className="max-h-36 overflow-y-auto px-5 py-3 border-b border-white/10 bg-[#0A0D0C] space-y-2">
            {encounter.turns.slice(0, -1).map((turn) => (
              <div
                key={turn.id}
                className={`text-xs leading-relaxed ${
                  turn.speaker === 'player' ? 'text-[#8BB8A6]' : 'text-[#C8C2B6]'
                }`}
              >
                <span className="font-medium mr-1.5">
                  {turn.speaker === 'player' ? `${playerName} 问：` : `${turn.name} 答：`}
                </span>
                <span>{turn.text}</span>
              </div>
            ))}
          </div>
        )}

        {/* Main Authoritative Spoken Passage */}
        <div className="px-5 py-4 space-y-3">
          {latestPlayerTurn && (
            <div className="text-xs text-[#8BB8A6] border-l-2 border-[#5B8C7A]/60 pl-2.5">
              {playerName} 拱手相问：「{latestPlayerTurn.text}」
            </div>
          )}

          {encounter.loading ? (
            <div className="py-2 space-y-1.5">
              <div className="flex items-center gap-2 text-xs text-[#D8B37C]">
                <Sparkles className="w-3.5 h-3.5" />
                <span>{encounter.npc.name}目光温润，观山色时辰后徐徐开口……</span>
              </div>
              {latestNpcTurn && (
                <p className="font-display text-sm text-[#8F8A7F] leading-relaxed">
                  「{latestNpcTurn.text}」
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2.5">
              <p className="font-display text-[15px] sm:text-base text-[#F4EFE4] leading-[1.75] whitespace-pre-line">
                {latestNpcTurn?.text}
              </p>

              {latestNpcTurn?.guidance && (
                <div className="rounded-sm border border-[#5B8C7A]/40 bg-[#121D18] px-3 py-2 text-xs text-[#B9DDD0] leading-relaxed">
                  <span className="text-[#D8B37C] font-medium mr-1.5">方丈点拨：</span>
                  {latestNpcTurn.guidance}
                </div>
              )}

              {latestNpcTurn?.sources && latestNpcTurn.sources.length > 0 && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[#9C988F]">
                  <span>史料参照：</span>
                  {latestNpcTurn.sources.slice(0, 3).map((src, idx) => (
                    <a
                      key={idx}
                      href={src.uri}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#8BB8A6] underline underline-offset-2 hover:text-white truncate max-w-[220px]"
                    >
                      {src.title}
                    </a>
                  ))}
                </div>
              )}

              {encounter.error && (
                <p className="text-[11px] text-[#D89B8C]">{encounter.error}</p>
              )}
            </div>
          )}

          {/* WoW-Grade Gossip / Quest Inquiry Grid */}
          <div className="pt-2 border-t border-[#B8925A]/20 space-y-2">
            {encounter.suggestedAction && !encounter.loading && (
              <button
                type="button"
                onClick={() => onAcceptAction(encounter.suggestedAction!)}
                className="w-full flex items-center justify-between gap-2 rounded-sm border border-[#D8B37C]/65 bg-[#241C11] hover:bg-[#312516] px-3.5 py-2 text-xs text-[#F5D9A0] transition-colors cursor-pointer"
              >
                <span className="flex items-center gap-2 font-medium">
                  <Compass className="w-3.5 h-3.5 text-[#D8B37C]" />
                  <span>{ACTION_LABEL[encounter.suggestedAction]}</span>
                </span>
                <span className="text-[11px] text-[#D8B37C]">即刻前往 →</span>
              </button>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {gossipOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  disabled={encounter.loading}
                  onClick={() => onSelectInquiry(opt.id, opt.prompt, opt.useSearch)}
                  className="group text-left rounded-sm border border-white/10 bg-[#131815] hover:border-[#D8B37C]/55 hover:bg-[#1B221E] disabled:opacity-45 px-3 py-2 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[#D8B37C] text-xs shrink-0">◆</span>
                    <span className="text-[11px] font-medium text-[#D8B37C] shrink-0">
                      {opt.tag}
                    </span>
                    <span className="text-xs text-[#EAE6DF] group-hover:text-white truncate">
                      {opt.label}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* Optional Custom Question Input (only expands on demand) */}
          {customOpen && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = customInput.trim();
                if (!q || encounter.loading) return;
                setCustomInput('');
                onSelectInquiry('custom', q, false);
              }}
              className="flex items-center gap-2 pt-1"
            >
              <button
                type="button"
                onClick={toggleDictation}
                title="语音口述问题"
                className={`p-2 rounded-sm border transition-colors cursor-pointer shrink-0 ${
                  dictating
                    ? 'border-[#C45D47] bg-[#C45D47] text-white'
                    : 'border-white/15 bg-[#151B18] text-[#CFCBC2] hover:text-white'
                }`}
              >
                {dictating ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
              <input
                type="text"
                maxLength={140}
                value={customInput}
                onChange={(e) => setCustomInput(e.target.value)}
                placeholder={`自拟话语向${encounter.npc.name}叩问...`}
                className="flex-1 rounded-sm border border-white/15 bg-[#151B18] px-3 py-1.5 text-xs text-[#F4EFE4] placeholder:text-[#7E7B73] focus:outline-none focus:border-[#D8B37C]"
              />
              <button
                type="submit"
                disabled={encounter.loading || !customInput.trim()}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-sm bg-[#5B8C7A] hover:bg-[#4E7A6A] disabled:opacity-40 text-xs text-white cursor-pointer shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>呈问</span>
              </button>
            </form>
          )}
        </div>

        {/* Carved Footer Action Strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-2.5 border-t border-[#B8925A]/22 bg-[#101412] text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setCustomOpen((v) => !v)}
              className={`px-2.5 py-1 rounded-sm border transition-colors cursor-pointer ${
                customOpen
                  ? 'border-[#D8B37C]/55 bg-[#231D14] text-[#F0D3A0]'
                  : 'border-white/10 bg-white/5 text-[#CFCBC2] hover:text-white'
              }`}
            >
              {customOpen ? '收起自拟' : '自拟叩问'}
            </button>
            <button
              type="button"
              onClick={onOpenVoiceLive}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm border border-white/10 bg-white/5 hover:bg-white/10 text-[#9FD0BE] cursor-pointer"
            >
              <PhoneCall className="w-3 h-3" />
              <span>松风语音对谈</span>
            </button>
            <button
              type="button"
              onClick={onOpenArchive}
              className="px-2.5 py-1 rounded-sm border border-white/10 bg-white/5 hover:bg-white/10 text-[#CFCBC2] cursor-pointer"
            >
              查阅云端禅档
            </button>
          </div>

          <button
            type="button"
            onClick={onDismiss}
            className="px-4 py-1.5 rounded-sm border border-[#B8925A]/50 bg-[#1B2520] hover:bg-[#25332C] text-[#F4EFE4] font-medium cursor-pointer"
          >
            拱手辞别 (Esc)
          </button>
        </div>
      </div>
    </div>
  );
};
