import { MapMode } from './types';

export interface CatalogItem {
  id: string;
  name: string;
  category: string;
  mode: MapMode | 'both';
  w: number;
  h: number;
  defaultLabel?: string;
  defaultBadge?: string;
  syncPin?: boolean;
  pinKind?: 'prop' | 'clue' | 'loc';
}

export const CATALOG: CatalogItem[] = [
  // ---- 室内：起居家具 ----
  { id: 'bed_double', name: '双人床', category: '起居家具', mode: 'indoor', w: 86, h: 116 },
  { id: 'bed_single', name: '单人床', category: '起居家具', mode: 'indoor', w: 66, h: 112 },
  { id: 'sofa', name: '三人沙发', category: '起居家具', mode: 'indoor', w: 120, h: 64 },
  { id: 'armchair', name: '单人扶手椅', category: '起居家具', mode: 'indoor', w: 54, h: 66 },
  { id: 'table_rect', name: '长餐桌', category: '起居家具', mode: 'indoor', w: 130, h: 78 },
  { id: 'table_round', name: '圆桌', category: '起居家具', mode: 'indoor', w: 76, h: 76 },
  { id: 'desk', name: '书桌', category: '起居家具', mode: 'indoor', w: 106, h: 66 },
  { id: 'chair', name: '木椅', category: '起居家具', mode: 'indoor', w: 34, h: 54 },
  { id: 'bookshelf', name: '书架', category: '起居家具', mode: 'indoor', w: 96, h: 64 },
  { id: 'cabinet', name: '立柜 / 衣柜', category: '起居家具', mode: 'indoor', w: 92, h: 52 },
  { id: 'piano', name: '三角钢琴', category: '起居家具', mode: 'indoor', w: 96, h: 112 },
  { id: 'fireplace', name: '壁炉', category: '起居家具', mode: 'indoor', w: 96, h: 70 },
  { id: 'rug', name: '花纹地毯', category: '起居家具', mode: 'indoor', w: 122, h: 180 },
  { id: 'bathtub', name: '浴缸', category: '起居家具', mode: 'indoor', w: 48, h: 94 },
  { id: 'toilet', name: '坐便器', category: '起居家具', mode: 'indoor', w: 34, h: 54 },
  { id: 'sink', name: '洗手台 / 厨台', category: '起居家具', mode: 'indoor', w: 82, h: 46 },
  { id: 'stove', name: '炉灶', category: '起居家具', mode: 'indoor', w: 66, h: 58 },

  // ---- 室内：建筑与通道 ----
  { id: 'stairs_straight', name: '直楼梯', category: '建筑构件', mode: 'indoor', w: 92, h: 100, defaultLabel: '楼梯' },
  { id: 'stairs_spiral', name: '旋转楼梯', category: '建筑构件', mode: 'indoor', w: 92, h: 92, defaultLabel: '旋梯' },
  { id: 'pillar', name: '石柱', category: '建筑构件', mode: 'indoor', w: 40, h: 40 },
  { id: 'pillar_sq', name: '方柱', category: '建筑构件', mode: 'indoor', w: 42, h: 42 },
  { id: 'trapdoor', name: '地窖暗门', category: '建筑构件', mode: 'indoor', w: 62, h: 62, defaultLabel: '暗门', syncPin: true, pinKind: 'prop' },
  { id: 'jail_bars', name: '铁栅栏', category: '建筑构件', mode: 'indoor', w: 118, h: 30 },
  { id: 'statue', name: '雕像底座', category: '建筑构件', mode: 'indoor', w: 64, h: 54 },

  // ---- 室内：仪式、医院与调查 ----
  { id: 'altar', name: '石祭坛', category: '仪式与特殊', mode: 'indoor', w: 114, h: 70, defaultLabel: '祭坛' },
  { id: 'pew', name: '教堂长椅', category: '仪式与特殊', mode: 'indoor', w: 122, h: 54 },
  { id: 'coffin', name: '石棺 / 棺木', category: '仪式与特殊', mode: 'indoor', w: 60, h: 98, defaultLabel: '棺木' },
  { id: 'pentagram', name: '神秘法阵', category: '仪式与特殊', mode: 'indoor', w: 124, h: 124, defaultLabel: '法阵', syncPin: true, pinKind: 'prop' },
  { id: 'hospital_bed', name: '病床 / 手术台', category: '仪式与特殊', mode: 'indoor', w: 64, h: 110 },
  { id: 'lab_bench', name: '实验操作台', category: '仪式与特殊', mode: 'indoor', w: 114, h: 74 },
  { id: 'crate', name: '木箱', category: '仪式与特殊', mode: 'indoor', w: 48, h: 48 },
  { id: 'barrel', name: '木桶', category: '仪式与特殊', mode: 'indoor', w: 42, h: 42 },
  { id: 'chest', name: '旧宝箱', category: '仪式与特殊', mode: 'indoor', w: 62, h: 48 },
  { id: 'safe', name: '保险柜', category: '仪式与特殊', mode: 'indoor', w: 48, h: 54, defaultLabel: '保险柜', syncPin: true, pinKind: 'prop' },

  // ---- 室内与室外通用：野外与线索 ----
  { id: 'tree', name: '树木', category: '室外与杂物', mode: 'both', w: 86, h: 84 },
  { id: 'bush', name: '灌木丛', category: '室外与杂物', mode: 'both', w: 56, h: 54 },
  { id: 'gravestone', name: '墓碑', category: '室外与杂物', mode: 'both', w: 34, h: 56 },
  { id: 'well', name: '古井', category: '室外与杂物', mode: 'both', w: 62, h: 56 },
  { id: 'lamppost', name: '煤气路灯', category: '室外与杂物', mode: 'both', w: 30, h: 27 },
  { id: 'car_1920', name: '1920s 复古轿车', category: '室外与杂物', mode: 'both', w: 60, h: 118 },
  { id: 'boat', name: '木船 / 渔船', category: '室外与杂物', mode: 'both', w: 58, h: 118 },
  { id: 'bloodstain', name: '血迹', category: '线索与标记', mode: 'both', w: 58, h: 52, defaultLabel: '血迹', syncPin: true, pinKind: 'prop' },
  { id: 'clue_pin', name: '线索点位', category: '线索与标记', mode: 'both', w: 42, h: 41, defaultLabel: '关键线索', defaultBadge: '?', syncPin: true, pinKind: 'clue' },
  { id: 'warn_pin', name: '危险 / 陷阱', category: '线索与标记', mode: 'both', w: 42, h: 42, defaultLabel: '危险', syncPin: true, pinKind: 'prop' },
  { id: 'body_outline', name: '倒卧轮廓', category: '线索与标记', mode: 'indoor', w: 76, h: 76, defaultLabel: '遗体', syncPin: true, pinKind: 'prop' },

  // ---- 大地图专属：城镇地标与节点 ----
  { id: 'ow_corbitt', name: '红瓦老宅建筑群', category: '大地图建筑', mode: 'overworld', w: 226, h: 200, defaultLabel: '老房子', syncPin: true, pinKind: 'loc' },
  { id: 'ow_church', name: '礼拜堂 / 教堂', category: '大地图建筑', mode: 'overworld', w: 148, h: 146, defaultLabel: '沉思礼拜堂', syncPin: true, pinKind: 'loc' },
  { id: 'ow_manor', name: '灰瓦维多利亚大宅', category: '大地图建筑', mode: 'overworld', w: 148, h: 134, defaultLabel: '大宅', syncPin: true, pinKind: 'loc' },
  { id: 'ow_police', name: '高等法院 / 警察局', category: '大地图建筑', mode: 'overworld', w: 164, h: 130, defaultLabel: '中央警察局', syncPin: true, pinKind: 'loc' },
  { id: 'ow_library', name: '中央图书馆', category: '大地图建筑', mode: 'overworld', w: 164, h: 128, defaultLabel: '中央图书馆', syncPin: true, pinKind: 'loc' },
  { id: 'ow_hospital', name: '疗养院 / 医院', category: '大地图建筑', mode: 'overworld', w: 124, h: 124, defaultLabel: '疗养院', syncPin: true, pinKind: 'loc' },
  { id: 'ow_cafe', name: '红瓦长屋 / 咖啡馆', category: '大地图建筑', mode: 'overworld', w: 74, h: 124, defaultLabel: '咖啡馆', syncPin: true, pinKind: 'loc' },
  { id: 'ow_block', name: '报社 / 街区民宅', category: '大地图建筑', mode: 'overworld', w: 96, h: 96, defaultLabel: '报社', syncPin: true, pinKind: 'loc' },
  { id: 'ow_station', name: '火车站', category: '大地图建筑', mode: 'overworld', w: 168, h: 91, defaultLabel: '火车站', syncPin: true, pinKind: 'loc' },
  { id: 'ow_lighthouse', name: '灯塔 / 港口', category: '大地图建筑', mode: 'overworld', w: 118, h: 98, defaultLabel: '灯塔', syncPin: true, pinKind: 'loc' },
  { id: 'ow_tree_flower', name: '开花黄灌木', category: '大地图景观', mode: 'overworld', w: 68, h: 68 },
  { id: 'ow_rock', name: '散落岩石', category: '大地图景观', mode: 'overworld', w: 34, h: 32 },
  { id: 'ow_fountain', name: '喷泉水池', category: '大地图景观', mode: 'overworld', w: 74, h: 74 },
  { id: 'poi_node', name: '调查地点节点', category: '大地图景观', mode: 'overworld', w: 48, h: 48, defaultLabel: '调查点', defaultBadge: '01', syncPin: true, pinKind: 'loc' },
  { id: 'ow_harbor', name: '木质码头', category: '大地图景观', mode: 'overworld', w: 148, h: 74 },
  { id: 'ow_mountain', name: '山岭 / 丘陵', category: '大地图景观', mode: 'overworld', w: 142, h: 130 },
  { id: 'ow_bridge', name: '石拱桥', category: '大地图景观', mode: 'overworld', w: 120, h: 64 }
];

export function getCatalogForMode(mode: MapMode): CatalogItem[] {
  return CATALOG.filter((item) => item.mode === mode || item.mode === 'both');
}

export function getCatalogItem(id?: string): CatalogItem | undefined {
  if (!id) return undefined;
  return CATALOG.find((c) => c.id === id);
}
