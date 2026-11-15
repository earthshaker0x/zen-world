import { DailyFortuneRecord, ZenFortuneLot } from '../types/zen';
import { getLocalDateKey } from './morningPractice';

export const DAILY_FORTUNE_STORAGE_KEY = 'pinewind_daily_fortune_v1';

export const ZEN_FORTUNE_LOTS: ZenFortuneLot[] = [
  {
    id: 'lot-01',
    lotNumber: '第一签',
    tier: '上上签',
    title: '松风清暑 · 万缘俱息',
    verse: '春有百花秋有月，夏有凉风冬有雪；若无闲事挂心头，便是人间好时节。',
    teaching:
      '今日心境如山巅朗月，不必向外苦苦寻觅圆满。把悬而未决的忧虑暂且搁在山门之外，专注眼前的一呼一吸，当下自有一份清凉受用。',
    practiceAdvice: '今日宜：大殿蒲团静坐五分钟，听松风声声落耳。',
  },
  {
    id: 'lot-02',
    lotNumber: '第二签',
    tier: '上吉签',
    title: '青苔映日 · 静水流深',
    verse: '竹影扫阶尘不动，月穿潭底水无痕。',
    teaching:
      '世事纷扰如竹影拂阶，真正的定力不是驱散所有念头，而是看见来去而不随波逐流。今日遇事切忌急躁，慢半拍自有答案浮现。',
    practiceAdvice: '今日宜：在枯山水沙庭慢行理沙，调伏浮躁之气。',
  },
  {
    id: 'lot-03',
    lotNumber: '第三签',
    tier: '澄心签',
    title: '云水随缘 · 步步生莲',
    verse: '行到水穷处，坐看云起时。',
    teaching:
      '看似停滞的转折，实则是山路转弯前的留白。暂时的迟疑并非无路可走，而是提醒你换一个角度看山色——云起之处，正有新风相迎。',
    practiceAdvice: '今日宜：向院内行者请教一偈，换个心境观照当下。',
  },
  {
    id: 'lot-04',
    lotNumber: '第四签',
    tier: '上吉签',
    title: '晨钟醒梦 · 声入虚空',
    verse: '一击钟声万虑轻，清音散作满山晴。',
    teaching:
      '久积于胸的杂念，需要一次干脆的放下。如同古铜钟一鸣之后余韵自散，今日适合做减法：少揽一份多余的比较，多留三分余地给身心。',
    practiceAdvice: '今日宜：叩响古刹铜钟与观云颂钵，借清音定神。',
  },
  {
    id: 'lot-05',
    lotNumber: '第五签',
    tier: '中吉签',
    title: '茶烟袅袅 · 细品日常',
    verse: '日日是好日，吃茶且去歇。',
    teaching:
      '禅不在远方高阁，而在端起温茶、洗净杯盏的片刻清醒里。今日若感疲惫，不要勉强自己立刻给出完美结果，允许自己先歇半盏茶的功夫。',
    practiceAdvice: '今日宜：于山间听雨或温习呼吸，不疾不徐。',
  },
  {
    id: 'lot-06',
    lotNumber: '第六签',
    tier: '上上签',
    title: '孤峰顶上 · 朗然自照',
    verse: '千江有水千江月，万里无云万里天。',
    teaching:
      '心净则国土净，外境起伏原是一面镜子。今日你有极佳的觉察与决断力，只要依本心而行、坦荡无私，所谋之事自能循序而通。',
    practiceAdvice: '今日宜：敲木鱼四十九声，收摄散乱心神。',
  },
  {
    id: 'lot-07',
    lotNumber: '第七签',
    tier: '澄心签',
    title: '落叶归根 · 欣然代谢',
    verse: '木叶凋零非恨秋，化作春泥护林幽。',
    teaching:
      '有些关系、念头或旧习惯到了该谢幕的时节，强留反成负担。欣然送走已经完成使命的一切，心田空出几分，春芽才有位置萌发。',
    practiceAdvice: '今日宜：于放生荷塘燃放一盏莲灯，寄托放下之愿。',
  },
  {
    id: 'lot-08',
    lotNumber: '第八签',
    tier: '中吉签',
    title: '寒潭印雪 · 守拙待时',
    verse: '梅花香自苦寒来，静待春雷第一声。',
    teaching:
      '眼下看似平淡无波的积累，正在暗处扎根。切勿因短期未见回响而怀疑自己的节奏；保持规律作息与每日小步前行，水到自然渠成。',
    practiceAdvice: '今日宜：完成全部今日晨课，积攒细微道行。',
  },
  {
    id: 'lot-09',
    lotNumber: '第九签',
    tier: '上吉签',
    title: '山门夜雨 · 洗尽尘嚣',
    verse: '夜雨芭蕉滴不休，洗清山色胜春朝。',
    teaching:
      '一场倾听与独处，胜过无数盲目的奔忙。今日适合暂离喧嚣消息流，把注意力收回到自己的生活秩序中，旧日纠结将在安静里自行松绑。',
    practiceAdvice: '今日宜：开启雨声与松风混音，安然观息三分钟。',
  },
  {
    id: 'lot-10',
    lotNumber: '第十签',
    tier: '上上签',
    title: '明镜非台 · 本自具足',
    verse: '本来无一物，何处惹尘埃。',
    teaching:
      '你所担心的不足与欠缺，多半源于过度思虑的投射。原本的自己已经足够安稳有力，今日只需轻装简行，把注意力放在「能做什么」而非「害怕什么」。',
    practiceAdvice: '今日宜：登高巡礼四方禅院，观天地开阔气象。',
  },
  {
    id: 'lot-11',
    lotNumber: '第十一签',
    tier: '中吉签',
    title: '石阶拾级 · 脚踏实地',
    verse: '不辞石阶千百级，一步一印见山门。',
    teaching:
      '再长的山阶也只由眼前这一步构成。别被宏大的目标吓住，今日挑一件最具体的小事认真做完，脚跟稳了，心中焦虑自然消半。',
    practiceAdvice: '今日宜：在庭院缓步巡游，听脚步声与呼吸相应。',
  },
  {
    id: 'lot-12',
    lotNumber: '第十二签',
    tier: '澄心签',
    title: '荷风送香 · 和颜悦色',
    verse: '一池清荷风自至，不言而化自芳馨。',
    teaching:
      '善意是会回流的山风。今日不妨先对自己温柔一点，也向身边人送出一句诚恳的问候或倾听，和缓的语气本身就能化解半数隔阂。',
    practiceAdvice: '今日宜：在禅记中记下一句今日感恩或释怀之事。',
  },
];

