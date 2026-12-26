import { FloorMaterial, MapThemeId } from './types';

export interface ThemePalette {
  id: MapThemeId;
  name: string;
  group: 'overworld' | 'classic';
  scenic: boolean; // true = organic terrain map with stroked floating labels & pebbled shores
  swatch: string;
  desc: string;
  canvasBg: string;
  paperBg: string;
  paperGrain: string;
  gridMajor: string;
  gridMinor: string;
  borderInk: string;
  ink: string;
  inkSoft: string;
  accent: string;
  accentAlt: string;
  wallFill: string;
  wallStroke: string;
  wallHatch: string;
  doorFill: string;
  doorArc: string;
  windowGlass: string;
  shadowColor: string;
  labelBg: string;
  labelInk: string;
  secretInk: string;
  spoilerMaskFill: string;
  floors: Record<FloorMaterial, { base: string; line: string; alt: string }>;
  zones: {
    water: { fill: string; stroke: string };
    forest: { fill: string; stroke: string };
    district: { fill: string; stroke: string };
    cemetery: { fill: string; stroke: string };
    highlight: { fill: string; stroke: string };
  };
  paths: {
    road: string;
    street: string;
    dirt_road: string;
    railway: string;
    river: string;
    route: string;
    coast: string;
  };
  symbolFill: string;
  symbolFillAlt: string;
  symbolStroke: string;
  symbolAccent: string;
}

const COMMON_SCENIC_FLOORS: Record<FloorMaterial, { base: string; line: string; alt: string }> = {
  wood: { base: '#b68c5c', line: 'rgba(66,42,20,0.3)', alt: '#a77e50' },
  parquet: { base: '#af8252', line: 'rgba(62,38,18,0.32)', alt: '#9f7446' },
  stone: { base: '#9e9c92', line: 'rgba(44,42,38,0.34)', alt: '#8f8d84' },
  tile: { base: '#c4c8be', line: 'rgba(54,60,54,0.3)', alt: '#b4b8ae' },
  carpet: { base: '#963a36', line: 'rgba(220,180,96,0.22)', alt: '#84302c' },
  dirt: { base: '#9c865e', line: 'rgba(64,50,30,0.28)', alt: '#8d7852' },
  cobble: { base: '#9a988e', line: 'rgba(42,40,36,0.38)', alt: '#8a887e' },
  water: { base: '#79b2c2', line: 'rgba(218,242,248,0.35)', alt: '#6ba4b4' },
  grass: { base: '#6c7e39', line: 'rgba(44,58,20,0.28)', alt: '#607231' }
};

