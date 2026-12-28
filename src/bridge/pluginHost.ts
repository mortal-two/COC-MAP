import { getCatalogItem } from '../model/catalog';
import { defaultLayers, MapObject, MapPath, MapProject, MapThemeId, StoredAsset, uid } from '../model/types';

export interface PluginHostRoom {
  room: string;
  players: number;
  hasPassword: boolean;
}

export interface PluginHostInfo {
  ok: true;
  mode: 'plugin';
  hostId: string;
  hostName: string;
  hostVersion: string;
  pluginId: string;
  mountPath: string;
  port: number;
  rooms: PluginHostRoom[];
  vaultReady: boolean;
}

export interface HostScenarioLocation {
  id: string;
  name: string;
  parent: string | null;
  desc: string;
  revealed: boolean;
  hasMap: boolean;
}

export interface HostScenarioClue {
  id: string;
  title: string;
  revealed: boolean;
}

export interface HostScenarioData {
  ok: boolean;
  room: string;
  rooms: PluginHostRoom[];
  title: string;
  locations: HostScenarioLocation[];
  clues: HostScenarioClue[];
  npcs: Array<{ id: string; name: string; role: string }>;
}

let cachedPluginMode: boolean | null = null;

export function isPluginUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.protocol.startsWith('http') &&
    window.location.pathname.startsWith('/plugins/coc-map')
  );
}

export function isPluginHostActive(): boolean {
  return cachedPluginMode === true;
}

export async function detectPluginHost(): Promise<PluginHostInfo | null> {
  if (!isPluginUrl()) {
    cachedPluginMode = false;
    return null;
  }
  try {
    const res = await fetch('./api/host-info', { cache: 'no-store' });
    if (!res.ok) {
      cachedPluginMode = false;
      return null;
    }
    const data = (await res.json()) as PluginHostInfo;
    if (data && data.ok && data.mode === 'plugin') {
      cachedPluginMode = true;
      return data;
    }
  } catch {
    // fallback to standalone
  }
  cachedPluginMode = false;
  return null;
}

export async function fetchHostScenario(room?: string): Promise<HostScenarioData> {
  const qs = room ? `?room=${encodeURIComponent(room)}` : '';
  const res = await fetch(`./api/host-scenario${qs}`, { cache: 'no-store' });
  if (!res.ok) throw new Error(`读取团本失败 (HTTP ${res.status})`);
  return (await res.json()) as HostScenarioData;
}

export async function vaultLoadProjects(): Promise<MapProject[] | null> {
  if (!isPluginHostActive()) return null;
  try {
    const res = await fetch('./api/vault/projects', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.items) ? (data.items as MapProject[]) : null;
  } catch {
    return null;
  }
}

