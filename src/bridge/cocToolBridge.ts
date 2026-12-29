import { MapFloor, MapProject } from '../model/types';

export interface CocToolRoom {
  room: string;
  players: number;
  hasPassword: boolean;
}

export interface CocToolLocation {
  id: string;
  name: string;
  parent: string | null;
  revealed: boolean;
  hasMap: boolean;
}

export interface SyncablePin {
  id: string;
  kind: 'prop' | 'clue' | 'loc';
  x: number;
  y: number;
  label: string;
  icon: string;
  status: string;
  color: string;
  hidden: boolean;
  kpNote: string;
  secretGroup?: string;
}

export interface SecretAreaPayload {
  id: string;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
  data: string;
}

export interface ChildLocationPayload {
  id: string;
  name: string;
  desc: string;
  revealed: boolean;
  x: number;
  y: number;
  secretGroup?: string;
}

export interface BatchFloorPayload {
  floorId: string;
  floorName: string;
  name: string;
  w: number;
  h: number;
  data: string;
  pins: SyncablePin[];
  secretAreas: SecretAreaPayload[];
  isActive?: boolean;
}

/** Extracts named overworld buildings/landmarks for reverse-syncing into COC Tool's location tree */
export function extractOverworldLandmarks(project: MapProject, floor: MapFloor): ChildLocationPayload[] {
  const out: ChildLocationPayload[] = [];
  const seenNames = new Set<string>();
  const W = Math.max(1, project.width);
  const H = Math.max(1, project.height);
  const norm = (x: number, y: number) => ({
    x: Math.max(0, Math.min(1, Math.round((x / W) * 10000) / 10000)),
    y: Math.max(0, Math.min(1, Math.round((y / H) * 10000) / 10000))
  });

  const skipSymbols = new Set([
    'tree', 'bush', 'ow_tree_flower', 'ow_rock', 'clue_pin', 'warn_pin', 'bloodstain', 'body_outline'
  ]);

  for (const obj of floor.objects) {
    const name = (obj.label || '').trim();
    if (!name || seenNames.has(name)) continue;
    if (obj.symbolId && skipSymbols.has(obj.symbolId)) continue;
    seenNames.add(name);
    const pt = norm(obj.x, obj.y);
    const sg = (obj.secretGroup || '').trim();
    out.push({
      id: `cm_loc_${obj.id}`,
      name: name.slice(0, 60),
      desc: (obj.kpNote || '').slice(0, 200),
      revealed: !sg,
      x: pt.x,
      y: pt.y,
      secretGroup: sg || undefined
    });
  }
  return out;
}

