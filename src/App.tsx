/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  Award,
  Camera,
  ChevronDown,
  CloudRain,
  CloudSnow,
  Compass,
  Dices,
  Eye,
  EyeOff,
  Flame,
  Image as ImageIcon,
  LocateFixed,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Pause,
  PhoneCall,
  Play,
  Shuffle,
  Sliders,
  Sparkles,
  Sun,
  User as UserIcon,
  Users,
  Volume2,
  VolumeX,
  Wind,
  X,
} from 'lucide-react';
import zenTempleBackdrop from './assets/images/zen_temple_backdrop_1794660374009.jpg';
import { zenAudio } from './audio/ZenAudioEngine';
import { BreathGuideOverlay } from './components/BreathGuideOverlay';
import { DailyFortuneModal } from './components/DailyFortuneModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { MorningPracticePanel } from './components/MorningPracticePanel';
import {
  FirestoreSessionSummary,
  toLocalDateKey,
} from './components/PracticeTrendChart';
import { SoundscapePanel } from './components/SoundscapePanel';
import { TempleWorld3D } from './components/TempleWorld3D';
import { ZenGardenCanvas } from './components/ZenGardenCanvas';
import { ZenMasterDrawer } from './components/ZenMasterDrawer';
import { evaluateZenAchievements } from './data/achievements';
import {
  drawRandomFortuneLot,
  getFortuneLotById,
  loadTodayFortuneRecord,
  saveTodayFortuneRecord,
} from './data/fortuneLots';
import {
  DAILY_BONUS_XP,
  createFreshDailyProgress,
  evaluateDaoXingRealm,
  evaluateMorningQuests,
  getLocalDateKey,
  loadDailyPracticeProgress,
} from './data/morningPractice';
import { TEMPLES, TEMPLE_LIST, generateRandomNpcs } from './data/temples';
import {
  INITIAL_LANTERNS,
  SEASON_META,
  WEATHER_META,
  generateDharmaName,
} from './data/zenContent';
import {
  auth,
  fetchUserSessionsFromFirestore,
  googleAuthProvider,
  saveFirestoreLantern,
  saveFirestoreSession,
  syncUserProfileToFirestore,
} from './lib/firebase';
import {
  CameraPreset,
  CourtyardMode,
  DailyFortuneRecord,
  DailyPracticeProgress,
  FloatingLantern,
  GameState,
  MorningQuestId,
  NpcProfile,
  PracticeLogEntry,
  Season,
  SoundLayers,
  TempleId,
  Weather,
  WorldHotspotId,
  ZenFortuneLot,
} from './types/zen';

type ActiveModal = 'none' | 'garden' | 'meditate' | 'sound' | 'lantern' | 'fortune';

const SEASON_ORDER: Season[] = ['spring', 'summer', 'autumn', 'winter'];
const WEATHER_ORDER: Weather[] = ['clear', 'mist', 'rain', 'snow'];
const CAMERA_ORDER: CameraPreset[] = ['follow', 'overview', 'contemplate'];

const CAMERA_LABEL: Record<CameraPreset, string> = {
  follow: '第三人称跟随',
  overview: '宏观鸟瞰',
  contemplate: '殿前静观',
};

function getShichenLabel(hour: number): string {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 23 || h < 1) return '子时';
  if (h < 3) return '丑时';
  if (h < 5) return '寅时';
  if (h < 7) return '卯时';
  if (h < 9) return '辰时';
  if (h < 11) return '巳时';
  if (h < 13) return '午时';
  if (h < 15) return '未时';
  if (h < 17) return '申时';
  if (h < 19) return '酉时';
  if (h < 21) return '戌时';
  return '亥时';
}

