import { defaultLayers, MapFloor, MapProject, uid } from './types';

export function createEmptyFloor(name: string, level: number): MapFloor {
  return {
    id: uid('fl'),
    name,
    level,
    underlay: null,
    rooms: [],
    walls: [],
    openings: [],
    objects: [],
    paths: [],
    zones: [],
    lights: [],
    labels: [],
    layers: defaultLayers()
  };
}

export function createBlankProject(mode: 'indoor' | 'overworld', name?: string): MapProject {
  const floor = createEmptyFloor(mode === 'indoor' ? '1F 一层' : '主区域图', 1);
  return {
    version: 2,
    id: uid('prj'),
    name: name || (mode === 'indoor' ? '未命名室内平面图' : '未命名绿野城镇大地图'),
    mode,
    theme: mode === 'indoor' ? 'eldritch' : 'meadow',
    width: 1600,
    height: 1000,
    gridSize: 40,
    showGrid: mode === 'indoor',
    snap: mode === 'indoor',
    showLabels: true,
    showCompass: mode === 'overworld',
    scaleText: mode === 'indoor' ? '1 格 = 1.5 米' : '城镇街区大地图',
    onionSkin: false,
    lighting: {
      enabled: mode === 'indoor',
      ambientDarkness: mode === 'indoor' ? 0.32 : 0,
      vignette: mode === 'indoor' ? 0.28 : 0.16,
      shadowStrength: 0.55
    },
    floors: [floor],
    activeFloorId: floor.id,
    updatedAt: Date.now()
  };
}

