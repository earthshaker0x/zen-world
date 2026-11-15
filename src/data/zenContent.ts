import {
  BreathPattern,
  CourtyardHotspot,
  Season,
  SoundLayers,
  TimeOfDay,
  Weather,
} from '../types/zen';

export const DHARMA_NAME_PREFIXES = [
  '栖云',
  '听雨',
  '松风',
  '半盏',
  '山月',
  '竹影',
  '渡尘',
  '清露',
  '知秋',
  '寒山',
  '微澜',
  '青苔',
];

export const DHARMA_NAME_SUFFIXES = [
  '居士',
  '行者',
  '沙弥',
  '客僧',
  '守林人',
];

export function generateDharmaName(): string {
  const prefix =
    DHARMA_NAME_PREFIXES[Math.floor(Math.random() * DHARMA_NAME_PREFIXES.length)];
  const suffix =
    DHARMA_NAME_SUFFIXES[Math.floor(Math.random() * DHARMA_NAME_SUFFIXES.length)];
  return `${prefix}${suffix}`;
}

export const SEASON_META: Record<
  Season,
  {
    label: string;
    solarTerm: string;
    verse: string;
    natureSoundLabel: string;
    defaultWeather: Weather;
    defaultSound: SoundLayers;
  }
> = {
  spring: {
    label: '春山',
    solarTerm: '谷雨',
    verse: '春山多胜事，赏玩夜忘归。竹露滴清响，落英拂禅衣。',
    natureSoundLabel: '春鸟啁啾',
    defaultWeather: 'mist',
    defaultSound: {
      rain: 0.15,
      wind: 0.35,
      stream: 0.55,
      nature: 0.55,
      drone: 0.3,
      instruments: 0.85,
    },
  },
  summer: {
    label: '夏荷',
    solarTerm: '小暑',
    verse: '风蒲猎猎小池塘，过雨荷花满院香。心静自然凉。',
    natureSoundLabel: '夏蝉鸣林',
    defaultWeather: 'rain',
    defaultSound: {
      rain: 0.52,
      wind: 0.25,
      stream: 0.45,
      nature: 0.42,
      drone: 0.28,
      instruments: 0.85,
    },
  },
  autumn: {
    label: '秋枫',
    solarTerm: '霜降',
    verse: '空山新雨后，天气晚来秋。扫叶焚香坐，孤云伴清幽。',
    natureSoundLabel: '秋虫唧唧',
    defaultWeather: 'clear',
    defaultSound: {
      rain: 0.08,
      wind: 0.48,
      stream: 0.38,
      nature: 0.46,
      drone: 0.35,
      instruments: 0.85,
    },
  },
  winter: {
    label: '冬雪',
    solarTerm: '大雪',
    verse: '千山鸟飞绝，万径人踪灭。炉火照禅心，听雪落空阶。',
    natureSoundLabel: '寒炉微火',
    defaultWeather: 'snow',
    defaultSound: {
      rain: 0.0,
      wind: 0.42,
      stream: 0.15,
      nature: 0.55,
      drone: 0.4,
      instruments: 0.85,
    },
  },
};

export const TIME_META: Record<
  TimeOfDay,
  { label: string; shichen: string; hint: string }
> = {
  dawn: { label: '晨曦', shichen: '卯时', hint: '晨钟初醒，薄雾未散' },
  day: { label: '正午', shichen: '午时', hint: '日影穿廊，松荫满阶' },
  dusk: { label: '暮色', shichen: '酉时', hint: '归鸦掠檐，灯火渐明' },
  night: { label: '月夜', shichen: '亥时', hint: '万籁俱寂，莲灯照水' },
};

export const WEATHER_META: Record<Weather, { label: string }> = {
  clear: { label: '晴朗' },
  mist: { label: '山岚' },
  rain: { label: '微雨' },
  snow: { label: '落雪' },
};

export const BREATH_PATTERNS: BreathPattern[] = [
  {
    id: 'box',
    name: '安般方息',
    subtitle: '4 · 4 · 4 · 4 平衡心绪',
    inhale: 4,
    holdIn: 4,
    exhale: 4,
    holdOut: 4,
  },
  {
    id: 'calm',
    name: '松风长息',
    subtitle: '4 · 7 · 8 深度卸压',
    inhale: 4,
    holdIn: 7,
    exhale: 8,
    holdOut: 0,
  },
  {
    id: 'even',
    name: '行住匀息',
    subtitle: '5 · 5 自然吐纳',
    inhale: 5,
    holdIn: 0,
    exhale: 5,
    holdOut: 0,
  },
];

export const COURTYARD_HOTSPOTS: CourtyardHotspot[] = [
  {
    id: 'woodfish',
    label: '木鱼',
    hint: '轻击木鱼（空格键），定心止念',
    xRatio: 0.36,
    yRatio: 0.54,
  },
  {
    id: 'bowl',
    label: '青铜颂钵',
    hint: '叩响颂钵，聆听泛音余韵',
    xRatio: 0.62,
    yRatio: 0.53,
  },
  {
    id: 'incense',
    label: '檀香炉',
    hint: '燃一炷清香，观烟随风散',
    xRatio: 0.5,
    yRatio: 0.48,
  },
  {
    id: 'bell',
    label: '古刹铜钟',
    hint: '鸣钟一声，悠远回荡山谷',
    xRatio: 0.19,
    yRatio: 0.42,
  },
  {
    id: 'chime',
    label: '檐下风铃',
    hint: '轻触竹铜风铃，应风而鸣',
    xRatio: 0.81,
    yRatio: 0.36,
  },
  {
    id: 'cushion',
    label: '蒲团静坐',
    hint: '坐于蒲团，随息观心',
    xRatio: 0.44,
    yRatio: 0.62,
  },
  {
    id: 'pond',
    label: '放生荷塘',
    hint: '轻点水面激起涟漪，或放一盏莲灯',
    xRatio: 0.74,
    yRatio: 0.78,
  },
];

export const INITIAL_LANTERNS = [
  {
    id: 'init-1',
    text: '愿今夜好眠，心无挂碍',
    author: '听雨行者',
    xRatio: 0.68,
    yRatio: 0.77,
    phase: 0.4,
    createdAt: 1,
  },
  {
    id: 'init-2',
    text: '山中无甲子，且饮一盏茶',
    author: '半盏居士',
    xRatio: 0.82,
    yRatio: 0.82,
    phase: 2.1,
    createdAt: 2,
  },
];