export const THEMES: Record<MapThemeId, ThemePalette> = {
  meadow: {
    id: 'meadow',
    name: '绿野城镇',
    group: 'overworld',
    scenic: true,
    swatch: '#6c7e39',
    desc: '新英格兰春日草地小镇（Inkarnate 风格）',
    canvasBg: '#181c12',
    paperBg: '#6c7e39',
    paperGrain: 'rgba(42, 54, 18, 0.12)',
    gridMajor: 'rgba(248, 240, 210, 0.18)',
    gridMinor: 'rgba(248, 240, 210, 0.08)',
    borderInk: '#3d301d',
    ink: '#241a10',
    inkSoft: '#f2ead4',
    accent: '#c84b36',
    accentAlt: '#5ea4b8',
    wallFill: '#4e463e',
    wallStroke: '#221810',
    wallHatch: 'rgba(232, 224, 206, 0.28)',
    doorFill: '#a87c4f',
    doorArc: 'rgba(248, 240, 212, 0.65)',
    windowGlass: '#7cc0d4',
    shadowColor: 'rgba(18, 22, 10, 0.44)',
    labelBg: 'rgba(24, 20, 14, 0.72)',
    labelInk: '#fff7e0',
    secretInk: '#ff9678',
    spoilerMaskFill: '#6c7e39',
    floors: COMMON_SCENIC_FLOORS,
    zones: {
      water: { fill: '#88bcc8', stroke: '#4d6f78' },
      forest: { fill: 'rgba(44, 64, 24, 0.36)', stroke: '#3d5620' },
      district: { fill: 'rgba(156, 138, 102, 0.42)', stroke: '#6c5a3e' },
      cemetery: { fill: 'rgba(92, 96, 80, 0.46)', stroke: '#4c4e44' },
      highlight: { fill: 'rgba(214, 78, 56, 0.22)', stroke: '#e8785a' }
    },
    paths: {
      road: '#a2a096',
      street: '#c4c0b2',
      dirt_road: '#b2976b',
      railway: '#46382b',
      river: '#82bac8',
      route: '#e85d42',
      coast: '#557b86'
    },
    symbolFill: '#9e6842',
    symbolFillAlt: '#7e5234',
    symbolStroke: '#241810',
    symbolAccent: '#c44a38'
  },

  autumn: {
    id: 'autumn',
    name: '秋叶阿卡姆',
    group: 'overworld',
    scenic: true,
    swatch: '#8c6b36',
    desc: '深秋枯草与落叶金褐地貌，经典阿卡姆诡谲氛围',
    canvasBg: '#1c150f',
    paperBg: '#846b3c',
    paperGrain: 'rgba(64, 38, 14, 0.14)',
    gridMajor: 'rgba(250, 232, 196, 0.18)',
    gridMinor: 'rgba(250, 232, 196, 0.08)',
    borderInk: '#3e2918',
    ink: '#24160c',
    inkSoft: '#f6e7cc',
    accent: '#b53a28',
    accentAlt: '#5d8494',
    wallFill: '#4d3b2c',
    wallStroke: '#24160c',
    wallHatch: 'rgba(240, 224, 198, 0.26)',
    doorFill: '#9c6c3e',
    doorArc: 'rgba(248, 232, 200, 0.65)',
    windowGlass: '#7ba6b4',
    shadowColor: 'rgba(24, 14, 8, 0.46)',
    labelBg: 'rgba(28, 18, 12, 0.78)',
    labelInk: '#fff4dc',
    secretInk: '#ff9678',
    spoilerMaskFill: '#846b3c',
    floors: COMMON_SCENIC_FLOORS,
    zones: {
      water: { fill: '#6c95a3', stroke: '#3e5e68' },
      forest: { fill: 'rgba(116, 60, 26, 0.34)', stroke: '#6c391b' },
      district: { fill: 'rgba(156, 126, 88, 0.44)', stroke: '#6c5032' },
      cemetery: { fill: 'rgba(90, 82, 74, 0.48)', stroke: '#4c443c' },
      highlight: { fill: 'rgba(206, 68, 44, 0.22)', stroke: '#e66c50' }
    },
    paths: {
      road: '#9d978c',
      street: '#beb7a8',
      dirt_road: '#a98758',
      railway: '#3c2b1e',
      river: '#6d98a6',
      route: '#e6583e',
      coast: '#4d6f7a'
    },
    symbolFill: '#9a623c',
    symbolFillAlt: '#784a2c',
    symbolStroke: '#24160c',
    symbolAccent: '#b83c2a'
  },

  night_rain: {
    id: 'night_rain',
    name: '雨夜诡镇',
    group: 'overworld',
    scenic: true,
    swatch: '#2d3b42',
    desc: '午夜阴雨冷青地貌，极适合深夜调查与煤气灯氛围',
    canvasBg: '#0b1014',
    paperBg: '#2e3c42',
    paperGrain: 'rgba(14, 24, 30, 0.22)',
    gridMajor: 'rgba(184, 214, 228, 0.16)',
    gridMinor: 'rgba(184, 214, 228, 0.06)',
    borderInk: '#1b262c',
    ink: '#10171b',
    inkSoft: '#d8e6ee',
    accent: '#e2a648',
    accentAlt: '#6db2cc',
    wallFill: '#3b4852',
    wallStroke: '#141d22',
    wallHatch: 'rgba(190, 216, 228, 0.24)',
    doorFill: '#6e523a',
    doorArc: 'rgba(230, 200, 119, 0.6)',
    windowGlass: '#88c6dc',
    shadowColor: 'rgba(4, 8, 12, 0.62)',
    labelBg: 'rgba(12, 18, 24, 0.84)',
    labelInk: '#eef5f8',
    secretInk: '#ff9678',
    spoilerMaskFill: '#2e3c42',
    floors: COMMON_SCENIC_FLOORS,
    zones: {
      water: { fill: '#2c5364', stroke: '#4c7e94' },
      forest: { fill: 'rgba(22, 42, 34, 0.48)', stroke: '#2c5040' },
      district: { fill: 'rgba(66, 76, 86, 0.46)', stroke: '#4c5a66' },
      cemetery: { fill: 'rgba(54, 62, 70, 0.52)', stroke: '#3c4650' },
      highlight: { fill: 'rgba(230, 174, 72, 0.22)', stroke: '#f0ca6b' }
    },
    paths: {
      road: '#6b7278',
      street: '#8c949a',
      dirt_road: '#5c584e',
      railway: '#242a30',
      river: '#326074',
      route: '#f0b854',
      coast: '#4d7e92'
    },
    symbolFill: '#6d5444',
    symbolFillAlt: '#4f3f38',
    symbolStroke: '#12181c',
    symbolAccent: '#e2a648'
  },

  coastal: {
    id: 'coastal',
    name: '迷雾港湾',
    group: 'overworld',
    scenic: true,
    swatch: '#576b62',
    desc: '因斯茅斯海滨灰绿湿苔与潮雾地貌',
    canvasBg: '#121918',
    paperBg: '#5a6d64',
    paperGrain: 'rgba(28, 42, 38, 0.14)',
    gridMajor: 'rgba(228, 240, 234, 0.16)',
    gridMinor: 'rgba(228, 240, 234, 0.07)',
    borderInk: '#2c3a35',
    ink: '#1a2420',
    inkSoft: '#e4efe9',
    accent: '#c95a42',
    accentAlt: '#5fa0b0',
    wallFill: '#45524e',
    wallStroke: '#1a2420',
    wallHatch: 'rgba(218, 232, 226, 0.26)',
    doorFill: '#8c6d4e',
    doorArc: 'rgba(226, 238, 232, 0.62)',
    windowGlass: '#7ab8c8',
    shadowColor: 'rgba(12, 20, 18, 0.48)',
    labelBg: 'rgba(18, 26, 24, 0.80)',
    labelInk: '#eef6f2',
    secretInk: '#ff9678',
    spoilerMaskFill: '#5a6d64',
    floors: COMMON_SCENIC_FLOORS,
    zones: {
      water: { fill: '#5d8e9c', stroke: '#3a606c' },
      forest: { fill: 'rgba(38, 62, 48, 0.42)', stroke: '#2f4e3c' },
      district: { fill: 'rgba(116, 122, 114, 0.42)', stroke: '#5a625c' },
      cemetery: { fill: 'rgba(78, 86, 84, 0.48)', stroke: '#444e4c' },
      highlight: { fill: 'rgba(214, 86, 62, 0.22)', stroke: '#e8765c' }
    },
    paths: {
      road: '#8f9690',
      street: '#b2b8b0',
      dirt_road: '#948870',
      railway: '#363c38',
      river: '#6298a8',
      route: '#e66c50',
      coast: '#466c78'
    },
    symbolFill: '#88664a',
    symbolFillAlt: '#6c503a',
    symbolStroke: '#1a2420',
    symbolAccent: '#c85842'
  },

  snow: {
    id: 'snow',
    name: '极地雪原',
    group: 'overworld',
    scenic: true,
    swatch: '#d6e2ea',
    desc: '《疯狂山脉》与严冬积雪小镇冰原地貌',
    canvasBg: '#161e26',
    paperBg: '#d8e3ea',
    paperGrain: 'rgba(104, 134, 158, 0.10)',
    gridMajor: 'rgba(64, 92, 118, 0.20)',
    gridMinor: 'rgba(64, 92, 118, 0.08)',
    borderInk: '#4d6478',
    ink: '#1e2c38',
    inkSoft: '#3c5266',
    accent: '#b83c32',
    accentAlt: '#3c7da0',
    wallFill: '#5a6d7e',
    wallStroke: '#1e2c38',
    wallHatch: 'rgba(232, 242, 248, 0.34)',
    doorFill: '#9a704c',
    doorArc: 'rgba(42, 66, 88, 0.55)',
    windowGlass: '#7ec4e0',
    shadowColor: 'rgba(38, 60, 84, 0.36)',
    labelBg: 'rgba(238, 246, 252, 0.88)',
    labelInk: '#182430',
    secretInk: '#b83228',
    spoilerMaskFill: '#d8e3ea',
    floors: COMMON_SCENIC_FLOORS,
    zones: {
      water: { fill: '#7fb4cc', stroke: '#46748c' },
      forest: { fill: 'rgba(84, 114, 108, 0.32)', stroke: '#4a6e66' },
      district: { fill: 'rgba(176, 188, 198, 0.45)', stroke: '#6c8090' },
      cemetery: { fill: 'rgba(148, 160, 172, 0.46)', stroke: '#5a6c7c' },
      highlight: { fill: 'rgba(196, 56, 46, 0.18)', stroke: '#c43e34' }
    },
    paths: {
      road: '#a2acb4',
      street: '#c2cbd2',
      dirt_road: '#b2a696',
      railway: '#32404c',
      river: '#78b0ca',
      route: '#c4382c',
      coast: '#4d7a92'
    },
    symbolFill: '#9a704c',
    symbolFillAlt: '#78563a',
    symbolStroke: '#1e2c38',
    symbolAccent: '#b83c32'
  },

  desert: {
    id: 'desert',
    name: '荒漠遗迹',
    group: 'overworld',
    scenic: true,
    swatch: '#cca972',
    desc: '《奈亚拉托提普的面具》埃及沙丘与风蚀古迹地貌',
    canvasBg: '#22180e',
    paperBg: '#cfa970',
    paperGrain: 'rgba(128, 78, 28, 0.12)',
    gridMajor: 'rgba(92, 58, 24, 0.20)',
    gridMinor: 'rgba(92, 58, 24, 0.08)',
    borderInk: '#5c3c1c',
    ink: '#2d1c0c',
    inkSoft: '#4e3218',
    accent: '#a83424',
    accentAlt: '#3b808c',
    wallFill: '#7c5d3c',
    wallStroke: '#2d1c0c',
    wallHatch: 'rgba(244, 224, 186, 0.30)',
    doorFill: '#a87642',
    doorArc: 'rgba(72, 42, 18, 0.55)',
    windowGlass: '#68aeb8',
    shadowColor: 'rgba(54, 30, 10, 0.40)',
    labelBg: 'rgba(248, 232, 200, 0.88)',
    labelInk: '#2a1808',
    secretInk: '#a82c1e',
    spoilerMaskFill: '#cfa970',
    floors: COMMON_SCENIC_FLOORS,
    zones: {
      water: { fill: '#5ba2ad', stroke: '#356a74' },
      forest: { fill: 'rgba(104, 128, 62, 0.40)', stroke: '#5c7834' },
      district: { fill: 'rgba(176, 134, 82, 0.44)', stroke: '#845e32' },
      cemetery: { fill: 'rgba(146, 118, 86, 0.48)', stroke: '#6c5234' },
      highlight: { fill: 'rgba(182, 52, 34, 0.20)', stroke: '#b83c2a' }
    },
    paths: {
      road: '#b29b7c',
      street: '#c8b698',
      dirt_road: '#b48a54',
      railway: '#46301c',
      river: '#5ca4b0',
      route: '#b43422',
      coast: '#427680'
    },
    symbolFill: '#a87646',
    symbolFillAlt: '#885c34',
    symbolStroke: '#2d1c0c',
    symbolAccent: '#a83424'
  },

  eldritch: {
    id: 'eldritch',
    name: '暗金战棋',
    group: 'classic',
    scenic: false,
    swatch: '#2a2038',
    desc: '与 COC 小工具同源暗金氛围，室内光影与迷雾首选',
    canvasBg: '#09070d',
    paperBg: '#17121e',
    paperGrain: 'rgba(200, 162, 75, 0.035)',
    gridMajor: 'rgba(200, 162, 75, 0.20)',
    gridMinor: 'rgba(200, 162, 75, 0.075)',
    borderInk: 'rgba(200, 162, 75, 0.65)',
    ink: '#eee4d2',
    inkSoft: '#a797b3',
    accent: '#c8a24b',
    accentAlt: '#8f6bc2',
    wallFill: '#3b3048',
    wallStroke: '#c8a24b',
    wallHatch: 'rgba(200, 162, 75, 0.24)',
    doorFill: '#6d4b2d',
    doorArc: 'rgba(230, 200, 119, 0.52)',
    windowGlass: '#689eb8',
    shadowColor: 'rgba(0, 0, 0, 0.56)',
    labelBg: 'rgba(18, 13, 25, 0.90)',
    labelInk: '#f2e6cf',
    secretInk: '#e06e5c',
    spoilerMaskFill: '#17121e',
    floors: {
      wood: { base: '#34271f', line: 'rgba(14,9,6,0.45)', alt: '#2d211a' },
      parquet: { base: '#3b2b20', line: 'rgba(15,10,7,0.45)', alt: '#32241b' },
      stone: { base: '#2c2934', line: 'rgba(10,8,14,0.48)', alt: '#25222c' },
      tile: { base: '#2a3335', line: 'rgba(12,16,18,0.45)', alt: '#232b2d' },
      carpet: { base: '#4a2127', line: 'rgba(200,162,75,0.16)', alt: '#3e1a20' },
      dirt: { base: '#2e2720', line: 'rgba(16,12,8,0.42)', alt: '#27211a' },
      cobble: { base: '#2a2832', line: 'rgba(10,8,14,0.52)', alt: '#23212a' },
      water: { base: '#1a2f3d', line: 'rgba(116,182,208,0.22)', alt: '#152734' },
      grass: { base: '#222d22', line: 'rgba(120,152,102,0.18)', alt: '#1c261c' }
    },
    zones: {
      water: { fill: 'rgba(38, 86, 112, 0.52)', stroke: '#62a4c2' },
      forest: { fill: 'rgba(42, 74, 48, 0.48)', stroke: '#6d9b68' },
      district: { fill: 'rgba(72, 56, 88, 0.44)', stroke: '#9f87b8' },
      cemetery: { fill: 'rgba(66, 62, 76, 0.52)', stroke: '#9b94ab' },
      highlight: { fill: 'rgba(200, 162, 75, 0.18)', stroke: '#e6c877' }
    },
    paths: {
      road: '#786e66',
      street: '#948a7e',
      dirt_road: '#6e5c48',
      railway: '#b8a892',
      river: '#3b7391',
      route: '#e6c877',
      coast: '#5f9cb8'
    },
    symbolFill: '#45352c',
    symbolFillAlt: '#33293c',
    symbolStroke: '#d6be86',
    symbolAccent: '#c44d3e'
  },

  parchment: {
    id: 'parchment',
    name: '复古羊皮纸',
    group: 'classic',
    scenic: false,
    swatch: '#e8dcc0',
    desc: '经典 CoC 官方模组手绘纸面地图风',
    canvasBg: '#1b1612',
    paperBg: '#ece2cb',
    paperGrain: 'rgba(110, 82, 46, 0.065)',
    gridMajor: 'rgba(84, 62, 36, 0.22)',
    gridMinor: 'rgba(84, 62, 36, 0.09)',
    borderInk: '#4c3823',
    ink: '#2d2115',
    inkSoft: '#6a533a',
    accent: '#8d3124',
    accentAlt: '#3b6472',
    wallFill: '#3b2c1d',
    wallStroke: '#22170e',
    wallHatch: 'rgba(236, 226, 203, 0.28)',
    doorFill: '#d8c39b',
    doorArc: 'rgba(72, 48, 28, 0.55)',
    windowGlass: '#8bb0b8',
    shadowColor: 'rgba(42, 28, 14, 0.28)',
    labelBg: 'rgba(244, 236, 217, 0.88)',
    labelInk: '#2c2013',
    secretInk: '#8d2a1f',
    spoilerMaskFill: '#ece2cb',
    floors: {
      wood: { base: '#dcc59e', line: 'rgba(94,65,36,0.22)', alt: '#d3ba8f' },
      parquet: { base: '#d6ba8b', line: 'rgba(86,58,32,0.24)', alt: '#cbb081' },
      stone: { base: '#d4cec0', line: 'rgba(66,60,52,0.25)', alt: '#c7c0b0' },
      tile: { base: '#e2dfd4', line: 'rgba(78,86,82,0.24)', alt: '#d5d2c6' },
      carpet: { base: '#b97b6d', line: 'rgba(96,38,32,0.26)', alt: '#a96b5e' },
      dirt: { base: '#d6c6a8', line: 'rgba(104,82,54,0.22)', alt: '#cab795' },
      cobble: { base: '#cec7b8', line: 'rgba(72,66,56,0.28)', alt: '#bfb7a6' },
      water: { base: '#b7ced0', line: 'rgba(48,96,112,0.28)', alt: '#a7c2c6' },
      grass: { base: '#cfd4b4', line: 'rgba(78,94,56,0.22)', alt: '#c2c8a4' }
    },
    zones: {
      water: { fill: 'rgba(136, 178, 186, 0.48)', stroke: '#4d7682' },
      forest: { fill: 'rgba(140, 162, 114, 0.42)', stroke: '#556e43' },
      district: { fill: 'rgba(182, 152, 112, 0.28)', stroke: '#7a5c3c' },
      cemetery: { fill: 'rgba(148, 144, 134, 0.42)', stroke: '#5b564e' },
      highlight: { fill: 'rgba(168, 56, 40, 0.16)', stroke: '#9b3526' }
    },
    paths: {
      road: '#a69c8c',
      street: '#c4baaa',
      dirt_road: '#b99f78',
      railway: '#3a2b1d',
      river: '#6d9aa8',
      route: '#983124',
      coast: '#4d7682'
    },
    symbolFill: '#e1d1b0',
    symbolFillAlt: '#cbb58d',
    symbolStroke: '#362616',
    symbolAccent: '#943527'
  },

  blueprint: {
    id: 'blueprint',
    name: '建筑蓝图',
    group: 'classic',
    scenic: false,
    swatch: '#143456',
    desc: '1920s 档案馆工程蓝图纸，适合洋馆与警局平面图',
    canvasBg: '#091524',
    paperBg: '#122c49',
    paperGrain: 'rgba(185, 224, 255, 0.045)',
    gridMajor: 'rgba(142, 206, 255, 0.28)',
    gridMinor: 'rgba(142, 206, 255, 0.10)',
    borderInk: 'rgba(204, 234, 255, 0.72)',
    ink: '#e5f4ff',
    inkSoft: '#96c4e8',
    accent: '#f0ca6b',
    accentAlt: '#77d4f5',
    wallFill: '#d6eeff',
    wallStroke: '#ffffff',
    wallHatch: 'rgba(18, 44, 73, 0.48)',
    doorFill: '#1a426a',
    doorArc: 'rgba(176, 224, 255, 0.65)',
    windowGlass: '#7fd7ff',
    shadowColor: 'rgba(4, 12, 24, 0.45)',
    labelBg: 'rgba(12, 34, 58, 0.88)',
    labelInk: '#e8f6ff',
    secretInk: '#ff9678',
    spoilerMaskFill: '#122c49',
    floors: {
      wood: { base: '#17385c', line: 'rgba(160,214,255,0.16)', alt: '#143252' },
      parquet: { base: '#193b60', line: 'rgba(160,214,255,0.2)', alt: '#153456' },
      stone: { base: '#1a3c5d', line: 'rgba(170,220,255,0.18)', alt: '#153453' },
      tile: { base: '#1c4166', line: 'rgba(185,230,255,0.22)', alt: '#173758' },
      carpet: { base: '#213a64', line: 'rgba(240,202,107,0.22)', alt: '#1c3258' },
      dirt: { base: '#14304e', line: 'rgba(150,200,240,0.16)', alt: '#102944' },
      cobble: { base: '#183758', line: 'rgba(160,212,250,0.2)', alt: '#132f4d' },
      water: { base: '#0e3c62', line: 'rgba(127,215,255,0.32)', alt: '#0c3354' },
      grass: { base: '#133b56', line: 'rgba(125,220,210,0.2)', alt: '#10324a' }
    },
    zones: {
      water: { fill: 'rgba(72, 174, 232, 0.28)', stroke: '#7cd4ff' },
      forest: { fill: 'rgba(92, 198, 178, 0.2)', stroke: '#7ed5c5' },
      district: { fill: 'rgba(156, 208, 255, 0.14)', stroke: '#a8d8ff' },
      cemetery: { fill: 'rgba(162, 184, 212, 0.2)', stroke: '#b4cce6' },
      highlight: { fill: 'rgba(240, 202, 107, 0.2)', stroke: '#f0ca6b' }
    },
    paths: {
      road: '#6faad8',
      street: '#8dc6f0',
      dirt_road: '#5c94c2',
      railway: '#e2f3ff',
      river: '#5ec8ff',
      route: '#f0ca6b',
      coast: '#89d4ff'
    },
    symbolFill: 'rgba(30, 74, 118, 0.85)',
    symbolFillAlt: 'rgba(42, 94, 146, 0.85)',
    symbolStroke: '#d8f0ff',
    symbolAccent: '#f0ca6b'
  }
};

export const THEME_LIST: ThemePalette[] = [
  THEMES.meadow,
  THEMES.autumn,
  THEMES.night_rain,
  THEMES.coastal,
  THEMES.snow,
  THEMES.desert,
  THEMES.eldritch,
  THEMES.parchment,
  THEMES.blueprint
];

export const FLOOR_MATERIALS: Array<{ id: FloorMaterial; label: string }> = [
  { id: 'wood', label: '木地板' },
  { id: 'parquet', label: '拼花木' },
  { id: 'stone', label: '石板砖' },
  { id: 'tile', label: '医院瓷砖' },
  { id: 'carpet', label: '红地毯' },
  { id: 'cobble', label: '卵石路' },
  { id: 'dirt', label: '泥土地' },
  { id: 'grass', label: '草地' },
  { id: 'water', label: '浅水域' }
];
