export type GameState = 'TITLE' | 'PLAYING';

export type TempleId = 'pinewind' | 'bamboo' | 'maple' | 'snow';

export type CourtyardMode = 'stroll' | 'garden' | 'meditate';

export type Season = 'spring' | 'summer' | 'autumn' | 'winter';

export type TimeOfDay = 'dawn' | 'day' | 'dusk' | 'night';

export type Weather = 'clear' | 'rain' | 'mist' | 'snow';

export type CameraPreset = 'follow' | 'overview' | 'contemplate';

export type GardenTool = 'rake' | 'sweep' | 'stone' | 'moss';

export type MonkAction = 'idle' | 'walk' | 'bow' | 'woodfish' | 'sit';

export type WorldHotspotId =
  | 'woodfish'
  | 'bowl'
  | 'incense'
  | 'pond'
  | 'bell'
  | 'garden'
  | 'cushion';

export type NpcBehavior = 'stroll' | 'meditate' | 'contemplate';

export interface NpcProfile {
  id: string;
  name: string;
  title: string;
  behavior: NpcBehavior;
  robeColor: number;
  kasayaColor: number;
  hasBambooHat: boolean;
  hasStaff: boolean;
  spawnX: number;
  spawnZ: number;
  waypoints: [number, number][];
  quotes: string[];
}

export interface TempleConfig {
  id: TempleId;
  name: string;
  english: string;
  subtitle: string;
  description: string;
  defaultSeason: Season;
  defaultWeather: Weather;
  defaultHour: number;
  spawnPos: [number, number];
}

export interface SoundLayers {
  rain: number; // 0..1
  wind: number; // 0..1
  stream: number; // 0..1
  nature: number; // 0..1 (birdsong/cicadas/crickets/hearth)
  drone: number; // 0..1 (harmonic meditation pad)
  instruments: number; // 0..1 (moktak, singing bowl, bell, chimes, footsteps)
}

export interface BreathPattern {
  id: string;
  name: string;
  subtitle: string;
  inhale: number; // seconds
  holdIn: number;
  exhale: number;
  holdOut: number;
}

export interface FloatingLantern {
  id: string;
  text: string;
  author: string;
  xRatio: number; // 0..1 across pond
  yRatio: number; // 0..1 inside pond
  phase: number;
  createdAt: number;
}

export interface CourtyardHotspot {
  id: 'woodfish' | 'bowl' | 'incense' | 'pond' | 'chime' | 'cushion' | 'bell';
  label: string;
  hint: string;
  xRatio: number;
  yRatio: number;
}

export interface StonePlacement {
  id: string;
  xRatio: number;
  yRatio: number;
  radius: number;
  variant: number;
  kind: 'stone' | 'moss';
}

export interface GroundSource {
  title: string;
  uri: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  sources?: GroundSource[];
  modelUsed?: string;
}

export interface PracticeLogEntry {
  id: string | number;
  activityType: string;
  durationSeconds: number;
  season: string;
  reflection?: string | null;
  createdAt?: string | Date;
}

export type AchievementCategory = 'woodfish' | 'meditation' | 'harmony';
export type AchievementTier = '初阶' | '清修' | '精进' | '禅境';

export interface ZenAchievement {
  id: string;
  title: string;
  rankTitle: string;
  tier: AchievementTier;
  category: AchievementCategory;
  requirementText: string;
  poem: string;
  woodfishTarget?: number;
  meditationSecondsTarget?: number;
}

export interface EvaluatedAchievement extends ZenAchievement {
  unlocked: boolean;
  progress: number; // 0..1
  progressLabel: string;
}

export type MorningQuestId = 'woodfish' | 'meditate' | 'pilgrimage';

export interface DailyPracticeProgress {
  dateKey: string;
  woodfishToday: number;
  meditatedSecondsToday: number;
  templesVisitedToday: TempleId[];
  npcConsultsToday: number;
  claimedQuestIds: MorningQuestId[];
  dailyBonusClaimed: boolean;
}

export interface EvaluatedMorningQuest {
  id: MorningQuestId;
  title: string;
  subtitle: string;
  rewardXp: number;
  current: number;
  target: number;
  unitLabel: string;
  completed: boolean;
  claimed: boolean;
  actionLabel: string;
}

export type FortuneTier = '上上签' | '上吉签' | '中吉签' | '澄心签';

export interface ZenFortuneLot {
  id: string;
  lotNumber: string;
  tier: FortuneTier;
  title: string;
  verse: string;
  teaching: string;
  practiceAdvice: string;
}

export interface DailyFortuneRecord {
  dateKey: string;
  lotId: string;
  drawnAt: number;
}