export function getFortuneLotById(lotId: string): ZenFortuneLot | undefined {
  return ZEN_FORTUNE_LOTS.find((l) => l.id === lotId);
}

export function drawRandomFortuneLot(excludeId?: string): ZenFortuneLot {
  const pool = excludeId
    ? ZEN_FORTUNE_LOTS.filter((l) => l.id !== excludeId)
    : ZEN_FORTUNE_LOTS;
  const idx = Math.floor(Math.random() * pool.length);
  return pool[idx] || ZEN_FORTUNE_LOTS[0];
}

export function loadTodayFortuneRecord(): DailyFortuneRecord | null {
  try {
    const raw = localStorage.getItem(DAILY_FORTUNE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DailyFortuneRecord>;
    const todayKey = getLocalDateKey();
    if (parsed.dateKey !== todayKey || typeof parsed.lotId !== 'string') {
      return null;
    }
    return {
      dateKey: todayKey,
      lotId: parsed.lotId,
      drawnAt: typeof parsed.drawnAt === 'number' ? parsed.drawnAt : Date.now(),
    };
  } catch {
    return null;
  }
}

export function saveTodayFortuneRecord(record: DailyFortuneRecord): void {
  try {
    localStorage.setItem(DAILY_FORTUNE_STORAGE_KEY, JSON.stringify(record));
  } catch {
    // ignore storage quota errors
  }
}