export async function vaultSaveProject(project: MapProject): Promise<void> {
  if (!isPluginHostActive()) return;
  try {
    await fetch(`./api/vault/projects/${encodeURIComponent(project.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(project)
    });
  } catch {
    // best-effort mirror
  }
}

export async function vaultDeleteProject(id: string): Promise<void> {
  if (!isPluginHostActive()) return;
  try {
    await fetch(`./api/vault/projects/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    // ignore
  }
}

export async function vaultLoadAssets(): Promise<StoredAsset[] | null> {
  if (!isPluginHostActive()) return null;
  try {
    const res = await fetch('./api/vault/assets', { cache: 'no-store' });
    if (!res.ok) return null;
    const data = await res.json();
    return Array.isArray(data?.items) ? (data.items as StoredAsset[]) : null;
  } catch {
    return null;
  }
}

export async function vaultSaveAsset(asset: StoredAsset): Promise<void> {
  if (!isPluginHostActive()) return;
  try {
    await fetch(`./api/vault/assets/${encodeURIComponent(asset.id)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(asset)
    });
  } catch {
    // best-effort mirror
  }
}

export async function vaultDeleteAsset(id: string): Promise<void> {
  if (!isPluginHostActive()) return;
  try {
    await fetch(`./api/vault/assets/${encodeURIComponent(id)}`, { method: 'DELETE' });
  } catch {
    // ignore
  }
}

/** Smartly maps Chinese/English CoC location names to matching 1920s hand-painted overworld sprites */
export function matchOverworldSymbolForLocation(name: string): string {
  const n = name.toLowerCase();
  if (/教堂|礼拜|修道院|神殿|祭坛|圣堂|church|chapel|abbey/.test(n)) return 'ow_church';
  if (/图书|档案|大学|学院|书店|书馆|library|archive|university/.test(n)) return 'ow_library';
  if (/医院|疗养|诊所|疯人院|病房|hospital|asylum|sanitarium|clinic/.test(n)) return 'ow_hospital';
  if (/警|法院|市政|监狱|巡捕|治安|police|court|jail|station/.test(n) && !/火车/.test(n)) return 'ow_police';
  if (/火车|车站|铁道|列车|train|rail/.test(n)) return 'ow_station';
  if (/灯塔|礁|海崖|lighthouse|reef/.test(n)) return 'ow_lighthouse';
  if (/码头|港口|渔村|渡口|船坞|harbor|dock|pier|port/.test(n)) return 'ow_harbor';
  if (/咖啡|酒馆|酒吧|餐馆|旅馆|旅店|饭店|茶馆|cafe|inn|tavern|hotel/.test(n)) return 'ow_cafe';
  if (/报社|街区|商铺|商店|公寓|民宅|街道|商业|news|block|shop|street/.test(n)) return 'ow_block';
  if (/老房|老宅|鬼屋|废宅|科比特|corbitt|old house/.test(n)) return 'ow_corbitt';
  if (/大宅|庄园|宅邸|别墅|公馆|豪宅|古堡|manor|mansion|estate/.test(n)) return 'ow_manor';
  if (/山|峰|崖|洞|森林|密林|荒野|mountain|hill|forest|cave/.test(n)) return 'ow_mountain';
  if (/墓|坟|陵|公墓|cemetery|grave/.test(n)) return 'gravestone';
  if (/桥|bridge/.test(n)) return 'ow_bridge';
  if (/喷泉|广场|公园|fountain|plaza|square/.test(n)) return 'ow_fountain';
  return 'poi_node';
}

export interface ScenarioDraftOptions {
  theme: MapThemeId;
  markUnrevealedAsSecret: boolean;
  addRoadsAndTrees: boolean;
  includeClues: boolean;
}

/** Generates a clean, editable Overworld Town Map directly from a live LAN-coc-tool scenario */
export function generateOverworldDraftFromScenario(
  scenario: HostScenarioData,
  opts: ScenarioDraftOptions
): MapProject {
  const width = 1680;
  const height = 1080;
  const objects: MapObject[] = [];
  const paths: MapPath[] = [];

  // Prefer top-level locations; if none exist, fall back to all locations
  const topLocs = scenario.locations.filter((l) => !l.parent);
  const chosenLocs = (topLocs.length ? topLocs : scenario.locations).slice(0, 18);

  const count = chosenLocs.length;
  const cols = count <= 4 ? Math.max(2, count) : count <= 9 ? 3 : count <= 12 ? 4 : 5;
  const rows = Math.max(1, Math.ceil(count / cols));
  const marginX = 250;
  const marginY = 200;
  const spanX = width - marginX * 2;
  const spanY = height - marginY * 2;
  const stepX = cols > 1 ? spanX / (cols - 1) : 0;
  const stepY = rows > 1 ? spanY / (rows - 1) : 0;

  const placedCoords: Array<{ x: number; y: number; revealed: boolean }> = [];

  chosenLocs.forEach((loc, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    // Slight deterministic organic stagger so the town looks natural rather than rigid Excel cells
    const jitterX = ((idx * 37) % 41) - 20;
    const jitterY = ((idx * 53) % 37) - 18;
    const x = Math.round((cols > 1 ? marginX + col * stepX : width / 2) + jitterX);
    const y = Math.round((rows > 1 ? marginY + row * stepY : height / 2) + jitterY);
    const symbolId = matchOverworldSymbolForLocation(loc.name);
    const cat = getCatalogItem(symbolId);

    const secretGroup = opts.markUnrevealedAsSecret && !loc.revealed ? loc.name : undefined;

    objects.push({
      id: uid('ob'),
      kind: 'symbol',
      symbolId,
      x,
      y,
      w: cat?.w || 96,
      h: cat?.h || 96,
      rotation: 0,
      opacity: 1,
      label: loc.name,
      badge: symbolId === 'poi_node' ? String(idx + 1).padStart(2, '0') : undefined,
      kpNote: loc.desc || undefined,
      secretGroup
    });

    placedCoords.push({ x, y, revealed: loc.revealed });
  });

  if (opts.addRoadsAndTrees) {
    // Lay a scenic main crossroad connecting revealed locations
    const midY = Math.round(height * 0.52);
    const midX = Math.round(width * 0.5);
    paths.push(
      {
        id: uid('pt'),
        kind: 'road',
        width: 30,
        smooth: true,
        points: [
          { x: 60, y: midY },
          { x: midX, y: midY - 12 },
          { x: width - 60, y: midY + 8 }
        ]
      },
      {
        id: uid('pt'),
        kind: 'road',
        width: 28,
        smooth: true,
        points: [
          { x: midX, y: 70 },
          { x: midX + 10, y: midY },
          { x: midX - 8, y: height - 70 }
        ]
      }
    );

    // Sprinkle trees & bushes around edges away from buildings
    const decorSeeds: Array<[number, number, string]> = [
      [110, 140, 'tree'],
      [175, 220, 'bush'],
      [1550, 150, 'tree'],
      [1490, 230, 'ow_tree_flower'],
      [130, 920, 'tree'],
      [210, 960, 'ow_rock'],
      [1540, 920, 'tree'],
      [1450, 950, 'bush'],
      [820, 120, 'ow_tree_flower'],
      [960, 960, 'tree']
    ];
    for (const [tx, ty, sid] of decorSeeds) {
      const tooClose = placedCoords.some((c) => Math.hypot(c.x - tx, c.y - ty) < 110);
      if (tooClose) continue;
      const cat = getCatalogItem(sid);
      objects.push({
        id: uid('ob'),
        kind: 'symbol',
        symbolId: sid,
        x: tx,
        y: ty,
        w: Math.round((cat?.w || 64) * 0.85),
        h: Math.round((cat?.h || 64) * 0.85),
        rotation: 0,
        opacity: 1
      });
    }
  }

  if (opts.includeClues && scenario.clues.length > 0) {
    const clues = scenario.clues.slice(0, 10);
    clues.forEach((clue, idx) => {
      const anchor = placedCoords[idx % Math.max(1, placedCoords.length)] || {
        x: 240 + idx * 110,
        y: height - 130,
        revealed: true
      };
      const angle = ((idx * 67) % 360) * (Math.PI / 180);
      const x = Math.max(80, Math.min(width - 80, Math.round(anchor.x + Math.cos(angle) * 76)));
      const y = Math.max(80, Math.min(height - 80, Math.round(anchor.y + Math.sin(angle) * 72)));
      objects.push({
        id: uid('ob'),
        kind: 'symbol',
        symbolId: 'clue_pin',
        x,
        y,
        w: 40,
        h: 40,
        rotation: 0,
        opacity: 1,
        label: clue.title,
        badge: '?',
        secretGroup: opts.markUnrevealedAsSecret && !clue.revealed ? `线索·${clue.title}` : undefined
      });
    });
  }

  return {
    version: 2,
    id: uid('prj'),
    name: `${scenario.title || scenario.room} · 城镇大地图`,
    mode: 'overworld',
    theme: opts.theme,
    width,
    height,
    gridSize: 40,
    showGrid: false,
    snap: false,
    showLabels: true,
    showCompass: true,
    scaleText: '1 格 ≈ 100 米',
    onionSkin: false,
    lighting: { enabled: false, ambientDarkness: 0, shadowStrength: 0.45, vignette: 0.2 },
    activeFloorId: 'fl_overworld',
    floors: [
      {
        id: 'fl_overworld',
        name: '区域全图',
        level: 0,
        underlay: null,
        layers: defaultLayers(),
        rooms: [],
        walls: [],
        openings: [],
        objects,
        paths,
        zones: [],
        lights: [],
        labels: []
      }
    ],
    updatedAt: Date.now()
  };
}
