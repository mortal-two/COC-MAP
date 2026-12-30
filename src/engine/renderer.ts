import {
  MapFloor,
  MapObject,
  MapPath,
  MapProject,
  MapZone,
  SelectionRef,
  StoredAsset,
  WallOpening,
  WallSegment
} from '../model/types';
import { THEMES, ThemePalette } from '../model/themes';
import { getFloorPattern, getPaperGrainPattern, getWallHatchPattern } from './textures';
import { drawSprite } from './sprites';
import {
  AlignmentGuide,
  isEntityLocked,
  objectCorners,
  Point,
  pointInRoom,
  polygonCentroid,
  roomBounds,
  sampleSmoothPoints,
  sampleWallPoints
} from './geometry';

export interface RenderContextOptions {
  project: MapProject;
  floor: MapFloor;
  onionFloor?: MapFloor | null;
  assets: Record<string, StoredAsset>;
  selection?: SelectionRef | null;
  selections?: SelectionRef[];
  hoverRef?: SelectionRef | null;
  isExport?: boolean;
  hideKpSecrets?: boolean;
  showKpSecretFrames?: boolean;
  secretFilter?: 'all' | 'public_only' | { onlyGroup: string };
  transparentBg?: boolean;
  marqueeRect?: { x: number; y: number; w: number; h: number } | null;
  guides?: AlignmentGuide[];
  draftPreview?: {
    kind:
      | 'room'
      | 'room_ellipse'
      | 'room_poly'
      | 'wall'
      | 'wall_curve'
      | 'path'
      | 'zone'
      | 'spoiler_mask'
      | 'opening'
      | 'object'
      | 'measure';
    points?: Point[];
    rect?: { x: number; y: number; w: number; h: number };
    opening?: WallOpening;
    object?: MapObject;
  } | null;
}

export interface SecretGroupBounds {
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface RenderedSecretPatch {
  id: string;
  name: string;
  x: number; // 0..1 normalized
  y: number;
  w: number;
  h: number;
  data: string;
}

function matchesSecretFilter(
  secretGroup: string | undefined,
  filter: RenderContextOptions['secretFilter'],
  hideKpSecrets?: boolean
): boolean {
  const grp = (secretGroup || '').trim();
  if (filter && typeof filter === 'object') {
    return grp === filter.onlyGroup;
  }
  if (filter === 'public_only' || (!filter && hideKpSecrets)) {
    return !grp;
  }
  return true;
}

export function listSecretGroups(floor: MapFloor): string[] {
  const set = new Set<string>();
  const collect = (arr: Array<{ secretGroup?: string }>) => {
    for (const item of arr) {
      const g = (item.secretGroup || '').trim();
      if (g) set.add(g);
    }
  };
  collect(floor.rooms);
  collect(floor.walls);
  collect(floor.openings);
  collect(floor.objects);
  collect(floor.paths);
  collect(floor.zones);
  collect(floor.lights);
  collect(floor.labels);
  return Array.from(set);
}

export function computeSecretGroupBounds(floor: MapFloor, groupName: string, canvasW: number, canvasH: number): SecretGroupBounds | null {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const expand = (x0: number, y0: number, x1: number, y1: number) => {
    if (x0 < minX) minX = x0;
    if (y0 < minY) minY = y0;
    if (x1 > maxX) maxX = x1;
    if (y1 > maxY) maxY = y1;
  };
  for (const r of floor.rooms) {
    if ((r.secretGroup || '').trim() === groupName) {
      const b = roomBounds(r);
      expand(b.x, b.y, b.x + b.w, b.y + b.h);
    }
  }
  for (const w of floor.walls) {
    if ((w.secretGroup || '').trim() === groupName) {
      const pad = w.thickness / 2 + 4;
      for (const pt of sampleWallPoints(w, w.curve ? 12 : 1)) {
        expand(pt.x - pad, pt.y - pad, pt.x + pad, pt.y + pad);
      }
    }
  }
  for (const op of floor.openings) {
    if ((op.secretGroup || '').trim() === groupName) {
      const r = op.width / 2 + 18;
      expand(op.x - r, op.y - r, op.x + r, op.y + r);
    }
  }
  for (const ob of floor.objects) {
    if ((ob.secretGroup || '').trim() === groupName) {
      const r = Math.hypot(ob.w, ob.h) / 2 + 14;
      expand(ob.x - r, ob.y - r, ob.x + r, ob.y + r + (ob.label ? 24 : 0));
    }
  }
  for (const p of floor.paths) {
    if ((p.secretGroup || '').trim() === groupName) {
      for (const pt of p.points) expand(pt.x - p.width, pt.y - p.width, pt.x + p.width, pt.y + p.width);
    }
  }
  for (const z of floor.zones) {
    if ((z.secretGroup || '').trim() === groupName) {
      for (const pt of z.points) expand(pt.x - 6, pt.y - 6, pt.x + 6, pt.y + 6);
    }
  }
  for (const lb of floor.labels) {
    if ((lb.secretGroup || '').trim() === groupName) {
      const hw = Math.max(40, lb.text.length * lb.fontSize * 0.55 + 20);
      const hh = lb.fontSize + 14;
      expand(lb.x - hw, lb.y - hh, lb.x + hw, lb.y + hh);
    }
  }
  if (!isFinite(minX)) return null;
  const pad = 16;
  const x = Math.max(0, Math.floor(minX - pad));
  const y = Math.max(0, Math.floor(minY - pad));
  const x2 = Math.min(canvasW, Math.ceil(maxX + pad));
  const y2 = Math.min(canvasH, Math.ceil(maxY + pad));
  if (x2 - x < 4 || y2 - y < 4) return null;
  return { name: groupName, x, y, w: x2 - x, h: y2 - y };
}

const imageCache = new Map<string, HTMLImageElement>();

export function getLoadedImage(assetId: string, dataUrl: string, onLoad?: () => void): HTMLImageElement | null {
  const existing = imageCache.get(assetId);
  if (existing && existing.src === dataUrl) {
    return existing.complete && existing.naturalWidth > 0 ? existing : null;
  }
  const im = new Image();
  im.onload = () => {
    if (onLoad) onLoad();
  };
  im.src = dataUrl;
  imageCache.set(assetId, im);
  return im.complete && im.naturalWidth > 0 ? im : null;
}

function drawGrid(ctx: CanvasRenderingContext2D, project: MapProject, theme: ThemePalette): void {
  if (!project.showGrid) return;
  const gs = Math.max(12, project.gridSize || 40);
  const { width, height } = project;

  ctx.save();
  ctx.lineWidth = 1;
  ctx.strokeStyle = theme.gridMinor;
  ctx.beginPath();
  for (let x = gs; x < width; x += gs) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
  }
  for (let y = gs; y < height; y += gs) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
  }
  ctx.stroke();

  ctx.strokeStyle = theme.gridMajor;
  ctx.beginPath();
  for (let x = gs * 5; x < width; x += gs * 5) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, height);
  }
  for (let y = gs * 5; y < height; y += gs * 5) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(width, y + 0.5);
  }
  ctx.stroke();
  ctx.restore();
}