export function createSampleProjects(): MapProject[] {
  // Sample 1: Multi-floor Arkham Manor (1F + B1)
  const f1Id = 'fl_manor_1f';
  const b1Id = 'fl_manor_b1';

  const manor1F: MapFloor = {
    id: f1Id,
    name: '1F 一层大厅',
    level: 1,
    underlay: null,
    rooms: [
      { id: 'r_foyer', x: 560, y: 520, w: 480, h: 320, material: 'parquet', label: '门厅' },
      { id: 'r_parlor', x: 160, y: 200, w: 400, h: 640, material: 'wood', label: '会客厅' },
      { id: 'r_study', x: 560, y: 160, w: 480, h: 360, material: 'carpet', label: '主人书房' },
      { id: 'r_dining', x: 1040, y: 200, w: 400, h: 640, material: 'stone', label: '宴会厅与偏廊' },
      { id: 'r_secret_vault', x: 1040, y: 80, w: 240, h: 120, material: 'stone', label: '书柜后密室', secretGroup: '书柜后密室' }
    ],
    walls: [
      // Outer shell
      { id: 'w1', x1: 160, y1: 200, x2: 560, y2: 200, thickness: 14, style: 'hatched' },
      { id: 'w2', x1: 560, y1: 160, x2: 1040, y2: 160, thickness: 14, style: 'hatched' },
      { id: 'w3', x1: 1040, y1: 200, x2: 1440, y2: 200, thickness: 14, style: 'hatched' },
      { id: 'w4', x1: 1440, y1: 200, x2: 1440, y2: 840, thickness: 14, style: 'hatched' },
      { id: 'w5', x1: 160, y1: 840, x2: 1440, y2: 840, thickness: 14, style: 'hatched' },
      { id: 'w6', x1: 160, y1: 200, x2: 160, y2: 840, thickness: 14, style: 'hatched' },
      // Interior partitions
      { id: 'w7', x1: 560, y1: 160, x2: 560, y2: 840, thickness: 12, style: 'solid' },
      { id: 'w8', x1: 1040, y1: 160, x2: 1040, y2: 840, thickness: 12, style: 'solid' },
      { id: 'w9', x1: 560, y1: 520, x2: 1040, y2: 520, thickness: 12, style: 'solid' },
      // Secret vault perimeter walls (hidden until revealed)
      { id: 'ws1', x1: 1040, y1: 80, x2: 1280, y2: 80, thickness: 14, style: 'hatched', secretGroup: '书柜后密室' },
      { id: 'ws2', x1: 1280, y1: 80, x2: 1280, y2: 200, thickness: 14, style: 'hatched', secretGroup: '书柜后密室' },
      { id: 'ws3', x1: 1040, y1: 80, x2: 1040, y2: 200, thickness: 14, style: 'hatched', secretGroup: '书柜后密室' }
    ],
    openings: [
      { id: 'op_main', kind: 'door_double', x: 800, y: 840, angle: 0, width: 88, flip: false, label: '正门' },
      { id: 'op_study', kind: 'door_locked', x: 800, y: 520, angle: 0, width: 54, flip: false, label: '书房门（铜锁）', kpNote: '开锁检定困难，钥匙在管家身上' },
      { id: 'op_parlor', kind: 'arch', x: 560, y: 680, angle: Math.PI / 2, width: 76, flip: false, label: '拱门' },
      { id: 'op_dining', kind: 'door', x: 1040, y: 680, angle: Math.PI / 2, width: 54, flip: false, label: '偏廊门' },
      { id: 'op_secret', kind: 'door_secret', x: 1040, y: 340, angle: Math.PI / 2, width: 48, flip: false, label: '书柜暗门', kpNote: '侦查成功可发现书架后的拉环' },
      { id: 'op_win1', kind: 'window', x: 360, y: 200, angle: 0, width: 96, flip: false },
      { id: 'op_win2', kind: 'window', x: 800, y: 160, angle: 0, width: 112, flip: false },
      { id: 'op_win3', kind: 'window', x: 1240, y: 200, angle: 0, width: 96, flip: false },
      { id: 'op_win4', kind: 'window', x: 160, y: 520, angle: Math.PI / 2, width: 104, flip: false }
    ],
    objects: [
      { id: 'ob_rug', kind: 'symbol', symbolId: 'rug', x: 360, y: 520, w: 190, h: 250, rotation: 0, opacity: 0.9 },
      { id: 'ob_fp', kind: 'symbol', symbolId: 'fireplace', x: 196, y: 340, w: 96, h: 68, rotation: 90, opacity: 1, label: '壁炉' },
      { id: 'ob_sofa', kind: 'symbol', symbolId: 'sofa', x: 360, y: 420, w: 124, h: 66, rotation: 180, opacity: 1 },
      { id: 'ob_t1', kind: 'symbol', symbolId: 'table_round', x: 360, y: 520, w: 72, h: 72, rotation: 0, opacity: 1 },
      { id: 'ob_ac1', kind: 'symbol', symbolId: 'armchair', x: 260, y: 520, w: 54, h: 66, rotation: 90, opacity: 1 },
      { id: 'ob_ac2', kind: 'symbol', symbolId: 'armchair', x: 460, y: 520, w: 54, h: 66, rotation: 270, opacity: 1 },
      { id: 'ob_piano', kind: 'symbol', symbolId: 'piano', x: 320, y: 740, w: 96, h: 112, rotation: 15, opacity: 1, label: '旧钢琴' },
      { id: 'ob_desk', kind: 'symbol', symbolId: 'desk', x: 800, y: 310, w: 112, h: 68, rotation: 0, opacity: 1, label: '红木书桌' },
      { id: 'ob_ch', kind: 'symbol', symbolId: 'chair', x: 800, y: 248, w: 34, h: 52, rotation: 180, opacity: 1 },
      { id: 'ob_bs1', kind: 'symbol', symbolId: 'bookshelf', x: 640, y: 196, w: 96, h: 62, rotation: 0, opacity: 1 },
      { id: 'ob_bs2', kind: 'symbol', symbolId: 'bookshelf', x: 960, y: 196, w: 96, h: 62, rotation: 0, opacity: 1 },
      { id: 'ob_bs3', kind: 'symbol', symbolId: 'bookshelf', x: 1004, y: 340, w: 96, h: 62, rotation: 90, opacity: 1, label: '异常书架' },
      { id: 'ob_safe', kind: 'symbol', symbolId: 'safe', x: 604, y: 472, w: 48, h: 54, rotation: 0, opacity: 1, label: '铁保险柜', syncPin: true, pinKind: 'prop' },
      { id: 'ob_dining', kind: 'symbol', symbolId: 'table_rect', x: 1240, y: 520, w: 174, h: 104, rotation: 90, opacity: 1, label: '宴会桌' },
      { id: 'ob_stairs', kind: 'symbol', symbolId: 'stairs_straight', x: 1360, y: 740, w: 92, h: 100, rotation: 0, opacity: 1, label: '下楼石梯' },
      { id: 'ob_clue', kind: 'symbol', symbolId: 'clue_pin', x: 842, y: 318, w: 34, h: 34, rotation: 0, opacity: 1, label: '沾血日记', badge: '1', syncPin: true, pinKind: 'clue' },
      { id: 'ob_sec_chest', kind: 'symbol', symbolId: 'chest', x: 1120, y: 136, w: 62, h: 42, rotation: 0, opacity: 1, label: '禁忌典籍箱', secretGroup: '书柜后密室', syncPin: true, pinKind: 'clue' },
      { id: 'ob_sec_altar', kind: 'symbol', symbolId: 'pentagram', x: 1216, y: 140, w: 72, h: 72, rotation: 0, opacity: 0.95, secretGroup: '书柜后密室' }
    ],
    paths: [],
    zones: [],
    lights: [
      { id: 'l1', x: 240, y: 340, radius: 260, color: '#ffae4b', intensity: 0.72, label: '壁炉火光', syncPin: true },
      { id: 'l2', x: 800, y: 310, radius: 220, color: '#ffd27d', intensity: 0.65, label: '书桌台灯', syncPin: true },
      { id: 'l3', x: 800, y: 690, radius: 250, color: '#f3cb78', intensity: 0.55, label: '门厅吊灯', syncPin: true },
      { id: 'l4', x: 1240, y: 520, radius: 230, color: '#e8c488', intensity: 0.45, label: '烛台' }
    ],
    labels: [
      { id: 'lb1', x: 360, y: 248, text: '会客厅', fontSize: 18, style: 'room' },
      { id: 'lb2', x: 800, y: 452, text: '主人书房', fontSize: 18, style: 'room' },
      { id: 'lb3', x: 800, y: 620, text: '一层门厅', fontSize: 18, style: 'room' },
      { id: 'lb4', x: 1240, y: 252, text: '宴会厅', fontSize: 18, style: 'room' },
      { id: 'lb_sec', x: 1160, y: 104, text: '隐藏密室', fontSize: 14, style: 'room', secretGroup: '书柜后密室' },
      { id: 'lb_title', x: 800, y: 80, text: '阿卡姆·柯比特老宅（1F）', fontSize: 26, style: 'banner' }
    ],
    layers: defaultLayers()
  };

  const manorB1: MapFloor = {
    id: b1Id,
    name: 'B1 地下密室',
    level: -1,
    underlay: null,
    rooms: [
      { id: 'rb_cellar', x: 1040, y: 520, w: 400, h: 320, material: 'dirt', label: '酒窖' },
      { id: 'rb_ritual', x: 480, y: 320, w: 560, h: 440, material: 'stone', label: '仪式石厅' }
    ],
    walls: [
      { id: 'wb1', x1: 480, y1: 320, x2: 1040, y2: 320, thickness: 18, style: 'hatched' },
      { id: 'wb2', x1: 480, y1: 320, x2: 480, y2: 760, thickness: 18, style: 'hatched' },
      { id: 'wb3', x1: 480, y1: 760, x2: 1040, y2: 760, thickness: 18, style: 'hatched' },
      { id: 'wb4', x1: 1040, y1: 320, x2: 1040, y2: 840, thickness: 16, style: 'hatched' },
      { id: 'wb5', x1: 1040, y1: 520, x2: 1440, y2: 520, thickness: 16, style: 'hatched' },
      { id: 'wb6', x1: 1440, y1: 520, x2: 1440, y2: 840, thickness: 16, style: 'hatched' },
      { id: 'wb7', x1: 1040, y1: 840, x2: 1440, y2: 840, thickness: 16, style: 'hatched' }
    ],
    openings: [
      { id: 'opb_1', kind: 'door_locked', x: 1040, y: 640, angle: Math.PI / 2, width: 58, flip: false, label: '铁门' }
    ],
    objects: [
      { id: 'obb_st', kind: 'symbol', symbolId: 'stairs_straight', x: 1360, y: 740, w: 72, h: 128, rotation: 0, opacity: 1, label: '通往 1F' },
      { id: 'obb_b1', kind: 'symbol', symbolId: 'barrel', x: 1120, y: 580, w: 40, h: 40, rotation: 0, opacity: 1 },
      { id: 'obb_b2', kind: 'symbol', symbolId: 'barrel', x: 1170, y: 580, w: 40, h: 40, rotation: 0, opacity: 1 },
      { id: 'obb_c1', kind: 'symbol', symbolId: 'crate', x: 1120, y: 780, w: 48, h: 48, rotation: 10, opacity: 1 },
      { id: 'obb_alt', kind: 'symbol', symbolId: 'altar', x: 560, y: 540, w: 120, h: 56, rotation: 90, opacity: 1, label: '黑曜石祭坛' },
      { id: 'obb_pent', kind: 'symbol', symbolId: 'pentagram', x: 780, y: 540, w: 170, h: 170, rotation: 0, opacity: 0.95, label: '召唤阵', syncPin: true, pinKind: 'prop' },
      { id: 'obb_p1', kind: 'symbol', symbolId: 'pillar', x: 640, y: 400, w: 36, h: 36, rotation: 0, opacity: 1 },
      { id: 'obb_p2', kind: 'symbol', symbolId: 'pillar', x: 640, y: 680, w: 36, h: 36, rotation: 0, opacity: 1 },
      { id: 'obb_p3', kind: 'symbol', symbolId: 'pillar', x: 920, y: 400, w: 36, h: 36, rotation: 0, opacity: 1 },
      { id: 'obb_p4', kind: 'symbol', symbolId: 'pillar', x: 920, y: 680, w: 36, h: 36, rotation: 0, opacity: 1 },
      { id: 'obb_bl', kind: 'symbol', symbolId: 'bloodstain', x: 760, y: 540, w: 64, h: 52, rotation: 25, opacity: 0.9, syncPin: true, pinKind: 'prop' }
    ],
    paths: [],
    zones: [],
    lights: [
      { id: 'lb_1', x: 780, y: 540, radius: 260, color: '#9c68e8', intensity: 0.65, label: '幽光法阵' },
      { id: 'lb_2', x: 1320, y: 720, radius: 210, color: '#ffbb66', intensity: 0.55, label: '地下提灯', syncPin: true }
    ],
    labels: [
      { id: 'lbl_b1', x: 780, y: 372, text: '地下仪式石厅', fontSize: 18, style: 'room' },
      { id: 'lbl_b2', x: 1240, y: 560, text: '旧酒窖', fontSize: 16, style: 'room' },
      { id: 'lbl_b_t', x: 800, y: 120, text: '阿卡姆·柯比特老宅（B1 地下室）', fontSize: 26, style: 'banner' }
    ],
    layers: defaultLayers()
  };

  const indoorProject: MapProject = {
    version: 2,
    id: 'prj_sample_manor',
    name: '阿卡姆老宅 · 室内平面图',
    mode: 'indoor',
    theme: 'eldritch',
    width: 1600,
    height: 1000,
    gridSize: 40,
    showGrid: true,
    snap: true,
    showLabels: true,
    showCompass: false,
    scaleText: '1 格 = 1.5 米',
    onionSkin: false,
    lighting: {
      enabled: true,
      ambientDarkness: 0.34,
      vignette: 0.32,
      shadowStrength: 0.58
    },
    floors: [manor1F, manorB1],
    activeFloorId: f1Id,
    updatedAt: Date.now()
  };

  // Sample 2: Inkarnate-style Meadow Town Overworld Map (like The Haunting / Arkham Town!)
  const owFloorId = 'fl_arkham_town';
  const owFloor: MapFloor = {
    id: owFloorId,
    name: '波士顿 / 阿卡姆城镇图',
    level: 1,
    underlay: null,
    rooms: [],
    walls: [],
    openings: [],
    zones: [
      {
        id: 'z_pond',
        kind: 'water',
        points: [
          { x: 240, y: 120 }, { x: 310, y: 112 }, { x: 360, y: 156 },
          { x: 344, y: 224 }, { x: 274, y: 242 }, { x: 222, y: 196 }
        ],
        opacity: 0.92,
        smooth: true
      }
    ],
    paths: [
      // Main cobblestone avenue (T-junction + lower east boulevard)
      {
        id: 'p_main_ns',
        kind: 'road',
        points: [{ x: 820, y: 104 }, { x: 820, y: 710 }, { x: 1580, y: 710 }],
        width: 24
      },
      {
        id: 'p_main_w',
        kind: 'road',
        points: [{ x: 20, y: 450 }, { x: 820, y: 450 }],
        width: 24
      },
      // Stepping-stone footpaths leading to Corbitt's Old House
      {
        id: 'p_step1',
        kind: 'street',
        points: [{ x: 176, y: 468 }, { x: 172, y: 580 }, { x: 186, y: 705 }],
        width: 11
      },
      {
        id: 'p_step2',
        kind: 'street',
        points: [{ x: 356, y: 816 }, { x: 520, y: 780 }, { x: 642, y: 604 }, { x: 710, y: 486 }],
        width: 11,
        smooth: true
      },
      // Rocky creek in lower-right
      {
        id: 'p_creek',
        kind: 'river',
        points: [{ x: 1380, y: 760 }, { x: 1412, y: 862 }, { x: 1356, y: 944 }, { x: 1168, y: 985 }],
        width: 34,
        smooth: true
      }
    ],
    objects: [
      // Landmarks modeled after Image #1!
      { id: 'ow_chapel', kind: 'symbol', symbolId: 'ow_church', x: 820, y: 114, w: 158, h: 156, rotation: 0, opacity: 1, label: '沉思礼拜堂', syncPin: true, pinKind: 'loc' },
      { id: 'ow_mansion', kind: 'symbol', symbolId: 'ow_manor', x: 924, y: 252, w: 152, h: 138, rotation: 0, opacity: 1, label: '大宅', syncPin: true, pinKind: 'loc' },
      { id: 'ow_cafe', kind: 'symbol', symbolId: 'ow_cafe', x: 294, y: 364, w: 76, h: 128, rotation: 0, opacity: 1, label: '咖啡馆', syncPin: true, pinKind: 'loc' },
      { id: 'ow_press', kind: 'symbol', symbolId: 'ow_block', x: 626, y: 392, w: 96, h: 96, rotation: 0, opacity: 1, label: '环球报社', syncPin: true, pinKind: 'loc' },
      { id: 'ow_lib', kind: 'symbol', symbolId: 'ow_library', x: 926, y: 616, w: 168, h: 132, rotation: 0, opacity: 1, label: '中央图书馆', syncPin: true, pinKind: 'loc' },
      { id: 'ow_court', kind: 'symbol', symbolId: 'ow_police', x: 1272, y: 604, w: 172, h: 136, rotation: 0, opacity: 1, label: '高等法院 · 中央警察局', syncPin: true, pinKind: 'loc' },
      { id: 'ow_asylum', kind: 'symbol', symbolId: 'ow_hospital', x: 912, y: 790, w: 128, h: 128, rotation: 0, opacity: 1, label: '罗克斯伯里疗养院', syncPin: true, pinKind: 'loc' },
      { id: 'ow_corbitt', kind: 'symbol', symbolId: 'ow_corbitt', x: 204, y: 840, w: 256, h: 226, rotation: 0, opacity: 1, label: '科比特的老房子', syncPin: true, pinKind: 'loc' },
      { id: 'ow_arch', kind: 'symbol', symbolId: 'ow_cafe', x: 1526, y: 786, w: 72, h: 120, rotation: 0, opacity: 1, label: '档案馆', syncPin: true, pinKind: 'loc' },
      { id: 'ow_fnt', kind: 'symbol', symbolId: 'ow_fountain', x: 438, y: 924, w: 74, h: 74, rotation: 0, opacity: 1 },

      // Secret hidden location (invisible to PL until KP flips the switch!)
      { id: 'ow_sec_reef', kind: 'symbol', symbolId: 'poi_node', x: 1448, y: 210, w: 54, h: 54, rotation: 0, opacity: 1, label: '深潜者暗礁神殿', badge: 'S', secretGroup: '深潜者暗礁神殿', syncPin: true, pinKind: 'loc' },

      // Natural trees, golden-flowering bushes, rocks & streetlamps
      { id: 'tr1', kind: 'symbol', symbolId: 'tree', x: 378, y: 94, w: 72, h: 72, rotation: 15, opacity: 1 },
      { id: 'tr2', kind: 'symbol', symbolId: 'tree', x: 194, y: 212, w: 66, h: 66, rotation: 40, opacity: 1 },
      { id: 'tr3', kind: 'symbol', symbolId: 'tree', x: 472, y: 266, w: 64, h: 64, rotation: 85, opacity: 1 },
      { id: 'tr4', kind: 'symbol', symbolId: 'tree', x: 664, y: 218, w: 68, h: 68, rotation: 20, opacity: 1 },
      { id: 'tr5', kind: 'symbol', symbolId: 'tree', x: 1044, y: 106, w: 76, h: 76, rotation: 110, opacity: 1 },
      { id: 'tr6', kind: 'symbol', symbolId: 'tree', x: 1216, y: 174, w: 68, h: 68, rotation: 35, opacity: 1 },
      { id: 'tr7', kind: 'symbol', symbolId: 'tree', x: 1320, y: 314, w: 64, h: 64, rotation: 75, opacity: 1 },
      { id: 'tr8', kind: 'symbol', symbolId: 'tree', x: 1126, y: 402, w: 66, h: 66, rotation: 140, opacity: 1 },
      { id: 'tr9', kind: 'symbol', symbolId: 'tree', x: 230, y: 550, w: 70, h: 70, rotation: 10, opacity: 1 },
      { id: 'tr10', kind: 'symbol', symbolId: 'tree', x: 486, y: 626, w: 68, h: 68, rotation: 60, opacity: 1 },
      { id: 'tr11', kind: 'symbol', symbolId: 'tree', x: 416, y: 740, w: 76, h: 76, rotation: 95, opacity: 1 },
      { id: 'tr12', kind: 'symbol', symbolId: 'tree', x: 758, y: 882, w: 68, h: 68, rotation: 180, opacity: 1 },
      { id: 'fl1', kind: 'symbol', symbolId: 'ow_tree_flower', x: 966, y: 294, w: 64, h: 64, rotation: 0, opacity: 1 },
      { id: 'fl2', kind: 'symbol', symbolId: 'ow_tree_flower', x: 914, y: 376, w: 62, h: 62, rotation: 40, opacity: 1 },
      { id: 'fl3', kind: 'symbol', symbolId: 'ow_tree_flower', x: 1104, y: 598, w: 66, h: 66, rotation: 90, opacity: 1 },
      { id: 'fl4', kind: 'symbol', symbolId: 'ow_tree_flower', x: 356, y: 526, w: 64, h: 64, rotation: 25, opacity: 1 },
      { id: 'fl5', kind: 'symbol', symbolId: 'ow_tree_flower', x: 586, y: 822, w: 64, h: 64, rotation: 70, opacity: 1 },
      { id: 'fl6', kind: 'symbol', symbolId: 'ow_tree_flower', x: 640, y: 896, w: 62, h: 62, rotation: 120, opacity: 1 },
      { id: 'rk1', kind: 'symbol', symbolId: 'ow_rock', x: 124, y: 292, w: 28, h: 26, rotation: 0, opacity: 1 },
      { id: 'rk2', kind: 'symbol', symbolId: 'ow_rock', x: 540, y: 170, w: 30, h: 28, rotation: 35, opacity: 1 },
      { id: 'rk3', kind: 'symbol', symbolId: 'ow_rock', x: 760, y: 608, w: 26, h: 24, rotation: 70, opacity: 1 },
      { id: 'rk4', kind: 'symbol', symbolId: 'ow_rock', x: 1468, y: 368, w: 30, h: 26, rotation: 120, opacity: 1 },
      { id: 'lp1', kind: 'symbol', symbolId: 'lamppost', x: 196, y: 422, w: 22, h: 22, rotation: 0, opacity: 1 },
      { id: 'lp2', kind: 'symbol', symbolId: 'lamppost', x: 408, y: 422, w: 22, h: 22, rotation: 0, opacity: 1 },
      { id: 'lp3', kind: 'symbol', symbolId: 'lamppost', x: 504, y: 478, w: 22, h: 22, rotation: 0, opacity: 1 },
      { id: 'lp4', kind: 'symbol', symbolId: 'lamppost', x: 1126, y: 680, w: 22, h: 22, rotation: 0, opacity: 1 },
      { id: 'lp5', kind: 'symbol', symbolId: 'lamppost', x: 1424, y: 680, w: 22, h: 22, rotation: 0, opacity: 1 }
    ],
    lights: [],
    labels: [
      { id: 'ow_lb_st', x: 778, y: 716, text: '主街区', fontSize: 16, style: 'room' }
    ],
    layers: defaultLayers()
  };

  const overworldProject: MapProject = {
    version: 2,
    id: 'prj_sample_innsmouth',
    name: '鬼屋模组 · 绿野城镇大地图',
    mode: 'overworld',
    theme: 'meadow',
    width: 1600,
    height: 1000,
    gridSize: 60,
    showGrid: false,
    snap: false,
    showLabels: true,
    showCompass: true,
    scaleText: '',
    onionSkin: false,
    lighting: {
      enabled: false,
      ambientDarkness: 0,
      vignette: 0.14,
      shadowStrength: 0.48
    },
    floors: [owFloor],
    activeFloorId: owFloorId,
    updatedAt: Date.now() - 1000
  };

  return [overworldProject, indoorProject];
}