export function extractSyncablePins(project: MapProject, floor: MapFloor): SyncablePin[] {
  const pins: SyncablePin[] = [];
  const W = Math.max(1, project.width);
  const H = Math.max(1, project.height);
  const norm = (x: number, y: number) => ({
    x: Math.max(0, Math.min(1, Math.round((x / W) * 10000) / 10000)),
    y: Math.max(0, Math.min(1, Math.round((y / H) * 10000) / 10000))
  });

  // 1. Doors (locked / open / secret)
  for (const op of floor.openings) {
    if (op.kind === 'window' || op.kind === 'arch') continue;
    const pt = norm(op.x, op.y);
    if (op.kind === 'door_locked') {
      pins.push({
        id: `cm_op_${op.id}`,
        kind: 'prop',
        x: pt.x,
        y: pt.y,
        label: op.label || '上锁的门',
        icon: '🔒',
        status: '上锁',
        color: '#d67a5c',
        hidden: false,
        kpNote: op.kpNote || ''
      });
    } else if (op.kind === 'door_secret') {
      pins.push({
        id: `cm_op_${op.id}`,
        kind: 'prop',
        x: pt.x,
        y: pt.y,
        label: op.label || '暗门',
        icon: '🔒',
        status: '隐藏',
        color: '#b182e8',
        hidden: true,
        kpNote: op.kpNote || '未发现的暗门'
      });
    } else {
      pins.push({
        id: `cm_op_${op.id}`,
        kind: 'prop',
        x: pt.x,
        y: pt.y,
        label: op.label || '门',
        icon: '🚪',
        status: '已开',
        color: '#7cc97e',
        hidden: !!(op.secretGroup && op.secretGroup.trim()),
        kpNote: op.kpNote || '',
        secretGroup: (op.secretGroup || '').trim() || undefined
      });
    }
  }

  // 2. Syncable lights
  for (const lt of floor.lights) {
    if (!lt.syncPin) continue;
    const pt = norm(lt.x, lt.y);
    const sg = (lt.secretGroup || '').trim();
    pins.push({
      id: `cm_lt_${lt.id}`,
      kind: 'prop',
      x: pt.x,
      y: pt.y,
      label: lt.label || '照明',
      icon: '🕯️',
      status: '亮着',
      color: '#ebd078',
      hidden: !!sg,
      kpNote: '',
      secretGroup: sg || undefined
    });
  }

  // 3. Syncable objects (clues, traps, overworld POIs, bloodstains, safes...)
  for (const obj of floor.objects) {
    if (!obj.syncPin) continue;
    const pt = norm(obj.x, obj.y);
    const sg = (obj.secretGroup || '').trim();
    const icon =
      obj.symbolId === 'bloodstain' ? '🩸'
      : obj.symbolId === 'warn_pin' ? '⚠️'
      : obj.symbolId === 'body_outline' ? '💀'
      : obj.symbolId === 'pentagram' ? '🔮'
      : obj.pinKind === 'clue' ? '🔎'
      : obj.pinKind === 'loc' ? '📍'
      : '📦';
    pins.push({
      id: `cm_ob_${obj.id}`,
      kind: obj.pinKind === 'clue' ? 'prop' : obj.pinKind === 'loc' ? 'prop' : 'prop',
      x: pt.x,
      y: pt.y,
      label: obj.label || '标记点',
      icon,
      status: obj.badge ? `#${obj.badge}` : '',
      color: obj.pinKind === 'clue' ? '#a88ff0' : '#c8a24b',
      hidden: !!sg,
      kpNote: obj.kpNote || '',
      secretGroup: sg || undefined
    });
  }

  return pins;
}

export async function fetchCocToolRooms(baseUrl: string): Promise<CocToolRoom[]> {
  const url = `${baseUrl.replace(/\/+$/, '')}/rooms`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || '无法读取房间列表');
  return data.rooms || [];
}

export async function fetchCocToolLocations(
  baseUrl: string,
  room: string
): Promise<{ supported: boolean; title: string; locations: CocToolLocation[] }> {
  const url = `${baseUrl.replace(/\/+$/, '')}/map-bridge/locations?room=${encodeURIComponent(room)}`;
  const res = await fetch(url);
  if (res.status === 404) {
    return { supported: false, title: '', locations: [] };
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  if (!data.ok) throw new Error(data.error || '读取地点树失败');
  return {
    supported: true,
    title: data.title || '',
    locations: data.locations || []
  };
}

export async function pushMapToCocTool(params: {
  baseUrl: string;
  room: string;
  locId: string;
  name: string;
  w: number;
  h: number;
  dataUrl?: string;
  pins?: SyncablePin[];
  replacePins?: boolean;
  secretAreas?: SecretAreaPayload[];
  childLocations?: ChildLocationPayload[];
  batchFloors?: BatchFloorPayload[];
}): Promise<{ ok: boolean; room: string; seq: number }> {
  const url = `${params.baseUrl.replace(/\/+$/, '')}/map-push`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      room: params.room,
      locId: params.locId,
      name: params.name,
      w: params.w,
      h: params.h,
      data: params.dataUrl || '',
      pins: params.pins || [],
      replacePins: !!params.replacePins,
      secretAreas: params.secretAreas || [],
      childLocations: params.childLocations || [],
      batchFloors: params.batchFloors || []
    })
  });
  const data = await res.json();
  if (!res.ok || !data.ok) {
    throw new Error(data.error || `推送失败 (HTTP ${res.status})`);
  }
  return data;
}