function formatHourClock(hour: number): string {
  const whole = Math.floor(hour) % 24;
  const mins = Math.floor((hour - Math.floor(hour)) * 60);
  return `${String(whole).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
}

export default function App() {
  const [gameState, setGameState] = useState<GameState>('TITLE');
  const [dharmaName, setDharmaName] = useState<string>(() => {
    try {
      return localStorage.getItem('pinewind_dharma_name') || '栖云行者';
    } catch {
      return '栖云行者';
    }
  });

  // Temple & 3D World Environment State
  const [templeId, setTempleId] = useState<TempleId>('pinewind');
  const [npcs, setNpcs] = useState<NpcProfile[]>(() => generateRandomNpcs('pinewind', 5));
  const [activeNpcDialogue, setActiveNpcDialogue] = useState<{
    npc: NpcProfile;
    quote: string;
    loading: boolean;
    maxim?: string;
    guidance?: string;
    suggestedAction?: 'woodfish' | 'meditate' | 'garden' | 'lantern' | 'bell' | 'bowl';
    error?: string;
  } | null>(null);
  const [npcQuestionInput, setNpcQuestionInput] = useState('');
  const npcConsultSeqRef = useRef(0);
  const [templeMenuOpen, setTempleMenuOpen] = useState(false);

  const [season, setSeason] = useState<Season>('autumn');
  const [solarHour, setSolarHour] = useState<number>(16.5); // Golden late-afternoon sun
  const [autoTimeFlow, setAutoTimeFlow] = useState<boolean>(true);
  const [weather, setWeather] = useState<Weather>('clear');
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('follow');
  const [courtyardMode, setCourtyardMode] = useState<CourtyardMode>('stroll');

  // Audio State
  const [audioActive, setAudioActive] = useState(false);
  const [soundLayers, setSoundLayers] = useState<SoundLayers>(
    SEASON_META.autumn.defaultSound
  );

  // Practice Counters & Lanterns
  const [woodfishCount, setWoodfishCount] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('pinewind_woodfish') || 0);
    } catch {
      return 0;
    }
  });
  const [meditatedSeconds, setMeditatedSeconds] = useState<number>(() => {
    try {
      return Number(localStorage.getItem('pinewind_meditated') || 0);
    } catch {
      return 0;
    }
  });
  const [dailySecondsMap, setDailySecondsMap] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem('pinewind_daily_meditation');
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });
  const [daoXing, setDaoXing] = useState<number>(() => {
    try {
      return Math.max(0, Number(localStorage.getItem('pinewind_daoxing_xp') || 0));
    } catch {
      return 0;
    }
  });
  const [dailyPractice, setDailyPractice] = useState<DailyPracticeProgress>(() =>
    loadDailyPracticeProgress('pinewind')
  );
  const [lanterns, setLanterns] = useState<FloatingLantern[]>(INITIAL_LANTERNS);

  // 3D Animation Pulse Triggers
  const [woodfishTrigger, setWoodfishTrigger] = useState(0);
  const [bellTrigger, setBellTrigger] = useState(0);
  const [bowlTrigger, setBowlTrigger] = useState(0);
  const [incenseTrigger, setIncenseTrigger] = useState(0);
  const [bowTrigger, setBowTrigger] = useState(0);
  const [locatePlayerTrigger, setLocatePlayerTrigger] = useState(0);

  // UI Overlays & Drawers
  const [titleBackdropMode, setTitleBackdropMode] = useState<'artwork' | 'live3d'>(
    'live3d'
  );
  const [hudHidden, setHudHidden] = useState(false);
  const [morningPanelOpen, setMorningPanelOpen] = useState(false);
  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<'chat' | 'live' | 'archive'>('chat');
  const [toastText, setToastText] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Wish Lantern Form + Voice Dictation
  const [wishInput, setWishInput] = useState('');
  const [wishRecording, setWishRecording] = useState(false);
  const wishRecorderRef = useRef<MediaRecorder | null>(null);
  const wishChunksRef = useRef<Blob[]>([]);

  // Firebase Auth & Cloud SQL Sync State
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [syncingCloud, setSyncingCloud] = useState(false);
  const [practiceLogs, setPracticeLogs] = useState<PracticeLogEntry[]>(() => {
    try {
      const raw = localStorage.getItem('pinewind_local_practice_logs_v1');
      return raw ? (JSON.parse(raw) as PracticeLogEntry[]) : [];
    } catch {
      return [];
    }
  });
  const [firestoreSessions, setFirestoreSessions] = useState<FirestoreSessionSummary[]>(
    []
  );
  const [dailyFortune, setDailyFortune] = useState<DailyFortuneRecord | null>(() =>
    loadTodayFortuneRecord()
  );
  const [activeFortuneLot, setActiveFortuneLot] = useState<ZenFortuneLot | null>(() => {
    const rec = loadTodayFortuneRecord();
    return rec ? getFortuneLotById(rec.lotId) || null : null;
  });
  const [fortuneDrawing, setFortuneDrawing] = useState(false);

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastText(null);
    }, 3400);
  }, []);

  // Persist local fallback stats
  useEffect(() => {
    try {
      localStorage.setItem('pinewind_dharma_name', dharmaName);
      localStorage.setItem('pinewind_woodfish', String(woodfishCount));
      localStorage.setItem('pinewind_meditated', String(meditatedSeconds));
      localStorage.setItem('pinewind_daily_meditation', JSON.stringify(dailySecondsMap));
      localStorage.setItem('pinewind_daoxing_xp', String(daoXing));
      localStorage.setItem('pinewind_morning_practice', JSON.stringify(dailyPractice));
      if (!authUser) {
        localStorage.setItem(
          'pinewind_local_practice_logs_v1',
          JSON.stringify(practiceLogs.slice(0, 30))
        );
      }
    } catch {
      // ignore storage quota errors
    }
  }, [
    dharmaName,
    woodfishCount,
    meditatedSeconds,
    dailySecondsMap,
    daoXing,
    dailyPractice,
    authUser,
    practiceLogs,
  ]);

  // Sync audio engine when layers, season, or weather change
  useEffect(() => {
    zenAudio.setSeason(season);
    zenAudio.setWeather(weather);
    zenAudio.updateLayers(soundLayers);
  }, [season, weather, soundLayers]);

  // Continuous solar time progression (~1 game-hour per 45s) for dynamic lighting, shadow length, and mist
  useEffect(() => {
    if (!autoTimeFlow) return;
    const id = window.setInterval(() => {
      setSolarHour((prev) => (prev + 0.008) % 24);
    }, 350);
    return () => window.clearInterval(id);
  }, [autoTimeFlow]);

  // Sync Firebase Auth + Load Cloud SQL State
  const unlockedIdsRef = useRef<Set<string> | null>(null);
  const suppressAchToastRef = useRef<boolean>(false);

  const loadCloudSanctuary = useCallback(
    async (user: User) => {
      setSyncingCloud(true);
      try {
        const token = await user.getIdToken();
        const [res, fsSessions] = await Promise.all([
          fetch('/api/sanctuary/state', {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetchUserSessionsFromFirestore(user.uid).catch(() => []),
        ]);
        if (Array.isArray(fsSessions) && fsSessions.length > 0) {
          setFirestoreSessions(fsSessions);
        }
        if (res.ok) {
          const data = await res.json();
          if (data.user) {
            suppressAchToastRef.current = true;
            if (data.user.dharmaName && data.user.dharmaName !== '栖云行者') {
              setDharmaName(data.user.dharmaName);
            }
            setWoodfishCount((c) => Math.max(c, Number(data.user.woodfishTotal || 0)));
            setMeditatedSeconds((s) =>
              Math.max(s, Number(data.user.meditatedSeconds || 0))
            );
          }
          if (Array.isArray(data.logs)) {
            setPracticeLogs(data.logs);
          }
          if (Array.isArray(data.lanterns) && data.lanterns.length > 0) {
            const dbLanterns: FloatingLantern[] = data.lanterns.map(
              (l: {
                id: number;
                wishText: string;
                dharmaName: string;
                posX: number;
                posZ: number;
                createdAt: string;
              }, idx: number) => ({
                id: `sql-${l.id}`,
                text: l.wishText,
                author: l.dharmaName,
                xRatio: 0.65 + ((idx * 17) % 25) / 100,
                yRatio: 0.72 + ((idx * 13) % 18) / 100,
                phase: idx * 1.3,
                createdAt: new Date(l.createdAt).getTime() || Date.now(),
              })
            );
            setLanterns([...dbLanterns, ...INITIAL_LANTERNS]);
          }
        }
      } catch {
        // non-blocking fallback to local state
      } finally {
        setSyncingCloud(false);
      }
    },
    []
  );

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      if (user) {
        loadCloudSanctuary(user);
      }
    });
    return () => unsub();
  }, [loadCloudSanctuary]);

  const syncProgressToCloud = useCallback(
    async (opts?: {
      woodfishTotal?: number;
      meditatedSec?: number;
      nextName?: string;
      logEntry?: {
        activityType: string;
        durationSeconds: number;
        season: string;
        reflection?: string;
      };
    }) => {
      if (!authUser) return;
      setSyncingCloud(true);
      try {
        const token = await authUser.getIdToken();
        const wf = opts?.woodfishTotal ?? woodfishCount;
        const med = opts?.meditatedSec ?? meditatedSeconds;
        const name = opts?.nextName ?? dharmaName;

        const [sqlRes] = await Promise.all([
          fetch('/api/sanctuary/progress', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              dharmaName: name,
              woodfishTotal: wf,
              meditatedSeconds: med,
              preferredSeason: season,
              logEntry: opts?.logEntry,
            }),
          }),
          syncUserProfileToFirestore({
            uid: authUser.uid,
            dharmaName: name,
            woodfishCount: wf,
            meditatedSeconds: med,
            preferredSeason: season,
          }),
          opts?.logEntry
            ? saveFirestoreSession({
                uid: authUser.uid,
                kind:
                  opts.logEntry.activityType === 'meditation'
                    ? 'meditation'
                    : opts.logEntry.activityType === 'garden'
                      ? 'garden'
                      : opts.logEntry.activityType === 'fortune'
                        ? 'fortune'
                        : 'stroll',
                durationSeconds: opts.logEntry.durationSeconds,
                season,
                reflection: opts.logEntry.reflection,
              })
            : Promise.resolve(),
        ]);

        if (sqlRes.ok) {
          const data = await sqlRes.json();
          if (data.createdLog) {
            setPracticeLogs((prev) => [data.createdLog, ...prev]);
          }
        }
      } catch {
        // silent retry on next milestone
      } finally {
        setSyncingCloud(false);
      }
    },
    [authUser, woodfishCount, meditatedSeconds, dharmaName, season]
  );

  // Automatic achievement unlock detection & celebration
  const achievementEval = useMemo(
    () => evaluateZenAchievements(woodfishCount, meditatedSeconds),
    [woodfishCount, meditatedSeconds]
  );

  useEffect(() => {
    const unlockedNow = achievementEval.items.filter((item) => item.unlocked);
    if (unlockedIdsRef.current === null || suppressAchToastRef.current) {
      unlockedIdsRef.current = new Set(unlockedNow.map((i) => i.id));
      suppressAchToastRef.current = false;
      return;
    }

    const newlyUnlocked = unlockedNow.filter(
      (item) => !unlockedIdsRef.current!.has(item.id)
    );
    if (newlyUnlocked.length > 0) {
      newlyUnlocked.forEach((item) => unlockedIdsRef.current!.add(item.id));
      const latest = newlyUnlocked[newlyUnlocked.length - 1];
      zenAudio.playSingingBowl(330);
      showToast(`解锁修行勋章「${latest.title}」· 晋阶 ${latest.rankTitle}`);
      if (authUser) {
        syncProgressToCloud({
          woodfishTotal: woodfishCount,
          meditatedSec: meditatedSeconds,
        });
      }
    }
  }, [
    achievementEval,
    authUser,
    woodfishCount,
    meditatedSeconds,
    showToast,
    syncProgressToCloud,
  ]);

  // Audio Controls
  const handleToggleAudio = useCallback(async () => {
    if (audioActive) {
      zenAudio.stop();
      setAudioActive(false);
    } else {
      await zenAudio.start(season, soundLayers);
      setAudioActive(true);
    }
  }, [audioActive, season, soundLayers]);

  const handleSelectSeason = useCallback((next: Season) => {
    setSeason(next);
    const meta = SEASON_META[next];
    setWeather(meta.defaultWeather);
    setSoundLayers(meta.defaultSound);
    showToast(`${meta.label} · ${meta.solarTerm}｜${meta.verse}`);
  }, [showToast]);

  const ensureTodayProgress = useCallback(
    (prev: DailyPracticeProgress): DailyPracticeProgress => {
      const todayKey = getLocalDateKey();
      if (prev.dateKey === todayKey) return prev;
      return createFreshDailyProgress(templeId, todayKey);
    },
    [templeId]
  );

  const handleSelectTemple = useCallback(
    (nextId: TempleId) => {
      const cfg = TEMPLES[nextId];
      setTempleId(nextId);
      setSeason(cfg.defaultSeason);
      setWeather(cfg.defaultWeather);
      setSolarHour(cfg.defaultHour);
      setSoundLayers(SEASON_META[cfg.defaultSeason].defaultSound);
      setNpcs(generateRandomNpcs(nextId, 5));
      setActiveNpcDialogue(null);
      setTempleMenuOpen(false);
      setDailyPractice((prev) => {
        const cur = ensureTodayProgress(prev);
        if (cur.templesVisitedToday.includes(nextId)) return cur;
        return {
          ...cur,
          templesVisitedToday: [...cur.templesVisitedToday, nextId],
        };
      });
      zenAudio.playTempleBell();
      showToast(`移步巡礼：${cfg.name} · ${cfg.subtitle}`);
    },
    [ensureTodayProgress, showToast]
  );

  const handleRerollNpcs = useCallback(() => {
    const fresh = generateRandomNpcs(templeId, 5);
    setNpcs(fresh);
    setActiveNpcDialogue(null);
    zenAudio.playWindChime(0.5);
    showToast(`山门迎新：${fresh.length} 位行者已入驻${TEMPLES[templeId].name}`);
  }, [templeId, showToast]);

  const consultNpcWithGemini = useCallback(
    async (npc: NpcProfile, fallbackQuote: string, customQuestion?: string) => {
      const seq = ++npcConsultSeqRef.current;
      const tMeta = TEMPLES[templeId];
      const sMeta = SEASON_META[season];
      const wLabel = WEATHER_META[weather].label;
      const shichenStr = getShichenLabel(solarHour);
      const clockStr = formatHourClock(solarHour);

      setActiveNpcDialogue((prev) => ({
        npc,
        quote: fallbackQuote,
        maxim: prev?.npc.id === npc.id ? prev.maxim : undefined,
        guidance: prev?.npc.id === npc.id ? prev.guidance : undefined,
        suggestedAction: prev?.npc.id === npc.id ? prev.suggestedAction : undefined,
        loading: true,
        error: undefined,
      }));

      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 10000);
      try {
        const res = await fetch('/api/ai/npc-consult', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            npcName: npc.name,
            npcTitle: npc.title,
            npcBehavior: npc.behavior,
            templeName: tMeta.name,
            templeSubtitle: tMeta.subtitle,
            templeDescription: tMeta.description,
            seasonLabel: sMeta.label,
            solarTerm: sMeta.solarTerm,
            weatherLabel: wLabel,
            shichen: shichenStr,
            clockStr,
            playerName: dharmaName,
            question: customQuestion || '',
          }),
        });
        const data = await res.json();
        if (npcConsultSeqRef.current !== seq) return;
        if (!res.ok) {
          throw new Error(data.error || '一时云雾遮山，未能听清行者语意');
        }
        setActiveNpcDialogue({
          npc,
          quote: fallbackQuote,
          loading: false,
          maxim: data.maxim,
          guidance: data.guidance,
          suggestedAction: data.suggestedAction,
        });
      } catch (err: unknown) {
        if (npcConsultSeqRef.current !== seq) return;
        setActiveNpcDialogue({
          npc,
          quote: fallbackQuote,
          loading: false,
          error:
            err instanceof Error && err.name === 'AbortError'
              ? '山岚信号微弱，先行奉上随缘禅语'
              : err instanceof Error
                ? err.message
                : '请教暂未连通，先行奉上随缘禅语',
        });
      } finally {
        window.clearTimeout(timeoutId);
      }
    },
    [templeId, season, weather, solarHour, dharmaName]
  );

  const handleNpcInteract = useCallback(
    (npc: NpcProfile, quote: string) => {
      zenAudio.playWindChime(0.55);
      setNpcQuestionInput('');
      setDailyPractice((prev) => {
        const cur = ensureTodayProgress(prev);
        if (cur.npcConsultsToday === 0) {
          setDaoXing((xp) => xp + 5);
        }
        return {
          ...cur,
          npcConsultsToday: cur.npcConsultsToday + 1,
        };
      });
      void consultNpcWithGemini(npc, quote);
    },
    [consultNpcWithGemini, ensureTodayProgress]
  );

  // Instrument & World Hotspot Interactions
  const strikeWoodfish = useCallback(() => {
    setWoodfishTrigger((n) => n + 1);
    setWoodfishCount((c) => {
      const next = c + 1;
      if (next % 5 === 0) {
        setDaoXing((xp) => xp + 2);
      }
      if (authUser && next % 10 === 0) {
        syncProgressToCloud({ woodfishTotal: next });
      }
      return next;
    });
    setDailyPractice((prev) => {
      const cur = ensureTodayProgress(prev);
      return {
        ...cur,
        woodfishToday: cur.woodfishToday + 1,
      };
    });
    zenAudio.playWoodenFish(1);
    setAudioActive(true);
  }, [authUser, ensureTodayProgress, syncProgressToCloud]);

  const strikeBell = useCallback(() => {
    setBellTrigger((n) => n + 1);
    zenAudio.playTempleBell();
    setAudioActive(true);
    showToast('鸣响古刹铜钟 · 钟声绕山梁');
  }, [showToast]);

  const strikeBowl = useCallback(() => {
    setBowlTrigger((n) => n + 1);
    zenAudio.playSingingBowl(264);
    setAudioActive(true);
    showToast('叩响观云颂钵 · 清音涤心尘');
  }, [showToast]);

  const offerIncense = useCallback(() => {
    setIncenseTrigger((n) => n + 1);
    zenAudio.playWindChime(0.65);
    setAudioActive(true);
    showToast('敬一炷檀香 · 青烟随风徐上');
  }, [showToast]);

  const bowMonk = useCallback(() => {
    setBowTrigger((n) => n + 1);
    zenAudio.playWindChime(0.45);
    showToast(`${dharmaName} 合十行礼`);
  }, [dharmaName, showToast]);

  const handleHotspotInteract = useCallback(
    (id: WorldHotspotId) => {
      if (id === 'woodfish') strikeWoodfish();
      else if (id === 'bell') strikeBell();
      else if (id === 'bowl') strikeBowl();
      else if (id === 'incense') offerIncense();
      else if (id === 'pond') {
        zenAudio.playWaterDrop();
        setAudioActive(true);
        setActiveModal('lantern');
      } else if (id === 'garden') {
        setCourtyardMode('garden');
        setActiveModal('garden');
      } else if (id === 'cushion') {
        setCourtyardMode('meditate');
        setActiveModal('meditate');
      }
    },
    [strikeWoodfish, strikeBell, strikeBowl, offerIncense]
  );

  // Global Keyboard Shortcuts in PLAYING mode
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.code === 'Space') {
        e.preventDefault();
        strikeWoodfish();
      } else if (e.code === 'KeyB') {
        e.preventDefault();
        bowMonk();
      } else if (e.code === 'KeyH') {
        e.preventDefault();
        setHudHidden((v) => !v);
      } else if (e.code === 'KeyC') {
        e.preventDefault();
        setCameraPreset('follow');
        setLocatePlayerTrigger((n) => n + 1);
        showToast(`镜头已回到「${dharmaName}」身旁`);
      } else if (e.code === 'Escape') {
        setActiveModal('none');
        setDrawerOpen(false);
        setTempleMenuOpen(false);
        setMorningPanelOpen(false);
        setActiveNpcDialogue(null);
        setCourtyardMode('stroll');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, strikeWoodfish, bowMonk]);

  const morningEval = useMemo(
    () => evaluateMorningQuests(dailyPractice),
    [dailyPractice]
  );
  const daoXingRealm = useMemo(() => evaluateDaoXingRealm(daoXing), [daoXing]);

  const handleClaimMorningQuest = useCallback(
    (questId: MorningQuestId) => {
      const quest = morningEval.quests.find((q) => q.id === questId);
      if (!quest || !quest.completed || quest.claimed) return;
      setDailyPractice((prev) => {
        const cur = ensureTodayProgress(prev);
        if (cur.claimedQuestIds.includes(questId)) return cur;
        return {
          ...cur,
          claimedQuestIds: [...cur.claimedQuestIds, questId],
        };
      });
      setDaoXing((xp) => xp + quest.rewardXp);
      zenAudio.playSingingBowl(330);
      showToast(`晨课「${quest.title}」完成 · 获得 +${quest.rewardXp} 道行`);
    },
    [morningEval.quests, ensureTodayProgress, showToast]
  );

  const handleClaimDailyBonus = useCallback(() => {
    if (!morningEval.canClaimDailyBonus) return;
    setDailyPractice((prev) => {
      const cur = ensureTodayProgress(prev);
      return { ...cur, dailyBonusClaimed: true };
    });
    setDaoXing((xp) => xp + DAILY_BONUS_XP);
    zenAudio.playTempleBell();
    showToast(`今日晨课全部圆满 · 额外获赐 +${DAILY_BONUS_XP} 道行`);
  }, [morningEval.canClaimDailyBonus, ensureTodayProgress, showToast]);

  const handleMorningQuickAction = useCallback(
    (questId: MorningQuestId) => {
      setMorningPanelOpen(false);
      if (questId === 'woodfish') {
        strikeWoodfish();
        showToast('可连续点击底部「木鱼」或按空格键积攒晨课计数');
      } else if (questId === 'meditate') {
        setCourtyardMode('meditate');
        setActiveModal('meditate');
      } else if (questId === 'pilgrimage') {
        setTempleMenuOpen(true);
        showToast('点选任意另一座禅院或点击院内行者请教即可完成巡礼');
      }
    },
    [strikeWoodfish, showToast]
  );

  const handleLocatePlayer = useCallback(() => {
    setCameraPreset('follow');
    setLocatePlayerTrigger((n) => n + 1);
    showToast(`镜头已回到「${dharmaName}」身旁`);
  }, [dharmaName, showToast]);

  const handleDrawDailyFortune = useCallback(
    async (isExtraDraw = false) => {
      if (fortuneDrawing) return;
      setFortuneDrawing(true);
      try {
        const todayKey = getLocalDateKey();
        const isFirstToday = !dailyFortune || dailyFortune.dateKey !== todayKey;
        const lot = drawRandomFortuneLot(activeFortuneLot?.id);
        const rec: DailyFortuneRecord = {
          dateKey: todayKey,
          lotId: lot.id,
          drawnAt: Date.now(),
        };
        setDailyFortune(rec);
        setActiveFortuneLot(lot);
        saveTodayFortuneRecord(rec);

        zenAudio.playSingingBowl(264);
        setAudioActive(true);

        if (isFirstToday && !isExtraDraw) {
          setDaoXing((xp) => xp + 15);
        }

        const reflection = `「${lot.lotNumber} · ${lot.tier}」${lot.title} — ${lot.teaching}`;
        if (authUser) {
          await syncProgressToCloud({
            logEntry: {
              activityType: 'fortune',
              durationSeconds: 0,
              season,
              reflection,
            },
          });
        } else {
          setPracticeLogs((prev) => [
            {
              id: `fortune-${Date.now()}`,
              activityType: 'fortune',
              durationSeconds: 0,
              season,
              reflection,
              createdAt: new Date().toISOString(),
            },
            ...prev,
          ]);
        }

        showToast(
          isFirstToday && !isExtraDraw
            ? `抽得「${lot.lotNumber} · ${lot.tier}」，已存入云端修行印记 (+15 道行)`
            : `再得「${lot.lotNumber} · ${lot.tier}」，已记入修行印记`
        );
      } finally {
        setFortuneDrawing(false);
      }
    },
    [
      fortuneDrawing,
      dailyFortune,
      activeFortuneLot,
      authUser,
      syncProgressToCloud,
      season,
      showToast,
    ]
  );

  // Enter Temple from TITLE
  const handleEnterTemple = async () => {
    setCameraPreset('follow');
    setGameState('PLAYING');
    setLocatePlayerTrigger((n) => n + 1);
    await zenAudio.start(season, soundLayers);
    setAudioActive(true);
    showToast(`欢迎入山，${dharmaName}。漫步庭院或点击法器即可共鸣。`);
  };

  // Sign-In & Sign-Out Handlers
  const handleSignInGoogle = async () => {
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleAuthProvider);
      showToast('Google 云端禅档已连通');
    } catch {
      showToast('未能完成登录，仍可单机静修');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    setAuthLoading(true);
    try {
      await signOut(auth);
      setPracticeLogs([]);
      setFirestoreSessions([]);
      showToast('已退归山林客席');
    } finally {
      setAuthLoading(false);
    }
  };

  // Wish Lantern Voice Dictation (gemini-3.5-transcribe)
  const toggleWishDictation = async () => {
    if (wishRecording) {
      wishRecorderRef.current?.stop();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : 'audio/mp4';
      const rec = new MediaRecorder(stream, { mimeType });
      wishChunksRef.current = [];
      rec.ondataavailable = (ev) => {
        if (ev.data.size > 0) wishChunksRef.current.push(ev.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        setWishRecording(false);
        const blob = new Blob(wishChunksRef.current, { type: mimeType });
        if (blob.size < 400) return;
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
          setWishInput((prev) => `${prev}${data.transcript}`.slice(0, 48));
        }
      };
      wishRecorderRef.current = rec;
      rec.start();
      setWishRecording(true);
    } catch {
      showToast('请允许麦克风权限以语音题写莲灯');
    }
  };

  // Submit Pond Lantern Wish
  const handleReleaseLantern = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = wishInput.trim();
    if (!text) return;

    const newLantern: FloatingLantern = {
      id: `l-${Date.now()}`,
      text,
      author: dharmaName,
      xRatio: 0.64 + Math.random() * 0.24,
      yRatio: 0.72 + Math.random() * 0.16,
      phase: Math.random() * Math.PI * 2,
      createdAt: Date.now(),
    };
    setLanterns((prev) => [newLantern, ...prev]);
    setWishInput('');
    setActiveModal('none');
    zenAudio.playWaterDrop();
    showToast(`莲灯「${text}」已放入放生荷塘`);

    if (authUser) {
      try {
        const token = await authUser.getIdToken();
        await Promise.all([
          fetch('/api/sanctuary/lantern', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              dharmaName,
              wishText: text,
              season,
              posX: 15,
              posZ: 14,
            }),
          }),
          saveFirestoreLantern({
            uid: authUser.uid,
            authorName: dharmaName,
            text,
            season,
          }),
        ]);
      } catch {
        // local lantern already visible in 3D pond
      }
    }
  };

  const seasonMeta = SEASON_META[season];
  const templeMeta = TEMPLES[templeId];
  const shichen = useMemo(() => getShichenLabel(solarHour), [solarHour]);
  const userDisplayName = useMemo(() => {
    if (authUser?.displayName?.trim()) return authUser.displayName.trim();
    if (authUser?.email) return authUser.email.split('@')[0];
    return '云游访客';
  }, [authUser]);

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#111513] text-[#EAE6DF]">
      {/* Full-bleed 3D Mountain Monastery World */}
      <div className="absolute inset-0 z-0">
        <ErrorBoundary
          fallback={
            <div className="w-full h-full bg-gradient-to-b from-[#17211D] via-[#121815] to-[#0D110F]" />
          }
        >
          <TempleWorld3D
            gameState={gameState}
            templeId={templeId}
            playerName={dharmaName}
            playerSubtitle={authUser ? userDisplayName : '山中行者'}
            npcs={npcs}
            season={season}
            solarHour={solarHour}
            weather={weather}
            cameraPreset={cameraPreset}
            courtyardMode={courtyardMode}
            lanterns={lanterns}
            woodfishTrigger={woodfishTrigger}
            bellTrigger={bellTrigger}
            bowlTrigger={bowlTrigger}
            incenseTrigger={incenseTrigger}
            bowTrigger={bowTrigger}
            locatePlayerTrigger={locatePlayerTrigger}
            onHotspotInteract={handleHotspotInteract}
            onNpcInteract={handleNpcInteract}
            onFootstep={() => zenAudio.playFootstep()}
            onWaterRipple={(intensity) => {
              void zenAudio.playWaterSurfaceRaindrop(intensity);
              setAudioActive(true);
            }}
            onRequestFollowCamera={handleLocatePlayer}
          />
        </ErrorBoundary>
      </div>

      {/* TITLE SCREEN OVERLAY */}
      {gameState === 'TITLE' && (
        <div className="absolute inset-0 z-20 flex items-center px-6 sm:px-14">
          {/* Default Macroscopic Chinese Mountain Monastery Environment Reference Backdrop */}
          {titleBackdropMode === 'artwork' && (
            <div className="absolute inset-0 z-0 pointer-events-none">
              <img
                src={zenTempleBackdrop}
                alt="深山古刹四季山水禅境参考图"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover object-center"
              />
            </div>
          )}

          {/* Soft Ink-Pine Scrim for Typography Legibility */}
          <div
            className={`absolute inset-0 z-10 pointer-events-none ${
              titleBackdropMode === 'artwork'
                ? 'bg-gradient-to-r from-[#0E1311]/95 via-[#0E1311]/72 to-[#0E1311]/15'
                : 'bg-gradient-to-r from-[#0E1311]/86 via-[#0E1311]/25 to-transparent'
            }`}
          />

          {/* Top-Right Backdrop Mode Toggle (Artwork vs Live 3D) */}
          <div className="absolute top-5 right-5 z-30 flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#121714]/92 p-1">
            <button
              type="button"
              onClick={() => setTitleBackdropMode('artwork')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                titleBackdropMode === 'artwork'
                  ? 'bg-[#5B8C7A] text-white'
                  : 'text-[#B8B2A6] hover:text-white'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>山水画境</span>
            </button>
            <button
              type="button"
              onClick={() => setTitleBackdropMode('live3d')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                titleBackdropMode === 'live3d'
                  ? 'bg-[#5B8C7A] text-white'
                  : 'text-[#B8B2A6] hover:text-white'
              }`}
            >
              <Compass className="w-3.5 h-3.5" />
              <span>实时3D实景</span>
            </button>
          </div>

          <div className="relative z-20 max-w-md space-y-6">
            {/* Bespoke Temple Seal SVG + Brand Lockup */}
            <div className="flex items-center gap-4">
              <svg
                width="52"
                height="52"
                viewBox="0 0 52 52"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
                className="shrink-0"
              >
                <rect
                  x="2"
                  y="2"
                  width="48"
                  height="48"
                  rx="10"
                  stroke="#D8B37C"
                  strokeOpacity="0.55"
                  strokeWidth="1.5"
                  fill="#171E1A"
                />
                <path
                  d="M12 24C17 18 22 14 26 11C30 14 35 18 40 24"
                  stroke="#D8B37C"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                />
                <path
                  d="M17 24V38M35 24V38M14 38H38"
                  stroke="#EAE6DF"
                  strokeWidth="1.6"
                  strokeLinecap="round"
                />
                <circle cx="26" cy="30" r="3.5" stroke="#5B8C7A" strokeWidth="1.6" />
              </svg>
              <div>
                <p className="text-xs tracking-[0.26em] text-[#D8B37C] uppercase">
                  {templeMeta.english}
                </p>
                <h1 className="font-display text-3xl sm:text-4xl text-[#F5F1E8] tracking-wide mt-0.5">
                  {templeMeta.name}
                </h1>
              </div>
            </div>

            <p className="text-sm text-[#CEC9BF] leading-relaxed">
              {templeMeta.description}
            </p>

            {/* Temple Sanctuary Selector on Title */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs text-[#9C988F]">
                <span>选择巡礼禅院（共四处山林道场）</span>
                <span className="text-[#8BB8A6]">当前访客：{userDisplayName}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {TEMPLE_LIST.map((t) => {
                  const selected = t.id === templeId;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => handleSelectTemple(t.id)}
                      className={`text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#D8B37C]/70 bg-[#1B2520] text-[#F5F1E8]'
                          : 'border-white/10 bg-[#141A17] text-[#B8B2A6] hover:border-white/25 hover:text-white'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-display text-sm">{t.name}</span>
                        <span className="text-[10px] text-[#D8B37C]">
                          {SEASON_META[t.defaultSeason].label}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#9C988F] mt-0.5 truncate">
                        {t.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Dharma Name Picker */}
            <div className="space-y-2">
              <label
                htmlFor="dharma-name-input"
                className="text-xs text-[#9C988F] block"
              >
                行者法号（将显示于头顶名牌、荷塘莲灯与云端禅录）
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="dharma-name-input"
                  type="text"
                  maxLength={20}
                  value={dharmaName}
                  onChange={(e) => setDharmaName(e.target.value)}
                  className="flex-1 rounded-lg border border-white/15 bg-[#161D1A] px-3.5 py-2.5 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#5B8C7A]"
                />
                <button
                  type="button"
                  onClick={() => setDharmaName(generateDharmaName())}
                  title="随机法号"
                  className="p-2.5 rounded-lg border border-white/15 bg-[#161D1A] text-[#D8B37C] hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Dices className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Enter CTA + Optional Google Sign-in */}
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={handleEnterTemple}
                className="px-7 py-3 rounded-lg bg-[#5B8C7A] hover:bg-[#4E7A6A] text-white text-sm font-medium tracking-wide transition-colors cursor-pointer"
              >
                踏入{templeMeta.name}
              </button>

              {!authUser && (
                <button
                  onClick={handleSignInGoogle}
                  disabled={authLoading}
                  className="px-4 py-3 rounded-lg border border-white/15 bg-[#161D1A] hover:bg-[#1E2723] text-xs text-[#EAE6DF] transition-colors cursor-pointer"
                >
                  {authLoading ? '连接中...' : 'Google 登录同步'}
                </button>
              )}
            </div>

            {/* Flat Shortcut Strip */}
            <p className="text-xs text-[#9C988F] pt-2 border-t border-white/10">
              WASD 漫步山门 · 拖拽旋转视角 · 点击行者对话 · 空格 敲木鱼 · H 隐藏界面
            </p>
          </div>
        </div>
      )}

      {/* PLAYING HUD & COLLAPSIBLE DOCK */}
      {gameState === 'PLAYING' && (
        <>
          {/* Top Perimeter Bar */}
          {!hudHidden && (
            <div className="pointer-events-none fixed top-0 inset-x-0 z-20 flex items-start justify-between gap-4 p-4">
              {/* Top-Left Sanctuary Status + User Identity + Temple Switcher */}
              <div className="pointer-events-auto relative flex flex-col gap-2">
                <div className="rounded-xl border border-white/10 bg-[#121714]/94 px-3.5 py-2.5 flex flex-wrap items-center gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <button
                        type="button"
                        onClick={() => setTempleMenuOpen((v) => !v)}
                        className="inline-flex items-center gap-1.5 rounded-md bg-white/5 hover:bg-white/10 px-2 py-0.5 text-sm font-display text-[#F4F1EA] transition-colors cursor-pointer"
                        title="切换禅院道场"
                      >
                        <MapPin className="w-3.5 h-3.5 text-[#D8B37C]" />
                        <span>{templeMeta.name}</span>
                        <ChevronDown className="w-3 h-3 text-[#9C988F]" />
                      </button>

                      <span className="text-xs text-[#D8B37C] font-medium">
                        {dharmaName}
                      </span>
                      <span className="text-[11px] rounded px-1.5 py-0.5 bg-[#5B8C7A]/20 text-[#9FD0BE] border border-[#5B8C7A]/30">
                        {userDisplayName}
                      </span>
                    </div>

                    <div className="text-[11px] text-[#A8A39A] mt-1 font-tabular flex items-center gap-2">
                      <span>
                        {seasonMeta.label} {seasonMeta.solarTerm} · {shichen}{' '}
                        {formatHourClock(solarHour)} · {WEATHER_META[weather].label}
                      </span>
                    </div>
                  </div>

                  <div className="h-7 w-px bg-white/10 hidden sm:block" />

                  <div className="flex items-center gap-3 text-xs">
                    <div>
                      <span className="text-[#9C988F] mr-1">道行</span>
                      <span className="font-tabular text-[#F0D3A0]">{daoXing}</span>
                      <span className="text-[10px] text-[#8BB8A6] ml-1 hidden md:inline">
                        · {daoXingRealm.realmTitle}
                      </span>
                    </div>
                    <div>
                      <span className="text-[#9C988F] mr-1">木鱼</span>
                      <span className="font-tabular text-[#D8B37C]">{woodfishCount}</span>
                    </div>
                    <div>
                      <span className="text-[#9C988F] mr-1">静坐</span>
                      <span className="font-tabular text-[#8BB8A6]">
                        {Math.floor(meditatedSeconds / 60)}m
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleRerollNpcs}
                      title="重新随机院内游方行者"
                      className="inline-flex items-center gap-1 rounded-md border border-white/10 bg-white/5 hover:bg-white/10 px-2 py-1 text-[11px] text-[#CFCBC2] hover:text-white transition-colors cursor-pointer"
                    >
                      <Users className="w-3 h-3 text-[#D8B37C]" />
                      <span>{npcs.length}位行者</span>
                      <Shuffle className="w-3 h-3 text-[#8BB8A6]" />
                    </button>
                  </div>
                </div>

                {/* Expandable Multi-Temple Switcher Panel */}
                {templeMenuOpen && (
                  <div className="w-80 sm:w-96 rounded-xl border border-white/15 bg-[#121714]/96 p-2.5 shadow-2xl space-y-1.5">
                    <div className="flex items-center justify-between px-1.5 pb-1 border-b border-white/10">
                      <span className="text-xs text-[#D8B37C]">巡礼诸山禅院</span>
                      <button
                        type="button"
                        onClick={() => setTempleMenuOpen(false)}
                        className="text-[#9C988F] hover:text-white cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {TEMPLE_LIST.map((t) => {
                      const active = t.id === templeId;
                      return (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleSelectTemple(t.id)}
                          className={`w-full text-left rounded-lg border px-3 py-2 transition-colors cursor-pointer ${
                            active
                              ? 'border-[#D8B37C]/60 bg-[#1B2420]'
                              : 'border-transparent hover:border-white/10 hover:bg-white/5'
                          }`}
                        >
                          <div className="flex items-center justify-between">
                            <span className="font-display text-sm text-[#F4F1EA]">
                              {t.name}
                            </span>
                            <span className="text-[11px] text-[#8BB8A6]">
                              {t.subtitle}
                            </span>
                          </div>
                          <p className="text-[11px] text-[#9C988F] mt-0.5 line-clamp-1">
                            {t.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Top-Right Compact Tools */}
              <div className="pointer-events-auto flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setActiveModal('fortune')}
                  className="relative inline-flex items-center gap-1.5 rounded-lg border border-[#D8B37C]/40 bg-[#1B1914]/94 hover:bg-[#272219] px-3 py-2 text-xs text-[#F3D8A6] transition-colors cursor-pointer"
                  title="求取今日禅宗开示签并记录于云端档案"
                >
                  <Sparkles className="w-3.5 h-3.5 text-[#D8B37C]" />
                  <span>每日一签</span>
                  {(!dailyFortune || dailyFortune.dateKey !== getLocalDateKey()) && (
                    <span className="w-2 h-2 rounded-full bg-[#D8B37C]" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setMorningPanelOpen((v) => !v)}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs transition-colors cursor-pointer ${
                    morningPanelOpen
                      ? 'border-[#D8B37C]/65 bg-[#262218] text-[#F0D3A0]'
                      : morningEval.claimableCount > 0
                        ? 'border-[#D8B37C]/55 bg-[#1B1D16] text-[#F0D3A0]'
                        : 'border-white/10 bg-[#121714]/92 hover:bg-[#1B221E] text-[#EAE6DF]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5 text-[#D8B37C]" />
                  <span>晨课</span>
                  <span className="font-tabular text-[10px] rounded px-1.5 py-0.5 bg-white/10 text-[#D8B37C]">
                    {morningEval.completedCount}/3
                  </span>
                  {morningEval.claimableCount > 0 && (
                    <span className="w-2 h-2 rounded-full bg-[#D8B37C]" />
                  )}
                </button>

                <button
                  onClick={handleToggleAudio}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs transition-colors cursor-pointer ${
                    audioActive
                      ? 'border-[#5B8C7A]/50 bg-[#18241F]/95 text-[#A4D4C2]'
                      : 'border-white/10 bg-[#121714]/92 text-[#B8B2A6] hover:text-white'
                  }`}
                >
                  {audioActive ? (
                    <Volume2 className="w-3.5 h-3.5" />
                  ) : (
                    <VolumeX className="w-3.5 h-3.5" />
                  )}
                  <span className="hidden sm:inline">{audioActive ? '禅音中' : '开启禅音'}</span>
                </button>

                <button
                  onClick={() => {
                    setDrawerTab('chat');
                    setDrawerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121714]/92 hover:bg-[#1B221E] px-3 py-2 text-xs text-[#EAE6DF] transition-colors cursor-pointer"
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#D8B37C]" />
                  <span>禅师茶谈</span>
                </button>

                <button
                  onClick={() => {
                    setDrawerTab('live');
                    setDrawerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121714]/92 hover:bg-[#1B221E] px-3 py-2 text-xs text-[#EAE6DF] transition-colors cursor-pointer"
                >
                  <PhoneCall className="w-3.5 h-3.5 text-[#8BB8A6]" />
                  <span className="hidden sm:inline">语音茶谈</span>
                </button>

                <button
                  onClick={() => {
                    setDrawerTab('archive');
                    setDrawerOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#121714]/92 hover:bg-[#1B221E] px-3 py-2 text-xs text-[#EAE6DF] transition-colors cursor-pointer"
                >
                  <UserIcon className="w-3.5 h-3.5 text-[#CFCBC2]" />
                  <span className="hidden md:inline">
                    {authUser ? '云档已联' : '云端档案'}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 bg-[#D8B37C]/15 text-[#D8B37C] text-[10px] font-tabular">
                    <Award className="w-2.5 h-2.5" />
                    {achievementEval.unlockedCount}/{achievementEval.totalCount}
                  </span>
                </button>

                <button
                  onClick={() => setHudHidden(true)}
                  title="隐藏界面 (快捷键 H)"
                  className="p-2 rounded-lg border border-white/10 bg-[#121714]/92 hover:bg-[#1B221E] text-[#A8A39A] hover:text-white transition-colors cursor-pointer"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}

          {/* Morning Practice Daily Quests Popover Panel */}
          {!hudHidden && (
            <MorningPracticePanel
              open={morningPanelOpen}
              onClose={() => setMorningPanelOpen(false)}
              daoXing={daoXing}
              dailyProgress={dailyPractice}
              onClaimQuest={handleClaimMorningQuest}
              onClaimDailyBonus={handleClaimDailyBonus}
              onQuickAction={handleMorningQuickAction}
            />
          )}

          {/* Restore HUD Pill when hidden */}
          {hudHidden && (
            <button
              onClick={() => setHudHidden(false)}
              className="fixed top-4 right-4 z-20 inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#121714]/90 px-3 py-1.5 text-xs text-[#CFCBC2] hover:text-white cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>显示界面 (H)</span>
            </button>
          )}

          {/* Transient Sanctuary Toast */}
          {toastText && (
            <div className="pointer-events-none fixed top-20 left-1/2 -translate-x-1/2 z-30 rounded-lg border border-[#D8B37C]/35 bg-[#121714]/95 px-4 py-2 text-xs text-[#F0ECE4] shadow-lg whitespace-nowrap">
              {toastText}
            </div>
          )}

          {/* NPC Dialogue Card with Gemini Contextual 请教 Guidance */}
          {activeNpcDialogue && !hudHidden && (
            <div className="fixed bottom-20 left-4 z-20 w-[calc(100vw-2rem)] max-w-md rounded-xl border border-[#D8B37C]/40 bg-[#121714]/96 p-4 shadow-2xl space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-display text-sm text-[#F4F1EA]">
                    {activeNpcDialogue.npc.name}
                  </span>
                  <span className="text-[11px] rounded px-1.5 py-0.5 bg-[#D8B37C]/15 text-[#D8B37C] border border-[#D8B37C]/30">
                    {activeNpcDialogue.npc.title}
                  </span>
                  <span className="text-[10px] text-[#8BB8A6]">
                    {templeMeta.name} · {seasonMeta.label} · {shichen}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveNpcDialogue(null)}
                  className="p-1 rounded text-[#9C988F] hover:text-white cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              {activeNpcDialogue.loading ? (
                <div className="space-y-2 py-1">
                  <div className="flex items-center gap-2 text-xs text-[#D8B37C]">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>{activeNpcDialogue.npc.name}正观山色时辰，拟定应景禅语...</span>
                  </div>
                  <p className="text-xs text-[#9C988F] leading-relaxed">
                    「{activeNpcDialogue.quote}」
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <p className="text-xs sm:text-[13px] text-[#F0ECE4] leading-relaxed">
                    「{activeNpcDialogue.maxim || activeNpcDialogue.quote}」
                  </p>

                  {activeNpcDialogue.guidance && (
                    <div className="rounded-lg border border-[#5B8C7A]/35 bg-[#17221D] px-3 py-2 text-[11px] text-[#B7DDD0] leading-relaxed">
                      <span className="text-[#D8B37C] font-medium mr-1">山门指引：</span>
                      {activeNpcDialogue.guidance}
                    </div>
                  )}

                  {activeNpcDialogue.error && (
                    <p className="text-[11px] text-[#D89B8C]">
                      {activeNpcDialogue.error}
                    </p>
                  )}
                </div>
              )}

              {/* Quick 请教 Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const q = npcQuestionInput.trim();
                  if (!q || activeNpcDialogue.loading) return;
                  setNpcQuestionInput('');
                  void consultNpcWithGemini(
                    activeNpcDialogue.npc,
                    activeNpcDialogue.quote,
                    q
                  );
                }}
                className="flex items-center gap-1.5 pt-1"
              >
                <input
                  type="text"
                  maxLength={60}
                  value={npcQuestionInput}
                  onChange={(e) => setNpcQuestionInput(e.target.value)}
                  placeholder={`向${activeNpcDialogue.npc.name}请教景致或心境...`}
                  className="flex-1 rounded-md border border-white/10 bg-[#181F1B] px-2.5 py-1.5 text-xs text-[#EAE6DF] placeholder:text-[#7E7B73] focus:outline-none focus:border-[#5B8C7A]"
                />
                <button
                  type="submit"
                  disabled={activeNpcDialogue.loading || !npcQuestionInput.trim()}
                  className="px-2.5 py-1.5 rounded-md bg-[#2A3731] hover:bg-[#35463E] disabled:opacity-40 text-[11px] text-[#E8C892] border border-[#D8B37C]/30 cursor-pointer shrink-0"
                >
                  请教
                </button>
              </form>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeNpcDialogue.loading}
                    onClick={() =>
                      consultNpcWithGemini(
                        activeNpcDialogue.npc,
                        activeNpcDialogue.quote
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white/5 hover:bg-white/10 disabled:opacity-40 text-[11px] text-[#CFCBC2] cursor-pointer"
                  >
                    <Sparkles className="w-3 h-3 text-[#D8B37C]" />
                    <span>再请教一偈</span>
                  </button>

                  {activeNpcDialogue.suggestedAction && !activeNpcDialogue.loading && (
                    <button
                      type="button"
                      onClick={() => {
                        const act = activeNpcDialogue.suggestedAction!;
                        if (act === 'woodfish') strikeWoodfish();
                        else if (act === 'bell') strikeBell();
                        else if (act === 'bowl') strikeBowl();
                        else if (act === 'garden') {
                          setCourtyardMode('garden');
                          setActiveModal('garden');
                        } else if (act === 'meditate') {
                          setCourtyardMode('meditate');
                          setActiveModal('meditate');
                        } else if (act === 'lantern') {
                          setActiveModal('lantern');
                        }
                        setActiveNpcDialogue(null);
                      }}
                      className="px-2.5 py-1 rounded-md bg-[#D8B37C]/15 hover:bg-[#D8B37C]/25 border border-[#D8B37C]/35 text-[11px] text-[#F0D3A0] cursor-pointer"
                    >
                      {activeNpcDialogue.suggestedAction === 'woodfish'
                        ? '前往敲木鱼'
                        : activeNpcDialogue.suggestedAction === 'bell'
                          ? '鸣响古铜钟'
                          : activeNpcDialogue.suggestedAction === 'bowl'
                            ? '叩响颂钵'
                            : activeNpcDialogue.suggestedAction === 'garden'
                              ? '步入枯山水'
                              : activeNpcDialogue.suggestedAction === 'lantern'
                                ? '荷塘放莲灯'
                                : '大殿蒲团静坐'}
                    </button>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    bowMonk();
                    setActiveNpcDialogue(null);
                  }}
                  className="px-2.5 py-1 rounded-md bg-[#5B8C7A] hover:bg-[#4E7A6A] text-[11px] text-white cursor-pointer"
                >
                  合十回礼
                </button>
              </div>
            </div>
          )}

          {/* Compact Collapsible Bottom Dock (<=14% height) */}
          {!hudHidden && (
            <div className="pointer-events-none fixed bottom-3 inset-x-0 z-20 flex justify-center px-3">
              <div className="pointer-events-auto max-w-5xl w-full rounded-xl border border-white/10 bg-[#121714]/93 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shadow-xl">
                {/* 4 Seasons */}
                <div className="flex items-center gap-1">
                  {SEASON_ORDER.map((s) => (
                    <button
                      key={s}
                      onClick={() => handleSelectSeason(s)}
                      className={`px-2.5 py-1.5 rounded-md text-xs transition-colors cursor-pointer ${
                        season === s
                          ? 'bg-[#5B8C7A] text-white font-medium'
                          : 'bg-white/5 text-[#B8B2A6] hover:text-white'
                      }`}
                    >
                      {SEASON_META[s].label}
                    </button>
                  ))}
                </div>

                {/* Continuous Solar Time + Weather + Camera */}
                <div className="flex items-center gap-2.5">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white/5">
                    <button
                      onClick={() => setAutoTimeFlow((v) => !v)}
                      title={autoTimeFlow ? '暂停时辰流转' : '开启时辰自然流转'}
                      className="text-[#D8B37C] hover:text-white transition-colors cursor-pointer"
                    >
                      {autoTimeFlow ? (
                        <Pause className="w-3 h-3" />
                      ) : (
                        <Play className="w-3 h-3" />
                      )}
                    </button>
                    <Sun className="w-3.5 h-3.5 text-[#D8B37C]" />
                    <input
                      type="range"
                      min={0}
                      max={23.95}
                      step={0.05}
                      value={solarHour}
                      onChange={(e) => setSolarHour(Number(e.target.value))}
                      aria-label="昼夜时辰滑块"
                      className="zen-slider w-20 sm:w-28 cursor-pointer"
                    />
                  </div>

                  <button
                    onClick={() => {
                      const next =
                        WEATHER_ORDER[
                          (WEATHER_ORDER.indexOf(weather) + 1) % WEATHER_ORDER.length
                        ];
                      setWeather(next);
                      if (next === 'rain') {
                        setSoundLayers((prev) => ({
                          ...prev,
                          rain: Math.max(prev.rain, 0.65),
                        }));
                      }
                      showToast(`天象转至：${WEATHER_META[next].label}`);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-xs text-[#EAE6DF] cursor-pointer"
                    title="切换天候"
                  >
                    {weather === 'rain' ? (
                      <CloudRain className="w-3.5 h-3.5 text-[#8BB8A6]" />
                    ) : weather === 'snow' ? (
                      <CloudSnow className="w-3.5 h-3.5 text-[#D9E6EC]" />
                    ) : weather === 'mist' ? (
                      <Wind className="w-3.5 h-3.5 text-[#B8C4BF]" />
                    ) : (
                      <Compass className="w-3.5 h-3.5 text-[#D8B37C]" />
                    )}
                    <span>{WEATHER_META[weather].label}</span>
                  </button>

                  <button
                    onClick={() => {
                      const next =
                        CAMERA_ORDER[
                          (CAMERA_ORDER.indexOf(cameraPreset) + 1) % CAMERA_ORDER.length
                        ];
                      setCameraPreset(next);
                    }}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-xs text-[#EAE6DF] cursor-pointer"
                    title="切换视角"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#D8B37C]" />
                    <span className="hidden sm:inline">{CAMERA_LABEL[cameraPreset]}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleLocatePlayer}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#D8B37C]/15 hover:bg-[#D8B37C]/25 border border-[#D8B37C]/35 text-xs text-[#F0D3A0] cursor-pointer"
                    title="镜头回到自己身旁 (快捷键 C)"
                  >
                    <LocateFixed className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">找回自己</span>
                  </button>
                </div>

                {/* Quick Instruments & Zen Sub-Spaces */}
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={strikeWoodfish}
                    className="px-2.5 py-1.5 rounded-md bg-[#2A332E] hover:bg-[#36443D] text-xs text-[#F0ECE4] cursor-pointer"
                  >
                    木鱼
                  </button>
                  <button
                    onClick={strikeBowl}
                    className="px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-xs text-[#EAE6DF] cursor-pointer"
                  >
                    颂钵
                  </button>
                  <button
                    onClick={strikeBell}
                    className="px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-xs text-[#EAE6DF] cursor-pointer"
                  >
                    古钟
                  </button>
                  <button
                    onClick={() => {
                      setCourtyardMode('garden');
                      setActiveModal('garden');
                    }}
                    className="px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-xs text-[#EAE6DF] cursor-pointer"
                  >
                    枯山水
                  </button>
                  <button
                    onClick={() => {
                      setCourtyardMode('meditate');
                      setActiveModal('meditate');
                    }}
                    className="px-2.5 py-1.5 rounded-md bg-[#5B8C7A]/25 hover:bg-[#5B8C7A]/40 border border-[#5B8C7A]/40 text-xs text-[#B6DEC9] cursor-pointer"
                  >
                    正念息观
                  </button>
                  <button
                    onClick={() => setActiveModal('lantern')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/5 hover:bg-white/10 text-xs text-[#D8B37C] cursor-pointer"
                  >
                    <Flame className="w-3.5 h-3.5" />
                    <span>莲灯</span>
                  </button>
                  <button
                    onClick={() => setActiveModal('sound')}
                    title="声景混音"
                    className="p-1.5 rounded-md bg-white/5 hover:bg-white/10 text-[#CFCBC2] cursor-pointer"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* FOCUSED ON-DEMAND MODALS (Zero backdrop-filter over WebGL) */}
      {activeModal !== 'none' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4 sm:p-6">
          <div className="relative w-full max-w-4xl max-h-[88vh] rounded-2xl border border-white/12 bg-[#131815] p-5 shadow-2xl flex flex-col overflow-hidden">
            <div className="flex items-center justify-between pb-3 mb-3 border-b border-white/10">
              <h2 className="font-display text-lg text-[#F4F1EA]">
                {activeModal === 'garden'
                  ? '枯山水沙庭 · 理沙扫尘'
                  : activeModal === 'meditate'
                    ? '大殿蒲团 · 正念息观'
                    : activeModal === 'sound'
                      ? '四季自然声景调音台'
                      : activeModal === 'fortune'
                        ? '山门禅签 · 每日开示录'
                        : '放生荷塘 · 燃放一盏心愿莲灯'}
              </h2>
              <button
                onClick={() => {
                  setActiveModal('none');
                  setCourtyardMode('stroll');
                }}
                className="p-2 rounded-lg text-[#A8A39A] hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto">
              {activeModal === 'garden' && (
                <ZenGardenCanvas
                  season={season}
                  onRakeStroke={(spd) => {
                    zenAudio.playSandRake(spd);
                    setAudioActive(true);
                  }}
                  onSweepLeaf={() => zenAudio.playSandRake(14)}
                  onPlaceElement={() => zenAudio.playWaterDrop()}
                />
              )}

              {activeModal === 'meditate' && (
                <BreathGuideOverlay
                  onPhaseChime={(pitch) => zenAudio.playSingingBowl(pitch)}
                  onAddMeditatedSeconds={(sec) => {
                    setMeditatedSeconds((s) => s + sec);
                    const todayKey = toLocalDateKey(new Date());
                    setDailySecondsMap((prev) => ({
                      ...prev,
                      [todayKey]: (prev[todayKey] || 0) + sec,
                    }));
                    setDailyPractice((prev) => {
                      const cur = ensureTodayProgress(prev);
                      const prevBucket = Math.floor(cur.meditatedSecondsToday / 15);
                      const nextSec = cur.meditatedSecondsToday + sec;
                      const nextBucket = Math.floor(nextSec / 15);
                      if (nextBucket > prevBucket) {
                        setDaoXing((xp) => xp + (nextBucket - prevBucket) * 3);
                      }
                      return {
                        ...cur,
                        meditatedSecondsToday: nextSec,
                      };
                    });
                  }}
                  onSessionComplete={(mins) => {
                    setDaoXing((xp) => xp + mins * 8);
                    showToast(`圆满静坐 ${mins} 分钟，道行精进 +${mins * 8}`);
                    syncProgressToCloud({
                      meditatedSec: meditatedSeconds,
                      logEntry: {
                        activityType: 'meditation',
                        durationSeconds: mins * 60,
                        season,
                        reflection: `完成 ${mins} 分钟正念呼吸静坐`,
                      },
                    });
                  }}
                />
              )}

              {activeModal === 'sound' && (
                <SoundscapePanel
                  audioActive={audioActive}
                  season={season}
                  layers={soundLayers}
                  windLevel={soundLayers.wind}
                  onToggleAudio={handleToggleAudio}
                  onChangeLayer={(k, v) =>
                    setSoundLayers((prev) => ({ ...prev, [k]: v }))
                  }
                  onChangeWind={(v) =>
                    setSoundLayers((prev) => ({ ...prev, wind: v }))
                  }
                  onApplySeasonPreset={() =>
                    setSoundLayers(SEASON_META[season].defaultSound)
                  }
                />
              )}

              {activeModal === 'fortune' && (
                <DailyFortuneModal
                  todayLot={activeFortuneLot}
                  drawing={fortuneDrawing}
                  onDrawLot={() => {
                    void handleDrawDailyFortune(false);
                  }}
                  onRedrawExtraLot={() => {
                    void handleDrawDailyFortune(true);
                  }}
                  onOpenArchive={() => {
                    setActiveModal('none');
                    setDrawerTab('archive');
                    setDrawerOpen(true);
                  }}
                />
              )}

              {activeModal === 'lantern' && (
                <form onSubmit={handleReleaseLantern} className="max-w-lg mx-auto py-4 space-y-4">
                  <p className="text-xs text-[#B8B2A6] leading-relaxed">
                    写下此刻心中一念祈愿或放下的一桩尘事，莲灯将随波漂浮于 3D 放生荷塘水面。
                  </p>
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      maxLength={48}
                      value={wishInput}
                      onChange={(e) => setWishInput(e.target.value)}
                      placeholder="例如：愿今夜好眠，心如止水"
                      className="flex-1 rounded-lg border border-white/15 bg-[#1B221E] px-3.5 py-2.5 text-sm text-[#F4F1EA] focus:outline-none focus:border-[#D8B37C]"
                    />
                    <button
                      type="button"
                      onClick={toggleWishDictation}
                      title="语音口述莲灯寄语"
                      className={`p-2.5 rounded-lg border transition-colors cursor-pointer ${
                        wishRecording
                          ? 'border-[#C45D47] bg-[#C45D47] text-white'
                          : 'border-white/15 bg-[#1B221E] text-[#CFCBC2] hover:text-white'
                      }`}
                    >
                      {wishRecording ? (
                        <MicOff className="w-4 h-4" />
                      ) : (
                        <Mic className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-xs text-[#9C988F]">
                      署名：{dharmaName} · {authUser ? '同步云端长存' : '放入当前荷塘'}
                    </span>
                    <button
                      type="submit"
                      disabled={!wishInput.trim()}
                      className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#D8B37C] hover:bg-[#C7A168] disabled:opacity-40 text-[#151816] text-xs font-semibold cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>燃放莲灯</span>
                    </button>
                  </div>
                </form>
              )}
            </div>
          </div>
        </div>
      )}

      {/* AI ZEN MASTER + REAL-TIME LIVE VOICE + CLOUD ARCHIVE DRAWER */}
      <ZenMasterDrawer
        open={drawerOpen}
        initialTab={drawerTab}
        onClose={() => setDrawerOpen(false)}
        dharmaName={dharmaName}
        onChangeDharmaName={(next) => {
          setDharmaName(next);
          syncProgressToCloud({ nextName: next });
          showToast(`法号已更正为：${next}`);
        }}
        season={season}
        solarHour={solarHour}
        weather={weather}
        woodfishCount={woodfishCount}
        meditatedSeconds={meditatedSeconds}
        daoXing={daoXing}
        dailySecondsMap={dailySecondsMap}
        firestoreSessions={firestoreSessions}
        authUser={authUser}
        authLoading={authLoading}
        syncingCloud={syncingCloud}
        practiceLogs={practiceLogs}
        onSignInGoogle={handleSignInGoogle}
        onSignOut={handleSignOut}
        onSaveJournalEntry={async (reflection) => {
          if (authUser) {
            await syncProgressToCloud({
              logEntry: {
                activityType: 'journal',
                durationSeconds: 0,
                season,
                reflection,
              },
            });
          } else {
            setPracticeLogs((prev) => [
              {
                id: `local-${Date.now()}`,
                activityType: 'journal',
                durationSeconds: 0,
                season,
                reflection,
              },
              ...prev,
            ]);
          }
          showToast('禅记已落笔留存');
        }}
      />
    </div>
  );
}
