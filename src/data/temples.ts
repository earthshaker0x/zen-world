import { NpcBehavior, NpcProfile, TempleConfig, TempleId } from '../types/zen';

export const TEMPLES: Record<TempleId, TempleConfig> = {
  pinewind: {
    id: 'pinewind',
    name: '栖云古刹',
    english: 'PINEWIND MONASTERY',
    subtitle: '云深古松 · 晨钟暮鼓',
    description: '山门长阶而上，穿天王殿而入中庭，大雄宝殿巍立崇台之上，松风过耳，钟鼓相闻。',
    defaultSeason: 'autumn',
    defaultWeather: 'clear',
    defaultHour: 16.5,
    spawnPos: [0, 24],
  },
  bamboo: {
    id: 'bamboo',
    name: '翠竹听雨院',
    english: 'BAMBOO RAIN CLOISTER',
    subtitle: '修篁叠翠 · 煮茶听雨',
    description: '万竿翠竹环抱幽院，东西游廊连缀听雨茶亭，青苔石阶听雨打芭蕉。',
    defaultSeason: 'spring',
    defaultWeather: 'mist',
    defaultHour: 8.5,
    spawnPos: [0, 24],
  },
  maple: {
    id: 'maple',
    name: '红枫寒山寺',
    english: 'MAPLE COLD-MOUNTAIN TEMPLE',
    subtitle: '霜叶丹林 · 古塔夕照',
    description: '三层木构佛塔俯瞰霜林染丹，晚钟远渡寒山，最宜酉时登临大殿崇台观霞。',
    defaultSeason: 'autumn',
    defaultWeather: 'clear',
    defaultHour: 17.4,
    spawnPos: [0, 24],
  },
  snow: {
    id: 'snow',
    name: '踏雪无尘庵',
    english: 'SNOW-TREAD HERMITAGE',
    subtitle: '千山素雪 · 围炉观心',
    description: '高岭静庵之外佛塔林立，炭炉微红照茶烟，万籁俱寂听雪落。',
    defaultSeason: 'winter',
    defaultWeather: 'snow',
    defaultHour: 18.8,
    spawnPos: [0, 24],
  },
};

export const TEMPLE_LIST: TempleConfig[] = [
  TEMPLES.pinewind,
  TEMPLES.bamboo,
  TEMPLES.maple,
  TEMPLES.snow,
];

const ABBOT_META: Record<
  TempleId,
  { name: string; title: string; quotes: string[] }
> = {
  pinewind: {
    name: '栖云禅师',
    title: '住持方丈',
    quotes: [
      '山门六重台阶，不过是教你把山外的急切一步一步卸在山脚下。',
      '钟鼓相闻时，莫追已去之声，莫迎未至之响，只听当下这一刻松风。',
      '施主远道登临栖云，不妨先饮半盏寒泉茶，再论心中千结。',
    ],
  },
  bamboo: {
    name: '听雨禅师',
    title: '住持方丈',
    quotes: [
      '竹心本空，故能容风容雨；人心若满，便连半片云影也搁不下。',
      '茶烟未散时，正好观一呼一吸；雨打芭蕉处，不必问晴雨几何。',
      '游廊虽长，踏实走过每一方青石，便已身在净土。',
    ],
  },
  maple: {
    name: '寒山禅师',
    title: '住持方丈',
    quotes: [
      '霜叶落尽不是枯槁，是把攒了一年的秋光如数交还给山林。',
      '站得够高时，连万丈尘嚣也只是一缕极淡的暮色。',
      '古塔三层，一层观色，一层听声，一层见自己原本的面目。',
    ],
  },
  snow: {
    name: '无尘禅师',
    title: '住持方丈',
    quotes: [
      '新雪覆阶，旧痕自消；过往诸多遗憾，原不必日日背在肩上。',
      '炉火虽微，足暖一庵寒意；心灯不灭，何惧漫天素雪。',
      '千山俱寂时，恰能听见心底最细微的那一声清响。',
    ],
  },
};

export function createAbbotNpc(templeId: TempleId): NpcProfile {
  const meta = ABBOT_META[templeId];
  return {
    id: `abbot-${templeId}`,
    name: meta.name,
    title: meta.title,
    behavior: 'contemplate',
    robeColor: 0x7d2b22,
    kasayaColor: 0xe2b45a,
    hasBambooHat: false,
    hasStaff: true,
    spawnX: 6.4,
    spawnZ: -22.2,
    waypoints: [
      [6.4, -22.2],
      [8.2, -21.0],
    ],
    quotes: meta.quotes,
  };
}

