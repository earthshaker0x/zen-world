import React, { useEffect, useRef, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Award,
  Bell,
  CheckCircle2,
  Droplets,
  Globe,
  Lock,
  LogIn,
  LogOut,
  Mic,
  MicOff,
  PhoneCall,
  PhoneOff,
  Send,
  Sparkles,
  User as UserIcon,
  X,
} from 'lucide-react';
import { evaluateZenAchievements } from '../data/achievements';
import { evaluateDaoXingRealm } from '../data/morningPractice';
import {
  AchievementCategory,
  AchievementTier,
  ChatMessage,
  PracticeLogEntry,
  Season,
  Weather,
} from '../types/zen';
import {
  FirestoreSessionSummary,
  PracticeTrendChart,
} from './PracticeTrendChart';

interface ZenMasterDrawerProps {
  open: boolean;
  initialTab?: 'chat' | 'live' | 'archive';
  onClose: () => void;
  dharmaName: string;
  onChangeDharmaName: (name: string) => void;
  season: Season;
  solarHour: number;
  weather: Weather;
  woodfishCount: number;
  meditatedSeconds: number;
  daoXing: number;
  dailySecondsMap: Record<string, number>;
  firestoreSessions: FirestoreSessionSummary[];
  authUser: User | null;
  authLoading: boolean;
  syncingCloud: boolean;
  practiceLogs: PracticeLogEntry[];
  onSignInGoogle: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSaveJournalEntry: (reflection: string) => Promise<void>;
}

const CHAT_QUICK_PROMPTS = [
  '最近工作压力大总失眠，师父有何安心之法？',
  '帮我检索中国现实中适合周末静修的清幽古刹',
  '如何在日常通勤里练习正念呼吸？',
];

