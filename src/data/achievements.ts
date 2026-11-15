import { EvaluatedAchievement, ZenAchievement } from '../types/zen';

export const ZEN_ACHIEVEMENTS: ZenAchievement[] = [
  {
    id: 'first-woodfish',
    title: '初叩木鱼',
    rankTitle: '沙弥初悟',
    tier: '初阶',
    category: 'woodfish',
    requirementText: '累计敲击木鱼 1 次',
    poem: '一声木鱼落，万念暂栖息。',
    woodfishTarget: 1,
  },
  {
    id: 'first-incense',
    title: '一炷清香',
    rankTitle: '调息行者',
    tier: '初阶',
    category: 'meditation',
    requirementText: '累计静坐满 1 分钟',
    poem: '才坐蒲团上，山风已入怀。',
    meditationSecondsTarget: 60,
  },
  {
    id: 'morning-bell-evening-drum',
    title: '晨钟暮鼓',
    rankTitle: '晨暮行者',
    tier: '清修',
    category: 'woodfish',
    requirementText: '累计敲击木鱼 28 次',
    poem: '晨叩惊山晓，暮击送归鸦。',
    woodfishTarget: 28,
  },
  {
    id: 'pine-wind-stillness',
    title: '静听松风',
    rankTitle: '听风居士',
    tier: '清修',
    category: 'meditation',
    requirementText: '累计静坐满 5 分钟',
    poem: '松涛千壑起，独坐听微澜。',
    meditationSecondsTarget: 300,
  },
  {
    id: 'hundred-eight-chants',
    title: '百八清音',
    rankTitle: '精进禅客',
    tier: '精进',
    category: 'woodfish',
    requirementText: '累计敲击木鱼 108 次',
    poem: '百八木鱼声，一念断百结。',
    woodfishTarget: 108,
  },
  {
    id: 'mind-like-still-water',
    title: '心如止水',
    rankTitle: '止水高士',
    tier: '精进',
    category: 'meditation',
    requirementText: '累计静坐满 15 分钟',
    poem: '风过荷塘静，明月印止水。',
    meditationSecondsTarget: 900,
  },
  {
    id: 'dual-cultivation',
    title: '禅音双修',
    rankTitle: '栖云禅师',
    tier: '禅境',
    category: 'harmony',
    requirementText: '木鱼 108 次且静坐 10 分钟',
    poem: '动时声如磬，静时心似云。',
    woodfishTarget: 108,
    meditationSecondsTarget: 600,
  },
  {
    id: 'all-sounds-silent',
    title: '万籁俱寂',
    rankTitle: '自在山人',
    tier: '禅境',
    category: 'harmony',
    requirementText: '木鱼 365 次且静坐 30 分钟',
    poem: '岁月无甲子，山中即涅槃。',
    woodfishTarget: 365,
    meditationSecondsTarget: 1800,
  },
];

export function evaluateZenAchievements(
  woodfishCount: number,
  meditatedSeconds: number
): {
  items: EvaluatedAchievement[];
  unlockedCount: number;
  totalCount: number;
  currentRank: string;
  nextAchievement: EvaluatedAchievement | null;
} {
  const wf = Math.max(0, Math.floor(woodfishCount));
  const med = Math.max(0, Math.floor(meditatedSeconds));

  const items: EvaluatedAchievement[] = ZEN_ACHIEVEMENTS.map((ach) => {
    const wfRatio = ach.woodfishTarget
      ? Math.min(1, wf / ach.woodfishTarget)
      : 1;
    const medRatio = ach.meditationSecondsTarget
      ? Math.min(1, med / ach.meditationSecondsTarget)
      : 1;

    const unlocked =
      (!ach.woodfishTarget || wf >= ach.woodfishTarget) &&
      (!ach.meditationSecondsTarget || med >= ach.meditationSecondsTarget);

    let progress = 1;
    let progressLabel = '已证得';

    if (ach.woodfishTarget && ach.meditationSecondsTarget) {
      progress = (wfRatio + medRatio) / 2;
      const medMin = Math.floor(med / 60);
      const targetMin = Math.round(ach.meditationSecondsTarget / 60);
      progressLabel = unlocked
        ? '圆满证得'
        : `${Math.min(wf, ach.woodfishTarget)}/${ach.woodfishTarget} 敲 · ${Math.min(medMin, targetMin)}/${targetMin}m`;
    } else if (ach.woodfishTarget) {
      progress = wfRatio;
      progressLabel = unlocked
        ? `${wf} 次`
        : `${Math.min(wf, ach.woodfishTarget)} / ${ach.woodfishTarget} 次`;
    } else if (ach.meditationSecondsTarget) {
      progress = medRatio;
      const medMin = Math.floor(med / 60);
      const targetMin = Math.round(ach.meditationSecondsTarget / 60);
      progressLabel = unlocked
        ? `${medMin} 分钟`
        : `${Math.min(medMin, targetMin)} / ${targetMin} 分钟`;
    }

    return {
      ...ach,
      unlocked,
      progress,
      progressLabel,
    };
  });

  const unlockedItems = items.filter((item) => item.unlocked);
  const currentRank =
    unlockedItems.length > 0
      ? unlockedItems[unlockedItems.length - 1].rankTitle
      : '山门初客';

  const nextAchievement = items.find((item) => !item.unlocked) || null;

  return {
    items,
    unlockedCount: unlockedItems.length,
    totalCount: items.length,
    currentRank,
    nextAchievement,
  };
}
