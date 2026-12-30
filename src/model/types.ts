export type MapMode = 'indoor' | 'overworld';

export type MapThemeId =
  | 'parchment'
  | 'blueprint'
  | 'eldritch'
  | 'meadow'
  | 'autumn'
  | 'night_rain'
  | 'coastal'
  | 'snow'
  | 'desert';

export type FloorMaterial =
  | 'wood'
  | 'parquet'
  | 'stone'
  | 'tile'
  | 'carpet'
  | 'dirt'
  | 'cobble'
  | 'water'
  | 'grass';

export type OpeningKind =
  | 'door'
  | 'door_locked'
  | 'door_double'
  | 'door_secret'
  | 'window'
  | 'arch';

export type PathKind = 'road' | 'street' | 'dirt_road' | 'railway' | 'river' | 'route' | 'coast';

export type ZoneKind = 'water' | 'forest' | 'district' | 'cemetery' | 'highlight' | 'spoiler_mask' | 'snap_zone';

export type LayerKey = 'underlay' | 'zones' | 'rooms' | 'paths' | 'walls' | 'objects' | 'lights' | 'labels';

export interface LayerVisibility {
  underlay: boolean;
  zones: boolean;
  rooms: boolean;
  paths: boolean;
  walls: boolean;
  objects: boolean;
  lights: boolean;
  labels: boolean;
}

export interface UnderlayConfig {
  assetId: string;
  name: string;
  opacity: number; // 0..1
  scale: number;   // 0.2..4
  offsetX: number;
  offsetY: number;
  grayscale: boolean;
  darkness: number; // 0..0.85
}

export interface RoomRect {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  shape?: 'rect' | 'poly' | 'ellipse';
  points?: Array<{ x: number; y: number }>; // optional polygon vertices for L-shaped / irregular rooms
  material: FloorMaterial;
  tint?: string;
  label?: string;
  autoWalls?: boolean;
  secretGroup?: string;
  groupId?: string;
  locked?: boolean;
}

export interface WallSegment {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  curve?: { cx: number; cy: number }; // optional quadratic Bezier control point for curved/arc walls
  thickness: number;
  style: 'solid' | 'hatched' | 'dashed';
  secretGroup?: string;
  groupId?: string;
  locked?: boolean;
}

export interface WallOpening {
  id: string;
  kind: OpeningKind;
  x: number;
  y: number;
  angle: number; // radians
  width: number;
  flip: boolean;
  label?: string;
  kpNote?: string;
  secretGroup?: string;
  groupId?: string;
  locked?: boolean;
}

export interface MapObject {
  id: string;
  kind: 'symbol' | 'image';
  symbolId?: string;
  assetId?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number; // degrees
  flipX?: boolean;
  tint?: string;
  opacity: number;
  label?: string;
  badge?: string;   // e.g. "01", "A" for overworld POI or room index
  kpNote?: string;
  syncPin?: boolean; // whether to sync as interactive pin to COC Tool
  pinKind?: 'prop' | 'clue' | 'loc';
  secretGroup?: string;
  groupId?: string;
  locked?: boolean;
}

export interface MapPath {
  id: string;
  kind: PathKind;
  points: Array<{ x: number; y: number }>;
  width: number;
  color?: string;
  label?: string;
  dashed?: boolean;
  smooth?: boolean;
  secretGroup?: string;
  groupId?: string;
  locked?: boolean;
}

export interface MapZone {
  id: string;
  kind: ZoneKind;
  points: Array<{ x: number; y: number }>;
  color?: string;
  opacity: number;
  label?: string;
  smooth?: boolean;
  secretGroup?: string;
  groupId?: string;
  locked?: boolean;
}

export interface PointLight {
  id: string;
  x: number;
  y: number;
  radius: number;
  color: string;
  intensity: number; // 0..1
  label?: string;
  syncPin?: boolean;
  secretGroup?: string;
  groupId?: string;
  locked?: boolean;
}

export interface TextLabel {
  id: string;
  x: number;
  y: number;
  text: string;
  fontSize: number;
  color?: string;
  style: 'room' | 'banner' | 'note' | 'kp_secret';
  rotation?: number;
  secretGroup?: string;
  groupId?: string;
  locked?: boolean;
}

export interface LightingConfig {
  enabled: boolean;
  ambientDarkness: number; // 0..0.85
  vignette: number;        // 0..0.85
  shadowStrength: number;  // 0..1
}

export interface MapFloor {
  id: string;
  name: string;
  level: number; // e.g. -1 = B1, 1 = 1F, 2 = 2F
  underlay: UnderlayConfig | null;
  rooms: RoomRect[];
  walls: WallSegment[];
  openings: WallOpening[];
  objects: MapObject[];
  paths: MapPath[];
  zones: MapZone[];
  lights: PointLight[];
  labels: TextLabel[];
  layers: LayerVisibility;
}

export interface MapProject {
  version: 2;
  id: string;
  name: string;
  mode: MapMode;
  theme: MapThemeId;
  width: number;
  height: number;
  gridSize: number;
  showGrid: boolean;
  snap: boolean;
  showLabels: boolean;
  showCompass: boolean;
  scaleText: string; // e.g. "1格 = 1.5米" or "1cm = 200m"
  onionSkin: boolean;
  lighting: LightingConfig;
  floors: MapFloor[];
  activeFloorId: string;
  updatedAt: number;
}

export interface StoredAsset {
  id: string;
  name: string;
  kind: 'prop' | 'underlay';
  dataUrl: string;
  width: number;
  height: number;
  originalDataUrl?: string;
  originalWidth?: number;
  originalHeight?: number;
  createdAt: number;
}

export type ToolId =
  | 'select'
  | 'pan'
  | 'room'
  | 'wall'
  | 'opening'
  | 'object'
  | 'scatter'
  | 'path'
  | 'zone'
  | 'spoiler_mask'
  | 'light'
  | 'label'
  | 'measure';

export type EntityType = 'room' | 'wall' | 'opening' | 'object' | 'path' | 'zone' | 'light' | 'label';

export interface SelectionRef {
  type: EntityType;
  id: string;
}

export interface ExportBundle {
  __type: 'coc-map-project';
  __ver: 2;
  exportedAt: string;
  projects: MapProject[];
  assets: StoredAsset[];
}

export function defaultLayers(): LayerVisibility {
  return {
    underlay: true,
    zones: true,
    rooms: true,
    paths: true,
    walls: true,
    objects: true,
    lights: true,
    labels: true
  };
}

export function uid(prefix = 'm'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}