function floatTo16BitPCMBase64(input: Float32Array, inputSampleRate: number): string {
  const targetRate = 16000;
  const ratio = inputSampleRate / targetRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const idx = Math.min(input.length - 1, Math.floor(i * ratio));
    const s = Math.max(-1, Math.min(1, input[idx]));
    pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  const bytes = new Uint8Array(pcm.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PCM24kToFloat32(b64: string): Float32Array {
  const binary = atob(b64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) bytes[i] = binary.charCodeAt(i);
  const int16 = new Int16Array(bytes.buffer);
  const floats = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    floats[i] = int16[i] / 32768;
  }
  return floats;
}

export const ZenMasterDrawer: React.FC<ZenMasterDrawerProps> = ({
  open,
  initialTab = 'chat',
  onClose,
  dharmaName,
  onChangeDharmaName,
  season,
  solarHour,
  weather,
  woodfishCount,
  meditatedSeconds,
  daoXing,
  dailySecondsMap,
  firestoreSessions,
  authUser,
  authLoading,
  syncingCloud,
  practiceLogs,
  onSignInGoogle,
  onSignOut,
  onSaveJournalEntry,
}) => {
  const [tab, setTab] = useState<'chat' | 'live' | 'archive'>(initialTab);

  // Sync external initial tab changes when opening
  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  // ---- Tab 1: AI Chat + Google Search Grounding + Transcribe ----
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'welcome',
      role: 'model',
      text: '阿弥陀佛。山风正好，客僧远道而来，不妨坐下饮半盏粗茶。心中有何烦忧、禅理疑惑，或想寻访尘世清幽之地，皆可畅谈。',
    },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatBusy, setChatBusy] = useState(false);
  const [useSearch, setUseSearch] = useState(false);
  const [fastMode, setFastMode] = useState(false);
  const [chatError, setChatError] = useState('');
  const chatScrollRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    chatScrollRef.current?.scrollTo({
      top: chatScrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages, chatBusy]);

  // Microphone recording for gemini-3.5-transcribe (shared helper for Chat & Journal)
  const [transcribingTarget, setTranscribingTarget] = useState<'chat' | 'journal' | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);

  const toggleDictation = async (target: 'chat' | 'journal') => {
    if (transcribingTarget) {
      mediaRecorderRef.current?.stop();
      return;
    }

    try {
      setChatError('');
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      recordedChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordedChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        setTranscribingTarget(null);
        if (blob.size < 400) return;

        try {
          const buf = await blob.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let binary = '';
          const step = 0x8000;
          for (let i = 0; i < bytes.length; i += step) {
            binary += String.fromCharCode(...bytes.subarray(i, i + step));
          }
          const audioBase64 = btoa(binary);
          const res = await fetch('/api/ai/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audioBase64, mimeType }),
          });
          const data = await res.json();
          if (data.transcript) {
            if (target === 'chat') {
              setChatInput((prev) => (prev ? `${prev} ${data.transcript}` : data.transcript));
            } else {
              setJournalInput((prev) => (prev ? `${prev} ${data.transcript}` : data.transcript));
            }
          }
        } catch {
          setChatError('语音转写未能完成，请检查网络后重试。');
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setTranscribingTarget(target);
    } catch {
      setChatError('未能获取麦克风权限，请允许浏览器访问麦克风。');
    }
  };

  const sendChatMessage = async (overrideText?: string) => {
    const text = (overrideText ?? chatInput).trim();
    if (!text || chatBusy) return;

    setChatError('');
    if (!overrideText) setChatInput('');

    const userMsg: ChatMessage = {
      id: `u-${Date.now()}`,
      role: 'user',
      text,
    };
    const nextHistory = [...messages, userMsg];
    setMessages(nextHistory);
    setChatBusy(true);

    try {
      const hourStr = `${String(Math.floor(solarHour)).padStart(2, '0')}:00`;
      const contextSummary = `来访行者法号「${dharmaName}」，庭院正值${season}季、${hourStr}、天气${weather}，已敲木鱼${woodfishCount}下，静坐${Math.floor(meditatedSeconds / 60)}分钟。`;

      const res = await fetch('/api/ai/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: text,
          history: nextHistory.slice(1, -1).map((m) => ({ role: m.role, text: m.text })),
          useSearch,
          fastMode,
          contextSummary,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || '禅师正在入定，请稍候再试');
      }

      setMessages((prev) => [
        ...prev,
        {
          id: `m-${Date.now()}`,
          role: 'model',
          text: data.reply,
          sources: data.groundingSources,
          modelUsed: data.modelUsed,
        },
      ]);
    } catch (err: unknown) {
      setChatError(err instanceof Error ? err.message : '请求未能成功');
    } finally {
      setChatBusy(false);
    }
  };

  // ---- Tab 2: Gemini Live API Real-Time Voice Session ----
  const [liveStatus, setLiveStatus] = useState<'idle' | 'connecting' | 'connected' | 'error'>('idle');
  const [liveError, setLiveError] = useState('');
  const [liveLogs, setLiveLogs] = useState<{ role: 'user' | 'model'; text: string }[]>([]);

  const wsRef = useRef<WebSocket | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const playCtxRef = useRef<AudioContext | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);

  const stopLiveSession = () => {
    try {
      processorRef.current?.disconnect();
      processorRef.current = null;
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current = null;
      micCtxRef.current?.close();
      micCtxRef.current = null;

      activeSourcesRef.current.forEach((s) => {
        try {
          s.stop();
        } catch {
          // ignore
        }
      });
      activeSourcesRef.current = [];
      playCtxRef.current?.close();
      playCtxRef.current = null;

      wsRef.current?.close();
      wsRef.current = null;
    } catch {
      // ignore cleanup errors
    }
    setLiveStatus('idle');
  };

  useEffect(() => {
    if (!open && liveStatus !== 'idle') {
      stopLiveSession();
    }
  }, [open, liveStatus]);

  useEffect(() => {
    return () => {
      stopLiveSession();
    };
  }, []);

  const startLiveSession = async () => {
    if (liveStatus === 'connecting' || liveStatus === 'connected') return;
    setLiveError('');
    setLiveStatus('connecting');

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      micStreamRef.current = stream;

      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const playCtx = new AudioCtx({ sampleRate: 24000 });
      playCtxRef.current = playCtx;
      nextStartTimeRef.current = playCtx.currentTime;

      const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${proto}//${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.ready) {
            setLiveStatus('connected');
          } else if (msg.error) {
            setLiveError(msg.error);
            setLiveStatus('error');
          } else if (msg.interrupted) {
            activeSourcesRef.current.forEach((s) => {
              try {
                s.stop();
              } catch {
                // ignore
              }
            });
            activeSourcesRef.current = [];
            if (playCtxRef.current) {
              nextStartTimeRef.current = playCtxRef.current.currentTime;
            }
          } else if (msg.audio && playCtxRef.current) {
            const pCtx = playCtxRef.current;
            const samples = base64PCM24kToFloat32(msg.audio);
            const buf = pCtx.createBuffer(1, samples.length, 24000);
            buf.getChannelData(0).set(samples);

            const src = pCtx.createBufferSource();
            src.buffer = buf;
            src.connect(pCtx.destination);

            const startAt = Math.max(nextStartTimeRef.current, pCtx.currentTime);
            src.start(startAt);
            nextStartTimeRef.current = startAt + buf.duration;
            activeSourcesRef.current.push(src);
            src.onended = () => {
              activeSourcesRef.current = activeSourcesRef.current.filter((item) => item !== src);
            };
          } else if (msg.inputTranscript) {
            setLiveLogs((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'user') {
                return [...prev.slice(0, -1), { role: 'user', text: last.text + msg.inputTranscript }];
              }
              return [...prev, { role: 'user', text: msg.inputTranscript }];
            });
          } else if (msg.outputTranscript) {
            setLiveLogs((prev) => {
              const last = prev[prev.length - 1];
              if (last && last.role === 'model') {
                return [...prev.slice(0, -1), { role: 'model', text: last.text + msg.outputTranscript }];
              }
              return [...prev, { role: 'model', text: msg.outputTranscript }];
            });
          }
        } catch {
          // ignore malformed frames
        }
      };

      ws.onopen = () => {
        const micCtx = new AudioCtx();
        micCtxRef.current = micCtx;
        const source = micCtx.createMediaStreamSource(stream);
        const processor = micCtx.createScriptProcessor(4096, 1, 1);
        processorRef.current = processor;

        processor.onaudioprocess = (e) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          const input = e.inputBuffer.getChannelData(0);
          const b64 = floatTo16BitPCMBase64(input, micCtx.sampleRate);
          ws.send(JSON.stringify({ audio: b64 }));
        };

        source.connect(processor);
        processor.connect(micCtx.destination);
      };

      ws.onerror = () => {
        setLiveError('实时语音通道连接异常');
        setLiveStatus('error');
      };

      ws.onclose = () => {
        setLiveStatus((s) => (s === 'error' ? 'error' : 'idle'));
      };
    } catch {
      setLiveError('未能开启麦克风，请允许语音权限后再试。');
      setLiveStatus('error');
    }
  };

  // ---- Tab 3: Cloud Sanctuary Journal & Achievements ----
  const [nameDraft, setNameDraft] = useState(dharmaName);
  const [journalInput, setJournalInput] = useState('');
  const [journalSaving, setJournalSaving] = useState(false);
  const [achFilter, setAchFilter] = useState<'all' | AchievementCategory>('all');

  useEffect(() => {
    setNameDraft(dharmaName);
  }, [dharmaName]);

  const achievementsEval = evaluateZenAchievements(woodfishCount, meditatedSeconds);
  const daoXingRealm = evaluateDaoXingRealm(daoXing);
  const visibleAchievements =
    achFilter === 'all'
      ? achievementsEval.items
      : achievementsEval.items.filter((a) => a.category === achFilter);

  const tierStyle = (tier: AchievementTier, unlocked: boolean) => {
    if (!unlocked) {
      return 'border-white/10 bg-white/5 text-[#7E7B73]';
    }
    if (tier === '禅境') {
      return 'border-[#D8B37C]/50 bg-[#D8B37C]/15 text-[#F0D3A0]';
    }
    if (tier === '精进') {
      return 'border-[#5B8C7A]/55 bg-[#5B8C7A]/20 text-[#9FD0BE]';
    }
    if (tier === '清修') {
      return 'border-[#7FA395]/45 bg-[#23322B] text-[#C5E0D5]';
    }
    return 'border-white/20 bg-white/10 text-[#EAE6DF]';
  };

  if (!open) return null;

  return (
    <div className="fixed inset-y-0 right-0 z-40 w-full max-w-[460px] border-l border-white/10 bg-[#131815] shadow-2xl flex flex-col">
      {/* Drawer Header */}
      <div className="flex items-center justify-between px-5 py-4 border-b border-white/10">
        <div>
          <h2 className="font-display text-lg text-[#F0ECE4]">栖云方丈室</h2>
          <p className="text-xs text-[#9C988F]">禅师问答 · 实时语音 · 云端修行录</p>
        </div>
        <button
          onClick={onClose}
          className="p-2 rounded-lg text-[#A8A39A] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          aria-label="关闭方丈室"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tab Strip */}
      <div className="grid grid-cols-3 gap-1.5 p-2.5 border-b border-white/10 bg-[#101412]">
        {[
          { id: 'chat' as const, label: '禅师茶谈' },
          { id: 'live' as const, label: '实时语音' },
          { id: 'archive' as const, label: '云端行脚' },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => setTab(item.id)}
            className={`py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              tab === item.id
                ? 'bg-[#5B8C7A] text-white'
                : 'text-[#B8B2A6] hover:text-white hover:bg-white/5'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Multi-Turn AI Chat + Search Grounding */}
      {tab === 'chat' && (
        <div className="flex-1 flex flex-col min-h-0">
          {/* Controls bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-white/10 bg-[#151B18] text-xs">
            <button
              onClick={() => setUseSearch((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border transition-colors cursor-pointer ${
                useSearch
                  ? 'border-[#D8B37C]/50 bg-[#D8B37C]/15 text-[#E8C892]'
                  : 'border-white/10 bg-white/5 text-[#A8A39A] hover:text-white'
              }`}
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{useSearch ? '联网检索已启' : '联网检索'}</span>
            </button>

            <button
              onClick={() => setFastMode((v) => !v)}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border transition-colors cursor-pointer ${
                fastMode
                  ? 'border-[#5B8C7A]/60 bg-[#5B8C7A]/20 text-[#9FD0BE]'
                  : 'border-white/10 bg-white/5 text-[#A8A39A] hover:text-white'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{fastMode ? '速答模式' : '深思禅意'}</span>
            </button>
          </div>

          {/* Messages */}
          <div ref={chatScrollRef} className="flex-1 overflow-y-auto p-4 space-y-4">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${m.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[88%] rounded-xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap ${
                    m.role === 'user'
                      ? 'bg-[#2C463C] text-[#F4F1EA]'
                      : 'bg-[#1B221E] border border-white/10 text-[#EAE6DF]'
                  }`}
                >
                  {m.text}
                </div>

                {m.sources && m.sources.length > 0 && (
                  <div className="mt-1.5 max-w-[88%] space-y-1">
                    <div className="text-[11px] text-[#9C988F]">检索参考：</div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.sources.slice(0, 4).map((src, i) => (
                        <a
                          key={i}
                          href={src.uri}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[11px] text-[#8BB8A6] underline underline-offset-2 hover:text-white truncate max-w-[200px]"
                        >
                          {src.title}
                        </a>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}

            {chatBusy && (
              <div className="text-xs text-[#9C988F] px-1">
                栖云禅师正在烹茶思索...
              </div>
            )}

            {chatError && (
              <div className="text-xs text-[#E5988B] bg-[#3A1E1B] border border-[#E5988B]/30 rounded-lg px-3 py-2">
                {chatError}
              </div>
            )}
          </div>

          {/* Quick prompts */}
          <div className="px-4 pb-2 flex gap-1.5 overflow-x-auto">
            {CHAT_QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                onClick={() => sendChatMessage(q)}
                className="px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-[11px] text-[#CFCBC2] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {/* Input */}
          <div className="p-3 border-t border-white/10 bg-[#101412] flex items-center gap-2">
            <button
              onClick={() => toggleDictation('chat')}
              title="语音输入转文字"
              className={`p-2.5 rounded-lg transition-colors shrink-0 cursor-pointer ${
                transcribingTarget === 'chat'
                  ? 'bg-[#C45D47] text-white'
                  : 'bg-white/5 text-[#CFCBC2] hover:bg-white/10'
              }`}
            >
              {transcribingTarget === 'chat' ? (
                <MicOff className="w-4 h-4" />
              ) : (
                <Mic className="w-4 h-4" />
              )}
            </button>

            <input
              type="text"
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  sendChatMessage();
                }
              }}
              placeholder={
                transcribingTarget === 'chat' ? '正在聆听语音，再点停止...' : '向禅师请教或检索静修地...'
              }
              className="flex-1 bg-[#1B221E] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#EAE6DF] placeholder:text-[#7E7B73] focus:outline-none focus:border-[#5B8C7A]"
            />

            <button
              onClick={() => sendChatMessage()}
              disabled={chatBusy || !chatInput.trim()}
              className="p-2.5 rounded-lg bg-[#5B8C7A] text-white hover:bg-[#4E7A6A] disabled:opacity-40 transition-colors shrink-0 cursor-pointer"
              aria-label="发送"
            >
              <Send className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: Gemini Live Real-Time Voice Conversation */}
      {tab === 'live' && (
        <div className="flex-1 flex flex-col justify-between p-5 gap-4 min-h-0">
          <div className="rounded-xl border border-white/10 bg-[#181E1B] p-4 text-center space-y-2">
            <h3 className="font-display text-base text-[#F0ECE4]">松风语音对谈</h3>
            <p className="text-xs text-[#A8A39A] leading-relaxed">
              开启后可直接开口与住持实时对谈，禅师会以温和人声应答并伴随呼吸引导。
            </p>
            <div className="pt-2 flex items-center justify-center gap-3">
              {liveStatus === 'connected' || liveStatus === 'connecting' ? (
                <button
                  onClick={stopLiveSession}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#A94A38] hover:bg-[#923E2E] text-white text-sm font-medium cursor-pointer"
                >
                  <PhoneOff className="w-4 h-4" />
                  <span>{liveStatus === 'connecting' ? '正在接通禅室...' : '结束对谈'}</span>
                </button>
              ) : (
                <button
                  onClick={startLiveSession}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#5B8C7A] hover:bg-[#4E7A6A] text-white text-sm font-medium cursor-pointer"
                >
                  <PhoneCall className="w-4 h-4" />
                  <span>开启实时语音茶谈</span>
                </button>
              )}
            </div>
            {liveStatus === 'connected' && (
              <div className="text-xs text-[#8BB8A6] pt-1">
                语音通道已连通 · 请自然开口说话
              </div>
            )}
            {liveError && <div className="text-xs text-[#E5988B] pt-1">{liveError}</div>}
          </div>

          {liveStatus === 'connected' && (
            <div className="flex flex-wrap gap-2">
              {['师父，请用语音带我做三次深呼吸', '此刻心很乱，听不到山风怎么办'].map((prompt) => (
                <button
                  key={prompt}
                  onClick={() => {
                    if (wsRef.current?.readyState === WebSocket.OPEN) {
                      wsRef.current.send(JSON.stringify({ text: prompt }));
                      setLiveLogs((prev) => [...prev, { role: 'user', text: prompt }]);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#CFCBC2] cursor-pointer"
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          <div className="flex-1 overflow-y-auto rounded-xl border border-white/10 bg-[#101412] p-4 space-y-3">
            {liveLogs.length === 0 ? (
              <p className="text-xs text-[#7E7B73] text-center mt-8">
                语音字幕记录将实时显示于此
              </p>
            ) : (
              liveLogs.map((entry, idx) => (
                <div
                  key={idx}
                  className={`text-xs leading-relaxed ${
                    entry.role === 'user' ? 'text-[#A8C8BA]' : 'text-[#EAE6DF]'
                  }`}
                >
                  <span className="font-medium mr-1.5">
                    {entry.role === 'user' ? `${dharmaName}:` : '栖云禅师:'}
                  </span>
                  <span>{entry.text}</span>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Cloud Archive (Google Auth + Firestore + Cloud SQL + Voice Journal) */}
      {tab === 'archive' && (
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {/* Google Auth Card */}
          <div className="rounded-xl border border-white/10 bg-[#181E1B] p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-full bg-[#24322B] border border-[#5B8C7A]/40 flex items-center justify-center text-[#8BB8A6]">
                  <UserIcon className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-sm font-medium text-[#F0ECE4]">
                    {authUser ? authUser.displayName || dharmaName : '山中访客（本地暂存）'}
                  </div>
                  <div className="text-xs text-[#9C988F]">
                    {authUser ? authUser.email : '登录后同步功德与心境档案至云端'}
                  </div>
                </div>
              </div>

              {authUser ? (
                <button
                  onClick={onSignOut}
                  disabled={authLoading}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs text-[#EAE6DF] cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>退出</span>
                </button>
              ) : (
                <button
                  onClick={onSignInGoogle}
                  disabled={authLoading}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5B8C7A] hover:bg-[#4E7A6A] text-xs font-medium text-white cursor-pointer"
                >
                  <LogIn className="w-3.5 h-3.5" />
                  <span>{authLoading ? '连接中...' : 'Google 登录云存'}</span>
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2.5 pt-2 border-t border-white/10">
              <div className="rounded-lg bg-[#121614] px-3 py-2.5">
                <div className="text-[11px] text-[#9C988F]">累计木鱼</div>
                <div className="font-tabular text-base text-[#D8B37C] mt-0.5">{woodfishCount}</div>
              </div>
              <div className="rounded-lg bg-[#121614] px-3 py-2.5">
                <div className="text-[11px] text-[#9C988F]">累计静坐</div>
                <div className="font-tabular text-base text-[#8BB8A6] mt-0.5">
                  {Math.floor(meditatedSeconds / 60)}m {meditatedSeconds % 60}s
                </div>
              </div>
              <div className="rounded-lg bg-[#121614] px-3 py-2.5">
                <div className="text-[11px] text-[#9C988F]">道行 · {daoXingRealm.realmTitle}</div>
                <div className="font-tabular text-base text-[#F0D3A0] mt-0.5">{daoXing}</div>
              </div>
            </div>
          </div>

          {/* 七日修行趋势 · Recharts 可视化图表 */}
          <PracticeTrendChart
            dailySecondsMap={dailySecondsMap}
            practiceLogs={practiceLogs}
            firestoreSessions={firestoreSessions}
          />

          {/* 修行成就 · 阶位勋章模块 */}
          <div className="rounded-xl border border-[#D8B37C]/25 bg-[#161C19] p-4 space-y-3.5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Award className="w-4 h-4 text-[#D8B37C]" />
                  <h3 className="font-display text-sm text-[#F4F1EA]">修行成就 · 阶位勋章</h3>
                </div>
                <p className="text-[11px] text-[#9C988F] mt-0.5">
                  依累计木鱼与静坐时长自动证得阶位
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs font-medium text-[#D8B37C]">
                  {achievementsEval.currentRank}
                </div>
                <div className="font-tabular text-[11px] text-[#8BB8A6]">
                  已证 {achievementsEval.unlockedCount} / {achievementsEval.totalCount}
                </div>
              </div>
            </div>

            {/* Overall Achievement Progress */}
            <div className="space-y-1.5">
              <div className="h-1.5 w-full rounded-full bg-[#101412] overflow-hidden">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#5B8C7A] to-[#D8B37C] transition-all duration-300"
                  style={{
                    width: `${Math.round(
                      (achievementsEval.unlockedCount / achievementsEval.totalCount) * 100
                    )}%`,
                  }}
                />
              </div>
              {achievementsEval.nextAchievement && (
                <div className="flex items-center justify-between text-[11px] text-[#9C988F]">
                  <span>
                    下一阶位：{achievementsEval.nextAchievement.title}（
                    {achievementsEval.nextAchievement.rankTitle}）
                  </span>
                  <span className="font-tabular text-[#CFCBC2]">
                    {achievementsEval.nextAchievement.progressLabel}
                  </span>
                </div>
              )}
            </div>

            {/* Category Filter Strip */}
            <div className="flex items-center gap-1.5">
              {[
                { id: 'all' as const, label: '全部' },
                { id: 'woodfish' as const, label: '木鱼清音' },
                { id: 'meditation' as const, label: '静坐止水' },
                { id: 'harmony' as const, label: '双修禅境' },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setAchFilter(cat.id)}
                  className={`px-2.5 py-1 rounded-md text-[11px] transition-colors cursor-pointer ${
                    achFilter === cat.id
                      ? 'bg-[#5B8C7A] text-white'
                      : 'bg-[#121614] text-[#A8A39A] hover:text-white'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Medal Cards Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {visibleAchievements.map((ach) => (
                <div
                  key={ach.id}
                  className={`rounded-lg border p-3 transition-colors flex flex-col justify-between gap-2 ${
                    ach.unlocked
                      ? 'border-[#D8B37C]/35 bg-[#1B231F]'
                      : 'border-white/8 bg-[#121614]/85 opacity-80'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-7 h-7 rounded-lg border flex items-center justify-center shrink-0 ${
                          ach.unlocked
                            ? 'border-[#D8B37C]/45 bg-[#2A261D] text-[#D8B37C]'
                            : 'border-white/10 bg-[#181D1A] text-[#6E6B64]'
                        }`}
                      >
                        {ach.category === 'woodfish' ? (
                          <Bell className="w-3.5 h-3.5" />
                        ) : ach.category === 'meditation' ? (
                          <Droplets className="w-3.5 h-3.5" />
                        ) : (
                          <Sparkles className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`font-display text-xs truncate ${
                              ach.unlocked ? 'text-[#F4F1EA]' : 'text-[#A8A39A]'
                            }`}
                          >
                            {ach.title}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#8BB8A6] truncate">
                          阶位：{ach.rankTitle}
                        </div>
                      </div>
                    </div>

                    <span
                      className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${tierStyle(
                        ach.tier,
                        ach.unlocked
                      )}`}
                    >
                      {ach.tier}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    <div className="text-[11px] text-[#9C988F] leading-snug">
                      {ach.unlocked ? `「${ach.poem}」` : ach.requirementText}
                    </div>

                    {ach.unlocked ? (
                      <div className="flex items-center justify-between text-[10px] text-[#D8B37C]">
                        <span className="inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>已解锁</span>
                        </span>
                        <span className="font-tabular text-[#8BB8A6]">{ach.progressLabel}</span>
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="h-1 w-full rounded-full bg-[#1C221F] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#5B8C7A]"
                            style={{ width: `${Math.round(ach.progress * 100)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-[#7E7B73]">
                          <span className="inline-flex items-center gap-1">
                            <Lock className="w-2.5 h-2.5" />
                            <span>修行中</span>
                          </span>
                          <span className="font-tabular">{ach.progressLabel}</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Dharma Name Editor */}
          <div className="rounded-xl border border-white/10 bg-[#181E1B] p-4 space-y-2.5">
            <label className="text-xs text-[#CFCBC2] block">行者法号</label>
            <div className="flex gap-2">
              <input
                type="text"
                maxLength={24}
                value={nameDraft}
                onChange={(e) => setNameDraft(e.target.value)}
                className="flex-1 bg-[#121614] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#EAE6DF] focus:outline-none focus:border-[#5B8C7A]"
              />
              <button
                onClick={() => {
                  const trimmed = nameDraft.trim();
                  if (trimmed) onChangeDharmaName(trimmed);
                }}
                className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-white cursor-pointer"
              >
                改名
              </button>
            </div>
          </div>

          {/* Mindfulness Reflection Journal with Voice Transcribe */}
          <div className="rounded-xl border border-white/10 bg-[#181E1B] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#EAE6DF]">记一笔今日禅思</span>
              <button
                onClick={() => toggleDictation('journal')}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs cursor-pointer ${
                  transcribingTarget === 'journal'
                    ? 'bg-[#C45D47] text-white'
                    : 'bg-white/5 text-[#CFCBC2] hover:bg-white/10'
                }`}
              >
                {transcribingTarget === 'journal' ? (
                  <MicOff className="w-3.5 h-3.5" />
                ) : (
                  <Mic className="w-3.5 h-3.5" />
                )}
                <span>{transcribingTarget === 'journal' ? '停止录音' : '语音记禅'}</span>
              </button>
            </div>
            <textarea
              rows={3}
              maxLength={320}
              value={journalInput}
              onChange={(e) => setJournalInput(e.target.value)}
              placeholder="听见一声风铃，或是放下了一件执念……"
              className="w-full bg-[#121614] border border-white/10 rounded-lg px-3 py-2 text-xs text-[#EAE6DF] placeholder:text-[#7E7B73] focus:outline-none focus:border-[#5B8C7A]"
            />
            <div className="flex items-center justify-between">
              <span className="text-[11px] text-[#9C988F]">
                {syncingCloud ? '正在同步云端...' : authUser ? '自动写入 Cloud SQL & Firestore' : '本地保存，登录后同步'}
              </span>
              <button
                disabled={!journalInput.trim() || journalSaving}
                onClick={async () => {
                  if (!journalInput.trim()) return;
                  setJournalSaving(true);
                  await onSaveJournalEntry(journalInput.trim());
                  setJournalInput('');
                  setJournalSaving(false);
                }}
                className="px-4 py-1.5 rounded-lg bg-[#5B8C7A] hover:bg-[#4E7A6A] disabled:opacity-40 text-xs text-white cursor-pointer"
              >
                {journalSaving ? '保存中...' : '存录禅记'}
              </button>
            </div>
          </div>

          {/* Recent Practice Logs */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-medium text-[#A8A39A]">近期修行印记</h4>
            {practiceLogs.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#151A17] p-4 text-xs text-[#7E7B73]">
                暂无记录。静坐一炷香或写一则禅记后，印记将长留于此。
              </div>
            ) : (
              <div className="space-y-2">
                {practiceLogs.slice(0, 8).map((log) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-white/10 bg-[#151A17] px-3.5 py-2.5 space-y-1"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#D8B37C]">
                        {log.activityType === 'meditation'
                          ? '静坐息观'
                          : log.activityType === 'garden'
                            ? '沙庭理禅'
                            : log.activityType === 'fortune'
                              ? '每日一签'
                              : '山居随笔'}
                      </span>
                      <span className="font-tabular text-[#9C988F]">
                        {log.season} ·{' '}
                        {log.durationSeconds > 0
                          ? `${Math.max(1, Math.round(log.durationSeconds / 60))}m`
                          : log.activityType === 'fortune'
                            ? '禅签'
                            : '心境'}
                      </span>
                    </div>
                    {log.reflection && (
                      <p className="text-xs text-[#EAE6DF] leading-relaxed">{log.reflection}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
