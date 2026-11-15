import {
  DailyPracticeProgress,
  EvaluatedMorningQuest,
  MorningQuestId,
  TempleId,
} from '../types/zen';

export const DAILY_BONUS_XP = 50;

export const DAOXING_REALMS: {
  minXp: number;
  title: string;
  desc: string;
}[] = [
  { minXp: 0, title: '初入山门', desc: '初听松风，洗尘入林' },
  { minXp: 60, title: '闻钟生慧', desc: '晨钟暮鼓，心念渐明' },
  { minXp: 180, title: '止水微澜', desc: '静坐观息，波澜不惊' },
  { minXp: 360, title: '松风澄心', desc: '云深竹影，照见本心' },
  { minXp: 650, title: '栖云自在', desc: '四季流转，自在随缘' },
  { minXp: 1000, title: '禅林宗师', desc: '道心圆满，万境咸宁' },
];

export function getLocalDateKey(d = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function createFreshDailyProgress(
  initialTemple: TempleId = 'pinewind',
  dateKey = getLocalDateKey()
): DailyPracticeProgress {
  return {
    dateKey,
    woodfishToday: 0,
    meditatedSecondsToday: 0,
    templesVisitedToday: [initialTemple],
    npcConsultsToday: 0,
    claimedQuestIds: [],
    dailyBonusClaimed: false,
  };
}

export function loadDailyPracticeProgress(
  initialTemple: TempleId = 'pinewind'
): DailyPracticeProgress {
  const todayKey = getLocalDateKey();
  try {
    const raw = localStorage.getItem('pinewind_morning_practice');
    if (!raw) return createFreshDailyProgress(initialTemple, todayKey);
    const parsed = JSON.parse(raw) as Partial<DailyPracticeProgress>;
    if (parsed.dateKey !== todayKey) {
      return createFreshDailyProgress(initialTemple, todayKey);
    }
    const visited = Array.isArray(parsed.templesVisitedToday)
      ? parsed.templesVisitedToday
      : [initialTemple];
    if (!visited.includes(initialTemple)) visited.push(initialTemple);
    return {
      dateKey: todayKey,
      woodfishToday: Math.max(0, Number(parsed.woodfishToday || 0)),
      meditatedSecondsToday: Math.max(0, Number(parsed.meditatedSecondsToday || 0)),
      templesVisitedToday: visited,
      npcConsultsToday: Math.max(0, Number(parsed.npcConsultsToday || 0)),
      claimedQuestIds: Array.isArray(parsed.claimedQuestIds)
        ? (parsed.claimedQuestIds as MorningQuestId[])
        : [],
      dailyBonusClaimed: Boolean(parsed.dailyBonusClaimed),
    };
  } catch {
    return createFreshDailyProgress(initialTemple, todayKey);
  }
}

export function evaluateMorningQuests(progress: DailyPracticeProgress): {
  quests: EvaluatedMorningQuest[];
  completedCount: number;
  claimableCount: number;
  allCompleted: boolean;
  allClaimed: boolean;
  canClaimDailyBonus: boolean;
} {
  const pilgrimageScore =
    progress.templesVisitedToday.length + Math.min(1, progress.npcConsultsToday);
  const claimedSet = new Set(progress.claimedQuestIds);

  const quests: EvaluatedMorningQuest[] = [
    {
      id: 'woodfish',
      title: '晨叩木鱼',
      subtitle: '今日轻叩木鱼 18 声，收摄散乱心念',
      rewardXp: 30,
      current: Math.min(18, progress.woodfishToday),
      target: 18,
      unitLabel: `${Math.min(18, progress.woodfishToday)} / 18 下`,
      completed: progress.woodfishToday >= 18,
      claimed: claimedSet.has('woodfish'),
      actionLabel: '叩响木鱼',
    },
    {
      id: 'meditate',
      title: '静坐观息',
      subtitle: '今日大殿静坐满 2 分钟，调匀呼吸',
      rewardXp: 50,
      current: Math.min(120, progress.meditatedSecondsToday),
      target: 120,
      unitLabel: `${Math.floor(Math.min(120, progress.meditatedSecondsToday) / 60)}m ${
        Math.min(120, progress.meditatedSecondsToday) % 60
      }s / 2m`,
      completed: progress.meditatedSecondsToday >= 120,
      claimed: claimedSet.has('meditate'),
      actionLabel: '大殿静坐',
    },
    {
      id: 'pilgrimage',
      title: '禅院巡礼',
      subtitle: '今日游历 2 处禅院，或向游方行者请教一偈',
      rewardXp: 40,
      current: Math.min(2, pilgrimageScore),
      target: 2,
      unitLabel: `${Math.min(2, pilgrimageScore)} / 2 处`,
      completed: pilgrimageScore >= 2,
      claimed: claimedSet.has('pilgrimage'),
      actionLabel: '巡礼山门',
    },
  ];

  const completedCount = quests.filter((q) => q.completed).length;
  const claimableCount = quests.filter((q) => q.completed && !q.claimed).length;
  const allCompleted = completedCount === quests.length;
  const allClaimed = quests.every((q) => q.claimed);
  const canClaimDailyBonus = allCompleted && allClaimed && !progress.dailyBonusClaimed;

  return {
    quests,
    completedCount,
    claimableCount: claimableCount + (canClaimDailyBonus ? 1 : 0),
    allCompleted,
    allClaimed,
    canClaimDailyBonus,
  };
}

export function evaluateDaoXingRealm(xp: number): {
  xp: number;
  realmTitle: string;
  realmDesc: string;
  nextRealmTitle: string | null;
  nextRealmXp: number | null;
  progress: number;
} {
  let currentIdx = 0;
  for (let i = 0; i < DAOXING_REALMS.length; i++) {
    if (xp >= DAOXING_REALMS[i].minXp) {
      currentIdx = i;
    }
  }
  const current = DAOXING_REALMS[currentIdx];
  const next = DAOXING_REALMS[currentIdx + 1] ?? null;

  if (!next) {
    return {
      xp,
      realmTitle: current.title,
      realmDesc: current.desc,
      nextRealmTitle: null,
      nextRealmXp: null,
      progress: 1,
    };
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const progress = Math.min(1, Math.max(0, (xp - current.minXp) / span));

  return {
    xp,
    realmTitle: current.title,
    realmDesc: current.desc,
    nextRealmTitle: next.title,
    nextRealmXp: next.minXp,
    progress,
  };
}