function drawZones(
  ctx: CanvasRenderingContext2D,
  zones: MapZone[],
  theme: ThemePalette,
  showLabels: boolean,
  isExport?: boolean,
  hideKpSecrets?: boolean
): void {
  for (const z of zones) {
    if (z.points.length < 3) continue;
    if (z.kind === 'snap_zone') {
      if (isExport || hideKpSecrets) continue;
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(z.points[0].x, z.points[0].y);
      for (let i = 1; i < z.points.length; i++) ctx.lineTo(z.points[i].x, z.points[i].y);
      ctx.closePath();
      ctx.fillStyle = 'rgba(64, 220, 255, 0.12)';
      ctx.fill();
      ctx.strokeStyle = '#40dcff';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
      const c = polygonCentroid(z.points);
      const tag = `🧲 ${z.label || '吸附定位区'}`;
      ctx.font = '600 12px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(tag).width;
      ctx.fillStyle = 'rgba(14, 22, 34, 0.88)';
      ctx.beginPath();
      ctx.roundRect(c.x - tw / 2 - 8, c.y - 11, tw + 16, 22, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(64, 220, 255, 0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#9cf0ff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, c.x, c.y + 0.5);
      ctx.restore();
      continue;
    }
    const pts = z.smooth ? sampleSmoothPoints(z.points, true, 3) : z.points;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.closePath();

    if (z.kind === 'spoiler_mask') {
      ctx.fillStyle = z.color || theme.spoilerMaskFill;
      ctx.globalAlpha = z.opacity ?? 1;
      ctx.fill();
      ctx.restore();
      continue;
    }

    const zp = theme.zones[z.kind] || theme.zones.district;
    ctx.globalAlpha = z.opacity ?? 0.65;
    ctx.fillStyle = z.color || zp.fill;
    ctx.fill();

    // Organic rocky shoreline pebbles & water ripple for ponds/lakes on all scenic themes (independent of specific theme!)
    if (z.kind === 'water' && theme.scenic) {
      ctx.globalAlpha = 0.55;
      ctx.strokeStyle = '#d4f0f7';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.globalAlpha = 1;
      let accDist = 0;
      let stoneIdx = 0;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % pts.length];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y);
        if (segLen < 0.5) continue;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        let pos = accDist;
        while (pos < segLen) {
          const t = pos / segLen;
          const px = a.x + (b.x - a.x) * t;
          const py = a.y + (b.y - a.y) * t;
          const rx = 6 + ((stoneIdx * 7) % 5);
          const ry = 4.5 + ((stoneIdx * 11) % 4);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang);
          ctx.fillStyle = stoneIdx % 2 === 0 ? '#a8a69d' : '#908e84';
          ctx.strokeStyle = '#261e14';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.restore();
          stoneIdx++;
          pos += 15;
        }
        accDist = pos - segLen;
      }
    } else {
      ctx.globalAlpha = Math.min(1, (z.opacity ?? 0.65) + 0.25);
      ctx.strokeStyle = zp.stroke;
      ctx.lineWidth = z.kind === 'highlight' ? 2.4 : 1.6;
      if (z.kind === 'highlight' || z.kind === 'cemetery') ctx.setLineDash([7, 5]);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    if (showLabels && z.label) {
      const c = polygonCentroid(z.points);
      ctx.globalAlpha = 0.92;
      ctx.font = 'italic 700 15px "Georgia", "Microsoft YaHei", serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (theme.scenic) {
        ctx.strokeStyle = 'rgba(20, 15, 10, 0.85)';
        ctx.lineWidth = 4;
        ctx.strokeText(z.label, c.x, c.y);
        ctx.fillStyle = '#f6efd8';
      } else {
        ctx.fillStyle = theme.inkSoft;
      }
      ctx.fillText(z.label, c.x, c.y);
    }
    ctx.restore();
  }
}