const NPC_FIRST_CHARS = [
  '尘',
  '觉',
  '清',
  '澄',
  '明',
  '照',
  '妙',
  '虚',
  '止',
  '知',
  '行',
  '远',
  '听',
  '观',
  '无',
  '净',
];

const NPC_SECOND_CHARS = [
  '尽',
  '微',
  '安',
  '澜',
  '山',
  '竹',
  '舟',
  '茶',
  '云',
  '风',
  '水',
  '月',
  '默',
  '空',
  '林',
  '心',
];

const NPC_ROLES: {
  title: string;
  behavior: NpcBehavior;
  robeColors: number[];
  kasayaColors: number[];
  hatChance: number;
  staffChance: number;
  quotes: string[];
}[] = [
  {
    title: '扫地僧',
    behavior: 'stroll',
    robeColors: [0x6a7a72, 0x5d6e66, 0x74827a],
    kasayaColors: [0xc49556, 0xb28246],
    hatChance: 0.25,
    staffChance: 0.0,
    quotes: [
      '落叶扫不尽，不如只扫当下脚前这一片。',
      '莫嫌风吹乱沙痕，吹乱了再理平便是修行。',
      '施主脚步放轻些，青苔也怕惊扰呢。',
    ],
  },
  {
    title: '云游行者',
    behavior: 'stroll',
    robeColors: [0x847362, 0x726456, 0x8d7b68],
    kasayaColors: [0xd09a52, 0xb87a42],
    hatChance: 0.78,
    staffChance: 0.85,
    quotes: [
      '走了三千里路，才发觉山门其实就在心念一转之间。',
      '今日风向正好，远钟能传到十里外的溪谷。',
      '借一盏山茶歇脚，待会还要往下一座山头去。',
    ],
  },
  {
    title: '煎茶客',
    behavior: 'contemplate',
    robeColors: [0x889185, 0x74827a, 0x969589],
    kasayaColors: [0xa98566, 0x8ea082],
    hatChance: 0.15,
    staffChance: 0.0,
    quotes: [
      '水沸听松风，茶凉看云影，这半刻清闲最难得。',
      '心里急的时候，不妨数一数茶烟升起的圈数。',
      '山泉水甘，无论春夏秋冬，煮出来的茶都有山气。',
    ],
  },
  {
    title: '抄经沙弥',
    behavior: 'meditate',
    robeColors: [0x63756d, 0x6f8279],
    kasayaColors: [0xcfa056, 0xbe8948],
    hatChance: 0.0,
    staffChance: 0.0,
    quotes: [
      '刚刚抄完半卷心经，腕虽酸，心却轻快许多。',
      '一呼一吸之间，连远处的松涛都像在替我打拍子。',
      '施主若累了，不妨也去大殿蒲团坐上一炷香。',
    ],
  },
  {
    title: '守钟居士',
    behavior: 'contemplate',
    robeColors: [0x5d6c75, 0x6f6b78, 0x76675a],
    kasayaColors: [0xb48454, 0x85998f],
    hatChance: 0.35,
    staffChance: 0.25,
    quotes: [
      '晨钟醒梦，暮鼓收心。撞钟的人先被钟声震醒。',
      '你听这余韵，响的时候不急，散的时候也不舍。',
      '山下车水马龙太吵了，来这里听听自己的心跳吧。',
    ],
  },
];

// Macro-scale patrol routes spanning the 6x expanded monastery plazas, cloisters, bridges & terraces
const TEMPLE_WAYPOINTS: Record<TempleId, [number, number][][]> = {
  pinewind: [
    [
      [-11, 26],
      [-14, 6],
      [11, 6],
      [12, 26],
    ],
    [
      [15, 10],
      [23, 10],
      [38, 10],
      [23, 10],
    ],
    [
      [-26, 54],
      [-2, 54],
      [-1, 36],
      [-18, 22],
    ],
    [
      [-46, 20],
      [-46, -2],
      [-18, -2],
      [-18, 20],
    ],
    [
      [24, 54],
      [2, 54],
      [2, 34],
      [14, 24],
    ],
  ],
  bamboo: [
    [
      [-12, 25],
      [-15, 5],
      [12, 5],
      [12, 25],
    ],
    [
      [16, 10],
      [24, 10],
      [38, 10],
      [24, 10],
    ],
    [
      [-46, 22],
      [-46, 0],
      [-20, 0],
      [-20, 22],
    ],
    [
      [46, 20],
      [46, -2],
      [41, 10],
      [46, 20],
    ],
    [
      [-22, 53],
      [0, 53],
      [0, 34],
      [-12, 26],
    ],
  ],
  maple: [
    [
      [-13, 25],
      [-16, 6],
      [12, 6],
      [13, 25],
    ],
    [
      [16, 10],
      [25, 10],
      [38, 10],
      [24, 10],
    ],
    [
      [-28, 52],
      [0, 52],
      [0, 34],
      [16, 25],
    ],
    [
      [28, 52],
      [28, 60],
      [-28, 60],
      [-28, 52],
    ],
    [
      [-46, 18],
      [-46, -4],
      [-16, -4],
      [-16, 18],
    ],
  ],
  snow: [
    [
      [-10, 24],
      [-14, 6],
      [10, 6],
      [11, 24],
    ],
    [
      [16, 10],
      [24, 10],
      [38, 10],
      [24, 10],
    ],
    [
      [-24, 54],
      [0, 54],
      [0, 34],
      [-14, 24],
    ],
    [
      [-46, 18],
      [-46, 0],
      [-22, 0],
      [-22, 18],
    ],
    [
      [24, 54],
      [0, 54],
      [0, 28],
      [16, 22],
    ],
  ],
};

const MEDITATION_SPOTS: [number, number][] = [
  [-5.0, -17.0],
  [5.0, -17.0],
  [-54.5, -24.0],
  [46.5, 10.0],
];

const TEMPLE_EXTRA_QUOTE: Record<TempleId, string> = {
  pinewind: '栖云古刹的松树比任何人都长久，它们只管站着听风。',
  bamboo: '翠竹中空有节，雨打过来便响，雨停了便只剩清凉。',
  maple: '红枫落地不是凋零，是把攒了一整年的秋光还给泥土。',
  snow: '踏雪留痕又很快被新雪盖平，正像世间许多烦恼。',
};

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateRandomNpcs(templeId: TempleId, count = 5): NpcProfile[] {
  const usedNames = new Set<string>();
  const wpSets = TEMPLE_WAYPOINTS[templeId];
  const abbot = createAbbotNpc(templeId);
  usedNames.add(abbot.name);
  const result: NpcProfile[] = [abbot];

  for (let i = 0; i < count; i++) {
    const role = NPC_ROLES[(i + Math.floor(Math.random() * NPC_ROLES.length)) % NPC_ROLES.length];
    let name = '';
    for (let k = 0; k < 10; k++) {
      const candidate = `${pick(NPC_FIRST_CHARS)}${pick(NPC_SECOND_CHARS)}`;
      if (!usedNames.has(candidate)) {
        name = candidate;
        usedNames.add(candidate);
        break;
      }
    }
    if (!name) name = `行者${i + 1}`;

    const waypoints = wpSets[i % wpSets.length];
    let spawnX = waypoints[0][0];
    let spawnZ = waypoints[0][1];

    if (role.behavior === 'meditate') {
      const spot = MEDITATION_SPOTS[i % MEDITATION_SPOTS.length];
      spawnX = spot[0];
      spawnZ = spot[1];
    } else if (role.behavior === 'contemplate') {
      const pt = waypoints[Math.floor(Math.random() * waypoints.length)];
      spawnX = pt[0];
      spawnZ = pt[1];
    }

    result.push({
      id: `npc-${templeId}-${Date.now()}-${i}-${Math.floor(Math.random() * 999)}`,
      name,
      title: role.title,
      behavior: role.behavior,
      robeColor: pick(role.robeColors),
      kasayaColor: pick(role.kasayaColors),
      hasBambooHat: Math.random() < role.hatChance,
      hasStaff: Math.random() < role.staffChance,
      spawnX,
      spawnZ,
      waypoints,
      quotes: [...role.quotes, TEMPLE_EXTRA_QUOTE[templeId]],
    });
  }

  return result;
}