function drawPaths(ctx: CanvasRenderingContext2D, paths: MapPath[], theme: ThemePalette, showLabels: boolean): void {
  for (const p of paths) {
    if (p.points.length < 2) continue;
    const pts = p.smooth ? sampleSmoothPoints(p.points, false, 3) : p.points;
    ctx.save();
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    const col = p.color || theme.paths[p.kind] || theme.ink;

    const trace = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    };

    const walkAlong = (step: number, cb: (px: number, py: number, ang: number, idx: number) => void) => {
      let rem = 0;
      let idx = 0;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const dist = Math.hypot(b.x - a.x, b.y - a.y);
        if (dist < 0.5) continue;
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        let pos = rem;
        while (pos <= dist) {
          const t = pos / dist;
          cb(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, ang, idx++);
          pos += step;
        }
        rem = pos - dist;
      }
    };

    if (p.kind === 'road' && theme.id !== 'blueprint') {
      const rw = Math.max(18, p.width);
      ctx.save();
      ctx.shadowColor = 'rgba(18, 22, 10, 0.36)';
      ctx.shadowBlur = 7;
      ctx.shadowOffsetX = 2;
      ctx.shadowOffsetY = 3;
      trace();
      ctx.strokeStyle = '#2b251e';
      ctx.lineWidth = rw + 5;
      ctx.stroke();
      ctx.restore();

      trace();
      ctx.strokeStyle = col;
      ctx.lineWidth = rw;
      ctx.stroke();

      trace();
      ctx.strokeStyle = 'rgba(232, 226, 212, 0.38)';
      ctx.lineWidth = Math.max(4, rw * 0.56);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(42, 36, 28, 0.52)';
      ctx.lineWidth = 1.4;
      walkAlong(Math.max(16, rw * 0.95), (px, py, ang) => {
        const nx = -Math.sin(ang) * (rw * 0.5);
        const ny = Math.cos(ang) * (rw * 0.5);
        ctx.beginPath();
        ctx.moveTo(px - nx, py - ny);
        ctx.lineTo(px + nx, py + ny);
        ctx.stroke();
      });
    } else if (p.kind === 'street' && theme.id !== 'blueprint') {
      const sw = Math.max(8, p.width);
      walkAlong(Math.max(12, sw * 1.15), (px, py, ang, idx) => {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(ang + Math.PI / 2);
        ctx.fillStyle = idx % 2 === 0 ? col : '#9e9a8e';
        ctx.strokeStyle = '#2a2218';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 0, sw * 0.72, sw * 0.34, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });
    } else if (p.kind === 'dirt_road') {
      const dw = Math.max(16, p.width);
      trace();
      ctx.strokeStyle = 'rgba(72, 54, 30, 0.32)';
      ctx.lineWidth = dw + 10;
      ctx.stroke();
      trace();
      ctx.strokeStyle = col;
      ctx.lineWidth = dw;
      ctx.stroke();
      trace();
      ctx.strokeStyle = 'rgba(240, 224, 188, 0.28)';
      ctx.lineWidth = Math.max(4, dw * 0.48);
      ctx.stroke();
      trace();
      ctx.strokeStyle = 'rgba(84, 62, 34, 0.25)';
      ctx.lineWidth = Math.max(2, dw * 0.14);
      ctx.setLineDash([18, 12]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (p.kind === 'river' && theme.id !== 'blueprint') {
      const rw = Math.max(16, p.width);
      walkAlong(15, (bx, by, ang, idx) => {
        const nx = -Math.sin(ang);
        const ny = Math.cos(ang);
        for (const side of [-1, 1]) {
          const px = bx + nx * side * (rw * 0.56);
          const py = by + ny * side * (rw * 0.56);
          ctx.fillStyle = (idx + side) % 2 === 0 ? '#a8a69d' : '#8d8b82';
          ctx.strokeStyle = '#241c14';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.arc(px, py, 5 + ((idx * 7) % 3), 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      });
      trace();
      ctx.strokeStyle = '#4e7480';
      ctx.lineWidth = rw + 3;
      ctx.stroke();
      trace();
      ctx.strokeStyle = col;
      ctx.lineWidth = rw;
      ctx.stroke();
      trace();
      ctx.strokeStyle = 'rgba(222, 246, 252, 0.52)';
      ctx.lineWidth = Math.max(2, rw * 0.22);
      ctx.setLineDash([16, 12]);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (p.kind === 'road' || p.kind === 'street') {
      trace();
      ctx.strokeStyle = theme.ink;
      ctx.lineWidth = p.width + 3;
      ctx.stroke();
      trace();
      ctx.strokeStyle = col;
      ctx.lineWidth = p.width;
      ctx.stroke();
    } else if (p.kind === 'railway') {
      trace();
      ctx.strokeStyle = col;
      ctx.lineWidth = Math.max(2, p.width * 0.3);
      ctx.stroke();
      trace();
      ctx.setLineDash([2, 9]);
      ctx.lineWidth = Math.max(7, p.width);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (p.kind === 'river') {
      trace();
      ctx.strokeStyle = theme.zones.water.stroke;
      ctx.lineWidth = p.width + 3;
      ctx.stroke();
      trace();
      ctx.strokeStyle = col;
      ctx.lineWidth = p.width;
      ctx.stroke();
    } else {
      trace();
      ctx.strokeStyle = col;
      ctx.lineWidth = p.width;
      if (p.dashed || p.kind === 'route') ctx.setLineDash([9, 7]);
      ctx.stroke();
      ctx.setLineDash([]);

      if (p.kind === 'route' && pts.length >= 2) {
        const a = pts[pts.length - 2];
        const b = pts[pts.length - 1];
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.moveTo(b.x, b.y);
        ctx.lineTo(b.x - Math.cos(ang - 0.42) * 14, b.y - Math.sin(ang - 0.42) * 14);
        ctx.lineTo(b.x - Math.cos(ang + 0.42) * 14, b.y - Math.sin(ang + 0.42) * 14);
        ctx.closePath();
        ctx.fill();
      }
    }

    if (showLabels && p.label) {
      const mid = pts[Math.floor(pts.length / 2)];
      ctx.font = '700 13px "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (theme.scenic) {
        ctx.strokeStyle = 'rgba(20, 15, 10, 0.92)';
        ctx.lineWidth = 4;
        ctx.strokeText(p.label, mid.x, mid.y - 14);
        ctx.fillStyle = '#fff6de';
        ctx.fillText(p.label, mid.x, mid.y - 14);
      } else {
        const tw = ctx.measureText(p.label).width;
        ctx.fillStyle = theme.labelBg;
        ctx.beginPath();
        ctx.roundRect(mid.x - tw / 2 - 6, mid.y - 22, tw + 12, 18, 4);
        ctx.fill();
        ctx.fillStyle = theme.labelInk;
        ctx.fillText(p.label, mid.x, mid.y - 13);
      }
    }
    ctx.restore();
  }
}

function drawWall(ctx: CanvasRenderingContext2D, w: WallSegment, theme: ThemePalette, shadowStrength: number): void {
  if (w.curve) {
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const traceCurve = () => {
      ctx.beginPath();
      ctx.moveTo(w.x1, w.y1);
      ctx.quadraticCurveTo(w.curve!.cx, w.curve!.cy, w.x2, w.y2);
    };
    if (shadowStrength > 0) {
      ctx.save();
      ctx.shadowColor = theme.shadowColor;
      ctx.shadowBlur = 10 * shadowStrength;
      ctx.shadowOffsetX = 4 * shadowStrength;
      ctx.shadowOffsetY = 4 * shadowStrength;
      traceCurve();
      ctx.strokeStyle = theme.wallStroke;
      ctx.lineWidth = w.thickness + 2;
      ctx.stroke();
      ctx.restore();
    }
    if (w.style === 'dashed') ctx.setLineDash([10, 7]);
    // Outer wall stroke border
    traceCurve();
    ctx.strokeStyle = theme.wallStroke;
    ctx.lineWidth = w.thickness + 3;
    ctx.stroke();
    // Inner fill / hatch
    traceCurve();
    if (w.style === 'hatched') {
      const hatch = getWallHatchPattern(ctx, theme.id);
      ctx.strokeStyle = hatch || theme.wallFill;
    } else {
      ctx.strokeStyle = theme.wallFill;
    }
    ctx.lineWidth = Math.max(2, w.thickness - 1);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    return;
  }

  const dx = w.x2 - w.x1;
  const dy = w.y2 - w.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1) return;
  const ang = Math.atan2(dy, dx);

  ctx.save();
  ctx.translate(w.x1, w.y1);
  ctx.rotate(ang);

  if (shadowStrength > 0) {
    ctx.save();
    ctx.shadowColor = theme.shadowColor;
    ctx.shadowBlur = 10 * shadowStrength;
    ctx.shadowOffsetX = 4 * shadowStrength;
    ctx.shadowOffsetY = 4 * shadowStrength;
    ctx.fillStyle = theme.wallFill;
    ctx.fillRect(-w.thickness / 2, -w.thickness / 2, len + w.thickness, w.thickness);
    ctx.restore();
  }

  if (w.style === 'hatched') {
    const hatch = getWallHatchPattern(ctx, theme.id);
    ctx.fillStyle = hatch || theme.wallFill;
  } else {
    ctx.fillStyle = theme.wallFill;
  }

  if (w.style === 'dashed') ctx.setLineDash([8, 6]);
  ctx.fillRect(-w.thickness / 2, -w.thickness / 2, len + w.thickness, w.thickness);
  ctx.strokeStyle = theme.wallStroke;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(-w.thickness / 2, -w.thickness / 2, len + w.thickness, w.thickness);
  ctx.setLineDash([]);
  ctx.restore();
}

function drawOpening(ctx: CanvasRenderingContext2D, op: WallOpening, theme: ThemePalette, showLabels: boolean): void {
  ctx.save();
  ctx.translate(op.x, op.y);
  ctx.rotate(op.angle);
  const hw = op.width / 2;
  const wallCutH = 22;
  const dir = op.flip ? -1 : 1;

  // Punch opening gap through wall visually using paper/floor tone
  if (op.kind !== 'door_secret') {
    ctx.fillStyle = theme.paperBg;
    ctx.fillRect(-hw, -wallCutH / 2, op.width, wallCutH);
  }

  if (op.kind === 'arch') {
    ctx.strokeStyle = theme.wallStroke;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(-hw, -7); ctx.lineTo(hw, -7);
    ctx.moveTo(-hw, 7); ctx.lineTo(hw, 7);
    ctx.stroke();
    ctx.setLineDash([]);
  } else if (op.kind === 'window') {
    ctx.fillStyle = theme.windowGlass;
    ctx.fillRect(-hw, -5, op.width, 10);
    ctx.strokeStyle = theme.wallStroke;
    ctx.lineWidth = 1.6;
    ctx.strokeRect(-hw, -5, op.width, 10);
    ctx.beginPath();
    ctx.moveTo(-hw, 0); ctx.lineTo(hw, 0);
    ctx.stroke();
  } else if (op.kind === 'door_double') {
    const leaf = op.width / 2;
    ctx.strokeStyle = theme.doorArc;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(-hw, 0, leaf, 0, dir * Math.PI * 0.5, dir < 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(hw, 0, leaf, Math.PI, Math.PI - dir * Math.PI * 0.5, dir > 0);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = theme.doorFill;
    ctx.strokeStyle = theme.wallStroke;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-hw, dir > 0 ? 0 : -leaf, 6, leaf);
    ctx.strokeRect(-hw, dir > 0 ? 0 : -leaf, 6, leaf);
    ctx.fillRect(hw - 6, dir > 0 ? 0 : -leaf, 6, leaf);
    ctx.strokeRect(hw - 6, dir > 0 ? 0 : -leaf, 6, leaf);
  } else if (op.kind === 'door_secret') {
    ctx.strokeStyle = theme.secretInk;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(-hw, -7, op.width, 14);
    ctx.setLineDash([]);
    ctx.fillStyle = theme.secretInk;
    ctx.font = '700 12px "Georgia", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('S', 0, 1);
  } else {
    // Standard door or locked door
    ctx.strokeStyle = theme.doorArc;
    ctx.lineWidth = 1.3;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(-hw, 0, op.width, 0, dir * Math.PI * 0.5, dir < 0);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = op.kind === 'door_locked' ? theme.accent : theme.doorFill;
    ctx.strokeStyle = theme.wallStroke;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-hw, dir > 0 ? 0 : -op.width, 6, op.width);
    ctx.strokeRect(-hw, dir > 0 ? 0 : -op.width, 6, op.width);

    if (op.kind === 'door_locked') {
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.fillStyle = theme.accent;
      ctx.fill();
      ctx.strokeStyle = theme.paperBg;
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
  }
  ctx.restore();

  if (showLabels && op.label) {
    ctx.save();
    ctx.font = '600 11px "Microsoft YaHei", sans-serif';
    const tw = ctx.measureText(op.label).width;
    ctx.fillStyle = theme.labelBg;
    ctx.beginPath();
    ctx.roundRect(op.x - tw / 2 - 5, op.y - 24, tw + 10, 16, 4);
    ctx.fill();
    ctx.fillStyle = op.kind === 'door_secret' ? theme.secretInk : theme.labelInk;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(op.label, op.x, op.y - 16);
    ctx.restore();
  }
}

function drawCompassAndScale(ctx: CanvasRenderingContext2D, project: MapProject, theme: ThemePalette): void {
  const { width, height } = project;
  if (project.showCompass) {
    const cx = theme.scenic ? 88 : width - 78;
    const cy = 84;
    const r = theme.scenic ? 46 : 34;
    ctx.save();
    ctx.translate(cx, cy);
    // Ornate 8-point antique brass compass rose
    ctx.strokeStyle = '#24180c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.66, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(202, 168, 92, 0.28)';
    ctx.fill();
    ctx.stroke();

    // Minor diagonal points
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + (i * Math.PI) / 2;
      ctx.save();
      ctx.rotate(a);
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.lineTo(6, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = '#c9a452';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.72);
      ctx.lineTo(-6, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = '#7c622b';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Major N/E/S/W points
    for (let i = 0; i < 4; i++) {
      ctx.save();
      ctx.rotate((i * Math.PI) / 2);
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(9, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = i === 0 ? '#e8c468' : '#d6b25e';
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -r);
      ctx.lineTo(-9, 0);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fillStyle = '#6c5222';
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
    ctx.beginPath();
    ctx.arc(0, 0, 6, 0, Math.PI * 2);
    ctx.fillStyle = '#f2d98a';
    ctx.fill();
    ctx.stroke();

    ctx.font = '700 13px "Georgia", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.strokeStyle = 'rgba(20, 14, 8, 0.85)';
    ctx.lineWidth = 3;
    ctx.strokeText('N', 0, -r - 12);
    ctx.fillStyle = '#f5dc8e';
    ctx.fillText('N', 0, -r - 12);
    ctx.restore();
  }

  if (project.scaleText) {
    const sx = 32;
    const sy = height - 28;
    const barW = Math.max(64, project.gridSize * 2);
    ctx.save();
    ctx.fillStyle = theme.labelBg;
    ctx.strokeStyle = theme.borderInk;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(sx - 10, sy - 22, barW + 128, 32, 6);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = theme.ink;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(sx, sy - 4);
    ctx.lineTo(sx + barW, sy - 4);
    ctx.moveTo(sx, sy - 10);
    ctx.lineTo(sx, sy);
    ctx.moveTo(sx + barW / 2, sy - 8);
    ctx.lineTo(sx + barW / 2, sy);
    ctx.moveTo(sx + barW, sy - 10);
    ctx.lineTo(sx + barW, sy);
    ctx.stroke();

    ctx.font = '600 12px "Microsoft YaHei", sans-serif';
    ctx.fillStyle = theme.labelInk;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(project.scaleText, sx + barW + 10, sy - 5);
    ctx.restore();
  }
}

export function renderMapScene(
  ctx: CanvasRenderingContext2D,
  opts: RenderContextOptions,
  onAsyncImageReady?: () => void
): void {
  const {
    project,
    floor,
    onionFloor,
    assets,
    selection,
    selections,
    hoverRef,
    isExport,
    hideKpSecrets,
    showKpSecretFrames,
    secretFilter,
    transparentBg,
    marqueeRect,
    guides,
    draftPreview
  } = opts;
  const activeSelections: SelectionRef[] = selections && selections.length ? selections : selection ? [selection] : [];
  const theme = THEMES[project.theme] || THEMES.eldritch;
  const { width, height } = project;
  const shadowStrength = project.lighting.shadowStrength;
  const isPatchMode = !!(secretFilter && typeof secretFilter === 'object');
  const keep = (sg?: string) => matchesSecretFilter(sg, secretFilter, hideKpSecrets);

  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.clip();

  // 1. Paper / Canvas Base + subtle grain (omitted when rendering transparent secret-room patches)
  if (!transparentBg && !isPatchMode) {
    ctx.fillStyle = theme.paperBg;
    ctx.fillRect(0, 0, width, height);
    const grain = getPaperGrainPattern(ctx, theme.id);
    if (grain) {
      ctx.fillStyle = grain;
      ctx.fillRect(0, 0, width, height);
    }
  }

  // 2. Imported Module Underlay Image (supports module map editing / overlay)
  if (!isPatchMode && floor.layers.underlay && floor.underlay) {
    const asset = assets[floor.underlay.assetId];
    if (asset) {
      const im = getLoadedImage(asset.id, asset.dataUrl, onAsyncImageReady);
      if (im) {
        ctx.save();
        ctx.globalAlpha = floor.underlay.opacity;
        if (floor.underlay.grayscale) ctx.filter = 'grayscale(100%) contrast(1.06)';
        const baseScale = Math.min(width / im.naturalWidth, height / im.naturalHeight);
        const dw = im.naturalWidth * baseScale * floor.underlay.scale;
        const dh = im.naturalHeight * baseScale * floor.underlay.scale;
        const dx = (width - dw) / 2 + floor.underlay.offsetX;
        const dy = (height - dh) / 2 + floor.underlay.offsetY;
        ctx.drawImage(im, dx, dy, dw, dh);
        ctx.filter = 'none';
        if (floor.underlay.darkness > 0) {
          ctx.fillStyle = `rgba(8, 6, 12, ${floor.underlay.darkness})`;
          ctx.fillRect(0, 0, width, height);
        }
        ctx.restore();
      }
    }
  }

  // 3. Multi-floor Onion Skin reference (only in editor mode, never in export)
  if (!isExport && project.onionSkin && onionFloor) {
    ctx.save();
    ctx.globalAlpha = 0.22;
    for (const r of onionFloor.rooms) {
      ctx.strokeStyle = theme.accentAlt;
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      if (r.shape === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, Math.max(2, r.w / 2), Math.max(2, r.h / 2), 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (r.points && r.points.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(r.points[0].x, r.points[0].y);
        for (let i = 1; i < r.points.length; i++) ctx.lineTo(r.points[i].x, r.points[i].y);
        ctx.closePath();
        ctx.stroke();
      } else {
        ctx.strokeRect(r.x, r.y, r.w, r.h);
      }
    }
    for (const w of onionFloor.walls) {
      ctx.strokeStyle = theme.accentAlt;
      ctx.lineWidth = w.thickness * 0.7;
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(w.x1, w.y1);
      if (w.curve) ctx.quadraticCurveTo(w.curve.cx, w.curve.cy, w.x2, w.y2);
      else ctx.lineTo(w.x2, w.y2);
      ctx.stroke();
    }
    for (const o of onionFloor.objects) {
      if (o.symbolId?.startsWith('stairs')) {
        ctx.save();
        ctx.translate(o.x, o.y);
        ctx.rotate((o.rotation * Math.PI) / 180);
        drawSprite(ctx, o.symbolId, o.w, o.h, { theme, tint: theme.accentAlt });
        ctx.restore();
      }
    }
    ctx.restore();
  }

  // 4. Zones (Overworld terrain / highlights / module spoiler masks / invisible snap zones)
  if (floor.layers.zones) {
    drawZones(ctx, floor.zones.filter((z) => keep(z.secretGroup)), theme, project.showLabels, isExport, hideKpSecrets);
  }

  // 5. Indoor Rooms & Floor Textures (supports Rectangles, Ellipses/Circles, and L-shaped / Polygon rooms!)
  if (floor.layers.rooms) {
    for (const r of floor.rooms) {
      if (!keep(r.secretGroup)) continue;
      ctx.save();
      const pat = getFloorPattern(ctx, theme.id, r.material);
      ctx.fillStyle = pat || theme.floors[r.material].base;
      if (r.shape === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, Math.max(2, r.w / 2), Math.max(2, r.h / 2), 0, 0, Math.PI * 2);
        ctx.fill();
        if (r.tint) {
          ctx.fillStyle = r.tint;
          ctx.globalAlpha = 0.28;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = theme.borderInk;
        ctx.lineWidth = 1;
        ctx.stroke();
      } else if (r.points && r.points.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(r.points[0].x, r.points[0].y);
        for (let i = 1; i < r.points.length; i++) ctx.lineTo(r.points[i].x, r.points[i].y);
        ctx.closePath();
        ctx.fill();
        if (r.tint) {
          ctx.fillStyle = r.tint;
          ctx.globalAlpha = 0.28;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = theme.borderInk;
        ctx.lineWidth = 1;
        ctx.stroke();
      } else {
        ctx.fillRect(r.x, r.y, r.w, r.h);
        if (r.tint) {
          ctx.fillStyle = r.tint;
          ctx.globalAlpha = 0.28;
          ctx.fillRect(r.x, r.y, r.w, r.h);
          ctx.globalAlpha = 1;
        }
        ctx.strokeStyle = theme.borderInk;
        ctx.lineWidth = 1;
        ctx.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
      }
      // Auto-render room.label when no explicit room-style TextLabel already sits inside this room
      const rLabel = (r.label || '').trim();
      if (rLabel && project.showLabels && floor.layers.labels) {
        const hasManualLabel = floor.labels.some(
          (lb) => lb.style === 'room' && pointInRoom({ x: lb.x, y: lb.y }, r, 6)
        );
        if (!hasManualLabel) {
          const center =
            r.points && r.points.length >= 3
              ? polygonCentroid(r.points)
              : { x: r.x + r.w / 2, y: r.y + r.h / 2 };
          ctx.font = '600 16px "Georgia", "Songti SC", "Microsoft YaHei", serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = theme.scenic ? '#fff8e2' : theme.labelInk;
          if (theme.scenic) {
            ctx.lineJoin = 'round';
            ctx.strokeStyle = 'rgba(20, 14, 10, 0.9)';
            ctx.lineWidth = 4;
            ctx.strokeText(rLabel, center.x, center.y);
          }
          ctx.fillText(rLabel, center.x, center.y);
        }
      }
      ctx.restore();
    }
  }

  // 6. Grid (above floor fills so grid stays readable for tactics/layout)
  if (!isPatchMode) drawGrid(ctx, project, theme);

  // 7. Overworld Paths (roads, railways, rivers, routes)
  if (floor.layers.paths) {
    drawPaths(ctx, floor.paths.filter((p) => keep(p.secretGroup)), theme, project.showLabels);
  }

  // 8. Objects / Furniture / Overworld Landmarks / Custom Images
  if (floor.layers.objects) {
    for (const obj of floor.objects) {
      if (!keep(obj.secretGroup)) continue;
      ctx.save();
      ctx.translate(obj.x, obj.y);
      ctx.rotate((obj.rotation * Math.PI) / 180);
      if (obj.flipX) ctx.scale(-1, 1);
      ctx.globalAlpha = obj.opacity;

      if (shadowStrength > 0 && obj.symbolId !== 'rug' && obj.symbolId !== 'pentagram' && obj.symbolId !== 'bloodstain') {
        ctx.shadowColor = theme.shadowColor;
        ctx.shadowBlur = 10 * shadowStrength;
        ctx.shadowOffsetX = 3 * shadowStrength;
        ctx.shadowOffsetY = 4 * shadowStrength;
      }

      if (obj.kind === 'image' && obj.assetId && assets[obj.assetId]) {
        const im = getLoadedImage(obj.assetId, assets[obj.assetId].dataUrl, onAsyncImageReady);
        if (im) {
          ctx.drawImage(im, -obj.w / 2, -obj.h / 2, obj.w, obj.h);
        } else {
          ctx.fillStyle = theme.symbolFill;
          ctx.fillRect(-obj.w / 2, -obj.h / 2, obj.w, obj.h);
        }
      } else if (obj.symbolId) {
        drawSprite(ctx, obj.symbolId, obj.w, obj.h, {
          theme,
          tint: obj.tint,
          badge: obj.badge
        });
      }
      ctx.restore();

      const showThisLabel =
        obj.label &&
        (project.showLabels ||
          (!isExport && hoverRef?.type === 'object' && hoverRef.id === obj.id) ||
          (!isExport && selection?.type === 'object' && selection.id === obj.id));
      if (showThisLabel && obj.label) {
        ctx.save();
        if (theme.scenic && project.mode === 'overworld') {
          ctx.font = '700 17px "Microsoft YaHei", "Songti SC", sans-serif';
          const ly = obj.y - obj.h / 2 - 14;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.lineJoin = 'round';
          ctx.strokeStyle = 'rgba(20, 14, 10, 0.94)';
          ctx.lineWidth = 4.5;
          ctx.strokeText(obj.label, obj.x, ly);
          ctx.fillStyle = '#fff9e6';
          ctx.fillText(obj.label, obj.x, ly);
        } else {
          ctx.font = '600 12px "Microsoft YaHei", sans-serif';
          const tw = ctx.measureText(obj.label).width;
          const ly = obj.y + obj.h / 2 + 14;
          ctx.fillStyle = theme.labelBg;
          ctx.strokeStyle = theme.borderInk;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(obj.x - tw / 2 - 6, ly - 9, tw + 12, 18, 4);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = theme.labelInk;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(obj.label, obj.x, ly);
        }
        ctx.restore();
      }
    }
  }

  // 9. Walls & Wall Openings
  if (floor.layers.walls) {
    for (const w of floor.walls) {
      if (!keep(w.secretGroup)) continue;
      drawWall(ctx, w, theme, shadowStrength);
    }
    for (const op of floor.openings) {
      if (!keep(op.secretGroup)) continue;
      if (hideKpSecrets && !isPatchMode && op.kind === 'door_secret') continue;
      drawOpening(ctx, op, theme, project.showLabels);
    }
  }

  // 10. Lighting & Vignette Atmosphere Pass
  if (!isPatchMode && floor.layers.lights && project.lighting.enabled) {
    if (project.lighting.ambientDarkness > 0) {
      // Soft darkness overlay punched with warm/cold radial light pools
      const lightCanvas = document.createElement('canvas');
      lightCanvas.width = Math.max(1, Math.round(width / 2));
      lightCanvas.height = Math.max(1, Math.round(height / 2));
      const lg = lightCanvas.getContext('2d');
      if (lg) {
        lg.scale(0.5, 0.5);
        lg.fillStyle = `rgba(6, 5, 12, ${project.lighting.ambientDarkness})`;
        lg.fillRect(0, 0, width, height);
        lg.globalCompositeOperation = 'destination-out';
        for (const lt of floor.lights) {
          if (!keep(lt.secretGroup)) continue;
          const gr = lg.createRadialGradient(lt.x, lt.y, 4, lt.x, lt.y, lt.radius);
          gr.addColorStop(0, `rgba(0,0,0,${Math.min(1, lt.intensity * 1.15)})`);
          gr.addColorStop(0.65, `rgba(0,0,0,${(lt.intensity * 0.45).toFixed(3)})`);
          gr.addColorStop(1, 'rgba(0,0,0,0)');
          lg.fillStyle = gr;
          lg.beginPath();
          lg.arc(lt.x, lt.y, lt.radius, 0, Math.PI * 2);
          lg.fill();
        }
        ctx.drawImage(lightCanvas, 0, 0, width, height);
      }
    }
    // Additive colored light tint
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (const lt of floor.lights) {
      if (!keep(lt.secretGroup)) continue;
      const gr = ctx.createRadialGradient(lt.x, lt.y, 2, lt.x, lt.y, lt.radius);
      gr.addColorStop(0, lt.color);
      gr.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.globalAlpha = lt.intensity * 0.32;
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(lt.x, lt.y, lt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  if (!isPatchMode && project.lighting.vignette > 0) {
    const cx = width / 2;
    const cy = height / 2;
    const r = Math.hypot(cx, cy);
    const gr = ctx.createRadialGradient(cx, cy, r * 0.46, cx, cy, r);
    gr.addColorStop(0, 'rgba(6, 4, 10, 0)');
    gr.addColorStop(1, `rgba(6, 4, 10, ${project.lighting.vignette})`);
    ctx.fillStyle = gr;
    ctx.fillRect(0, 0, width, height);
  }

  // 11. Text Labels & Map Title Banners
  if (floor.layers.labels && project.showLabels) {
    for (const lb of floor.labels) {
      if (!keep(lb.secretGroup)) continue;
      if (hideKpSecrets && !isPatchMode && lb.style === 'kp_secret') continue;
      ctx.save();
      ctx.translate(lb.x, lb.y);
      if (lb.rotation) ctx.rotate((lb.rotation * Math.PI) / 180);
      const weight = lb.style === 'banner' ? '700' : '600';
      ctx.font = `${weight} ${lb.fontSize}px "Georgia", "Songti SC", "Microsoft YaHei", serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText(lb.text).width;

      if (lb.style === 'banner') {
        ctx.fillStyle = theme.labelBg;
        ctx.strokeStyle = theme.borderInk;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(-tw / 2 - 18, -lb.fontSize * 0.72, tw + 36, lb.fontSize * 1.44, 6);
        ctx.fill();
        ctx.stroke();
      } else if (lb.style === 'note' || lb.style === 'kp_secret') {
        ctx.fillStyle = theme.labelBg;
        ctx.strokeStyle = lb.style === 'kp_secret' ? theme.secretInk : theme.borderInk;
        ctx.lineWidth = 1.2;
        if (lb.style === 'kp_secret') ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.roundRect(-tw / 2 - 10, -lb.fontSize * 0.68, tw + 20, lb.fontSize * 1.36, 5);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
      }

      ctx.fillStyle =
        lb.color || (lb.style === 'kp_secret' ? theme.secretInk : theme.scenic && lb.style === 'room' ? '#fff8e2' : theme.labelInk);
      if (theme.scenic && lb.style === 'room') {
        ctx.lineJoin = 'round';
        ctx.strokeStyle = 'rgba(20, 14, 10, 0.92)';
        ctx.lineWidth = 4.5;
        ctx.strokeText(lb.text, 0, 1);
      }
      ctx.fillText(lb.text, 0, 1);
      ctx.restore();
    }
  }

  // 12. Decorative Frame, Compass Rose & Scale Bar
  if (!isPatchMode) {
    ctx.strokeStyle = theme.borderInk;
    ctx.lineWidth = 3;
    ctx.strokeRect(6, 6, width - 12, height - 12);
    ctx.lineWidth = 1;
    ctx.strokeRect(12, 12, width - 24, height - 24);
    drawCompassAndScale(ctx, project, theme);
  }

  // 13. KP Secret Frames (drawn in editor OR on KP Full-Version PNG export)
  if ((!isExport || showKpSecretFrames) && secretFilter !== 'public_only' && !hideKpSecrets && !isPatchMode) {
    const groups = listSecretGroups(floor);
    for (const gName of groups) {
      const b = computeSecretGroupBounds(floor, gName, width, height);
      if (!b) continue;
      ctx.save();
      ctx.fillStyle = 'rgba(138, 86, 212, 0.09)';
      ctx.strokeStyle = 'rgba(186, 134, 255, 0.88)';
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 5]);
      ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.strokeRect(b.x, b.y, b.w, b.h);
      ctx.setLineDash([]);
      const tag = `🔒 隐藏区域：${gName}（PL 初始看不见）`;
      ctx.font = '600 11.5px "Microsoft YaHei", sans-serif';
      const tw = ctx.measureText(tag).width;
      const bx = b.x + 6;
      const by = Math.max(16, b.y - 22);
      ctx.fillStyle = 'rgba(34, 18, 56, 0.94)';
      ctx.beginPath();
      ctx.roundRect(bx, by, tw + 14, 20, 5);
      ctx.fill();
      ctx.strokeStyle = 'rgba(186, 134, 255, 0.85)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#e6d0ff';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, bx + 7, by + 10);
      ctx.restore();
    }
  }

  // 14. Editor-only overlays (light handles, multi-selection boxes, marquee, draft previews)
  if (!isExport) {
    if (floor.layers.lights) {
      for (const lt of floor.lights) {
        const isSel = activeSelections.some((s) => s.type === 'light' && s.id === lt.id);
        ctx.save();
        if (isSel) {
          ctx.strokeStyle = 'rgba(230, 200, 119, 0.55)';
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(lt.x, lt.y, lt.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.beginPath();
        ctx.arc(lt.x, lt.y, isSel ? 10 : 8, 0, Math.PI * 2);
        ctx.fillStyle = lt.color;
        ctx.fill();
        ctx.strokeStyle = isSel ? '#fff' : '#1b1405';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }
    }

    // Selection highlights (full handles when single-selected, clean outlines when multi-selected)
    const showHandles = activeSelections.length === 1;
    for (const selRef of activeSelections) {
      drawSelectionOverlay(ctx, floor, selRef, showHandles);
    }

    // Smart alignment guides while dragging
    if (guides && guides.length) {
      ctx.save();
      ctx.strokeStyle = '#40dcff';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      for (const g of guides) {
        ctx.beginPath();
        if (g.axis === 'x') {
          ctx.moveTo(g.pos, g.from);
          ctx.lineTo(g.pos, g.to);
        } else {
          ctx.moveTo(g.from, g.pos);
          ctx.lineTo(g.to, g.pos);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // Marquee selection box
    if (marqueeRect) {
      ctx.save();
      ctx.fillStyle = 'rgba(230, 200, 119, 0.14)';
      ctx.strokeStyle = '#f0ca6b';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([5, 4]);
      ctx.fillRect(marqueeRect.x, marqueeRect.y, marqueeRect.w, marqueeRect.h);
      ctx.strokeRect(marqueeRect.x, marqueeRect.y, marqueeRect.w, marqueeRect.h);
      ctx.restore();
    }

    // Active drawing preview
    if (draftPreview) {
      drawDraftPreview(ctx, draftPreview, theme, project);
    }
  }

  ctx.restore();
}

function drawSelectionOverlay(
  ctx: CanvasRenderingContext2D,
  floor: MapFloor,
  sel: SelectionRef,
  showHandles: boolean
): void {
  const locked = isEntityLocked(floor, sel);
  const effectiveHandles = showHandles && !locked;
  ctx.save();
  ctx.strokeStyle = locked ? '#e8796b' : showHandles ? '#f0ca6b' : '#7fd4f5';
  ctx.lineWidth = 2;
  ctx.setLineDash(locked ? [4, 3] : [6, 4]);

  const drawVertexHandles = (pts: Point[], closed: boolean) => {
    if (!effectiveHandles) return;
    ctx.setLineDash([]);
    // Midpoint "+" handles for inserting vertices
    const edgeCount = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < edgeCount; i++) {
      const a = pts[i];
      const b = pts[(i + 1) % pts.length];
      if (Math.hypot(b.x - a.x, b.y - a.y) < 28) continue;
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      ctx.fillStyle = 'rgba(24, 18, 32, 0.85)';
      ctx.strokeStyle = 'rgba(240, 202, 107, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(mx, my, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Primary draggable vertex handles
    for (const pt of pts) {
      ctx.fillStyle = '#f0ca6b';
      ctx.strokeStyle = '#1b1405';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  };

  if (sel.type === 'room') {
    const r = floor.rooms.find((x) => x.id === sel.id);
    if (r) {
      if (r.shape === 'ellipse') {
        ctx.beginPath();
        ctx.ellipse(r.x + r.w / 2, r.y + r.h / 2, Math.max(2, r.w / 2) + 2, Math.max(2, r.h / 2) + 2, 0, 0, Math.PI * 2);
        ctx.stroke();
        if (effectiveHandles) {
          ctx.setLineDash([]);
          for (const [hx, hy] of [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]) {
            ctx.fillStyle = '#18121f';
            ctx.fillRect(hx - 5, hy - 5, 10, 10);
            ctx.strokeRect(hx - 5, hy - 5, 10, 10);
          }
        }
      } else if (r.points && r.points.length >= 3) {
        ctx.beginPath();
        ctx.moveTo(r.points[0].x, r.points[0].y);
        for (let i = 1; i < r.points.length; i++) ctx.lineTo(r.points[i].x, r.points[i].y);
        ctx.closePath();
        ctx.stroke();
        drawVertexHandles(r.points, true);
      } else {
        ctx.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4);
        if (effectiveHandles) {
          ctx.setLineDash([]);
          for (const [hx, hy] of [[r.x, r.y], [r.x + r.w, r.y], [r.x + r.w, r.y + r.h], [r.x, r.y + r.h]]) {
            ctx.fillStyle = '#18121f';
            ctx.fillRect(hx - 5, hy - 5, 10, 10);
            ctx.strokeRect(hx - 5, hy - 5, 10, 10);
          }
        }
      }
    }
  } else if (sel.type === 'wall') {
    const w = floor.walls.find((x) => x.id === sel.id);
    if (w) {
      ctx.setLineDash([]);
      ctx.beginPath();
      ctx.moveTo(w.x1, w.y1);
      if (w.curve) ctx.quadraticCurveTo(w.curve.cx, w.curve.cy, w.x2, w.y2);
      else ctx.lineTo(w.x2, w.y2);
      ctx.stroke();
      if (effectiveHandles) {
        const cx = w.curve ? w.curve.cx : (w.x1 + w.x2) / 2;
        const cy = w.curve ? w.curve.cy : (w.y1 + w.y2) / 2;
        if (w.curve) {
          ctx.strokeStyle = 'rgba(64, 220, 255, 0.55)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.moveTo(w.x1, w.y1);
          ctx.lineTo(cx, cy);
          ctx.lineTo(w.x2, w.y2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        for (const [hx, hy] of [[w.x1, w.y1], [w.x2, w.y2]]) {
          ctx.fillStyle = '#f0ca6b';
          ctx.strokeStyle = '#1b1405';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(hx, hy, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        // Cyan bend/curve handle at curve control point (or straight midpoint)
        ctx.fillStyle = '#40dcff';
        ctx.strokeStyle = '#121820';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(cx, cy, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }
  } else if (sel.type === 'opening') {
    const op = floor.openings.find((x) => x.id === sel.id);
    if (op) {
      ctx.translate(op.x, op.y);
      ctx.rotate(op.angle);
      ctx.strokeRect(-op.width / 2 - 4, -14, op.width + 8, 28);
    }
  } else if (sel.type === 'object') {
    const obj = floor.objects.find((x) => x.id === sel.id);
    if (obj) {
      const cs = objectCorners(obj);
      ctx.beginPath();
      ctx.moveTo(cs[0].x, cs[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(cs[i].x, cs[i].y);
      ctx.closePath();
      ctx.stroke();
      if (effectiveHandles) {
        ctx.setLineDash([]);
        for (const c of cs) {
          ctx.fillStyle = '#18121f';
          ctx.fillRect(c.x - 5, c.y - 5, 10, 10);
          ctx.strokeRect(c.x - 5, c.y - 5, 10, 10);
        }
        const midTopX = (cs[0].x + cs[1].x) / 2;
        const midTopY = (cs[0].y + cs[1].y) / 2;
        const rad = (obj.rotation * Math.PI) / 180;
        const rx = midTopX + Math.sin(rad) * 26;
        const ry = midTopY - Math.cos(rad) * 26;
        ctx.beginPath();
        ctx.moveTo(midTopX, midTopY);
        ctx.lineTo(rx, ry);
        ctx.stroke();
        ctx.fillStyle = '#f0ca6b';
        ctx.beginPath();
        ctx.arc(rx, ry, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (sel.type === 'path') {
    const p = floor.paths.find((x) => x.id === sel.id);
    if (p && p.points.length) {
      ctx.beginPath();
      ctx.moveTo(p.points[0].x, p.points[0].y);
      for (let i = 1; i < p.points.length; i++) ctx.lineTo(p.points[i].x, p.points[i].y);
      ctx.stroke();
      drawVertexHandles(p.points, false);
    }
  } else if (sel.type === 'zone') {
    const z = floor.zones.find((x) => x.id === sel.id);
    if (z && z.points.length) {
      ctx.beginPath();
      ctx.moveTo(z.points[0].x, z.points[0].y);
      for (let i = 1; i < z.points.length; i++) ctx.lineTo(z.points[i].x, z.points[i].y);
      ctx.closePath();
      ctx.stroke();
      drawVertexHandles(z.points, true);
    }
  } else if (sel.type === 'label') {
    const lb = floor.labels.find((x) => x.id === sel.id);
    if (lb) {
      const hw = Math.max(36, lb.text.length * lb.fontSize * 0.48 + 14);
      const hh = lb.fontSize * 0.8 + 8;
      ctx.strokeRect(lb.x - hw, lb.y - hh, hw * 2, hh * 2);
    }
  }
  ctx.restore();
}

function drawDraftPreview(
  ctx: CanvasRenderingContext2D,
  preview: NonNullable<RenderContextOptions['draftPreview']>,
  theme: ThemePalette,
  project: MapProject
): void {
  ctx.save();
  if ((preview.kind === 'room' || preview.kind === 'room_ellipse') && preview.rect) {
    const { x, y, w, h } = preview.rect;
    ctx.fillStyle = 'rgba(200, 162, 75, 0.16)';
    ctx.strokeStyle = '#f0ca6b';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    if (preview.kind === 'room_ellipse') {
      ctx.beginPath();
      ctx.ellipse(x + w / 2, y + h / 2, Math.max(2, w / 2), Math.max(2, h / 2), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillRect(x, y, w, h);
      ctx.strokeRect(x, y, w, h);
    }
    ctx.setLineDash([]);
    const cols = (Math.abs(w) / project.gridSize).toFixed(1);
    const rows = (Math.abs(h) / project.gridSize).toFixed(1);
    ctx.fillStyle = '#18121f';
    ctx.fillRect(x + w / 2 - 48, y + h / 2 - 12, 96, 24);
    ctx.fillStyle = '#f0ca6b';
    ctx.font = '600 12px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${cols} × ${rows} 格`, x + w / 2, y + h / 2);
  } else if (preview.kind === 'wall_curve' && preview.points && preview.points.length >= 2) {
    ctx.strokeStyle = '#40dcff';
    ctx.lineWidth = 10;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.78;
    ctx.beginPath();
    if (preview.points.length === 2) {
      ctx.moveTo(preview.points[0].x, preview.points[0].y);
      ctx.lineTo(preview.points[1].x, preview.points[1].y);
    } else {
      const [p1, p2, ctrl] = preview.points;
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(ctrl.x, ctrl.y, p2.x, p2.y);
    }
    ctx.stroke();
  } else if ((preview.kind === 'wall' || preview.kind === 'path' || preview.kind === 'zone' || preview.kind === 'spoiler_mask' || preview.kind === 'room_poly') && preview.points && preview.points.length >= 2) {
    ctx.strokeStyle = preview.kind === 'spoiler_mask' ? '#e6786a' : '#f0ca6b';
    ctx.lineWidth = preview.kind === 'wall' ? 12 : 3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.moveTo(preview.points[0].x, preview.points[0].y);
    for (let i = 1; i < preview.points.length; i++) {
      ctx.lineTo(preview.points[i].x, preview.points[i].y);
    }
    if (preview.kind === 'zone' || preview.kind === 'spoiler_mask' || preview.kind === 'room_poly') {
      ctx.closePath();
      ctx.fillStyle = preview.kind === 'spoiler_mask' ? 'rgba(230, 120, 106, 0.25)' : 'rgba(200, 162, 75, 0.18)';
      ctx.fill();
    }
    ctx.stroke();
  } else if (preview.kind === 'opening' && preview.opening) {
    ctx.globalAlpha = 0.78;
    drawOpening(ctx, preview.opening, theme, false);
  } else if (preview.kind === 'object' && preview.object && preview.object.symbolId) {
    ctx.globalAlpha = 0.68;
    ctx.translate(preview.object.x, preview.object.y);
    drawSprite(ctx, preview.object.symbolId, preview.object.w, preview.object.h, {
      theme,
      tint: preview.object.tint,
      badge: preview.object.badge
    });
  } else if (preview.kind === 'measure' && preview.points && preview.points.length === 2) {
    const [a, b] = preview.points;
    const px = Math.hypot(b.x - a.x, b.y - a.y);
    const grids = (px / project.gridSize).toFixed(1);
    ctx.strokeStyle = '#6fe3b0';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const mx = (a.x + b.x) / 2;
    const my = (a.y + b.y) / 2;
    const txt = `${grids} 格 (${Math.round(px)}px)`;
    ctx.font = '600 13px monospace';
    const tw = ctx.measureText(txt).width;
    ctx.fillStyle = 'rgba(13, 11, 16, 0.92)';
    ctx.beginPath();
    ctx.roundRect(mx - tw / 2 - 8, my - 13, tw + 16, 26, 6);
    ctx.fill();
    ctx.strokeStyle = '#6fe3b0';
    ctx.stroke();
    ctx.fillStyle = '#6fe3b0';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(txt, mx, my);
  }
  ctx.restore();
}

export function renderToPngDataUrl(
  project: MapProject,
  floor: MapFloor,
  assets: Record<string, StoredAsset>,
  options?: { scale?: number; hideKpSecrets?: boolean; showKpSecretFrames?: boolean }
): string {
  const scale = options?.scale || 1;
  const hide = options?.hideKpSecrets ?? true;
  const c = document.createElement('canvas');
  c.width = Math.round(project.width * scale);
  c.height = Math.round(project.height * scale);
  const g = c.getContext('2d');
  if (!g) return '';
  g.scale(scale, scale);
  renderMapScene(g, {
    project,
    floor,
    assets,
    isExport: true,
    hideKpSecrets: hide,
    showKpSecretFrames: !!options?.showKpSecretFrames,
    secretFilter: hide ? 'public_only' : 'all'
  });
  return c.toDataURL('image/png');
}

/**
 * Renders each hidden secret group on the floor as a cropped transparent PNG patch
 * with normalized 0..1 coordinates so COC Tool can toggle each secret room on/off
 * cleanly with ZERO Fog-of-War spoiler hint to players.
 */
export function renderSecretAreaPatches(
  project: MapProject,
  floor: MapFloor,
  assets: Record<string, StoredAsset>
): RenderedSecretPatch[] {
  const groups = listSecretGroups(floor);
  const out: RenderedSecretPatch[] = [];
  const W = Math.max(1, project.width);
  const H = Math.max(1, project.height);
  const r4 = (n: number) => Math.round(n * 10000) / 10000;

  for (let i = 0; i < groups.length; i++) {
    const name = groups[i];
    const bounds = computeSecretGroupBounds(floor, name, W, H);
    if (!bounds) continue;
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(bounds.w));
    c.height = Math.max(1, Math.round(bounds.h));
    const g = c.getContext('2d');
    if (!g) continue;
    g.translate(-bounds.x, -bounds.y);
    renderMapScene(g, {
      project,
      floor,
      assets,
      isExport: true,
      hideKpSecrets: false,
      secretFilter: { onlyGroup: name },
      transparentBg: true
    });
    const slug = encodeURIComponent(name).replace(/[^a-zA-Z0-9]/g, '').slice(0, 16) || `g${i}`;
    out.push({
      id: `sec_${slug}_${i}`,
      name,
      x: r4(bounds.x / W),
      y: r4(bounds.y / H),
      w: r4(bounds.w / W),
      h: r4(bounds.h / H),
      data: c.toDataURL('image/png')
    });
  }
  return out;
}
