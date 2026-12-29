import {
  MapFloor,
  MapObject,
  MapPath,
  MapZone,
  PointLight,
  RoomRect,
  SelectionRef,
  TextLabel,
  WallOpening,
  WallSegment
} from '../model/types';

export interface Point {
  x: number;
  y: number;
}

export interface AlignmentGuide {
  axis: 'x' | 'y';
  pos: number;
  from: number;
  to: number;
}

export interface BoundsBox {
  x: number;
  y: number;
  w: number;
  h: number;
  cx: number;
  cy: number;
}

export function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

export function snapValue(v: number, gridSize: number, enabled: boolean): number {
  if (!enabled || gridSize <= 1) return Math.round(v);
  return Math.round(v / gridSize) * gridSize;
}

export function snapPoint(p: Point, gridSize: number, enabled: boolean): Point {
  return {
    x: snapValue(p.x, gridSize, enabled),
    y: snapValue(p.y, gridSize, enabled)
  };
}

export function distToSegment(px: number, py: number, x1: number, y1: number, x2: number, y2: number): {
  dist: number;
  projX: number;
  projY: number;
  t: number;
  angle: number;
} {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return { dist: Math.hypot(px - x1, py - y1), projX: x1, projY: y1, t: 0, angle: 0 };
  }
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return {
    dist: Math.hypot(px - projX, py - projY),
    projX,
    projY,
    t,
    angle: Math.atan2(dy, dx)
  };
}

/** Samples points along a wall (2 points if straight, steps+1 points along quadratic Bezier if curved) */
export function sampleWallPoints(w: WallSegment, steps = 20): Point[] {
  if (!w.curve) {
    return [
      { x: w.x1, y: w.y1 },
      { x: w.x2, y: w.y2 }
    ];
  }
  const pts: Point[] = [];
  const { x1, y1, x2, y2 } = w;
  const { cx, cy } = w.curve;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const mt = 1 - t;
    pts.push({
      x: mt * mt * x1 + 2 * mt * t * cx + t * t * x2,
      y: mt * mt * y1 + 2 * mt * t * cy + t * t * y2
    });
  }
  return pts;
}

/** Generates 8 smooth quadratic-Bezier arc walls tightly approximating an ellipse/circle room */
export function createEllipseWalls(
  x: number,
  y: number,
  w: number,
  h: number,
  thickness: number,
  style: WallSegment['style'],
  makeId: () => string
): WallSegment[] {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = Math.max(10, w / 2);
  const ry = Math.max(10, h / 2);
  const segs = 8;
  const step = (Math.PI * 2) / segs;
  const k = 1 / Math.cos(step / 2);
  const walls: WallSegment[] = [];
  for (let i = 0; i < segs; i++) {
    const a0 = i * step;
    const a1 = (i + 1) * step;
    const am = (a0 + a1) / 2;
    walls.push({
      id: makeId(),
      x1: Math.round(cx + rx * Math.cos(a0)),
      y1: Math.round(cy + ry * Math.sin(a0)),
      x2: Math.round(cx + rx * Math.cos(a1)),
      y2: Math.round(cy + ry * Math.sin(a1)),
      curve: {
        cx: Math.round(cx + rx * k * Math.cos(am)),
        cy: Math.round(cy + ry * k * Math.sin(am))
      },
      thickness,
      style
    });
  }
  return walls;
}

/** Find the closest wall (straight or curved) to snap a door/window onto */
export function snapOpeningToWalls(
  pt: Point,
  walls: WallSegment[],
  maxDist = 34
): { x: number; y: number; angle: number; wallId: string | null } {
  let bestDist = maxDist;
  let best: { x: number; y: number; angle: number; wallId: string | null } = {
    x: pt.x,
    y: pt.y,
    angle: 0,
    wallId: null
  };
  for (const w of walls) {
    const pts = sampleWallPoints(w, w.curve ? 24 : 1);
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const res = distToSegment(pt.x, pt.y, a.x, a.y, b.x, b.y);
      if (res.dist < bestDist) {
        bestDist = res.dist;
        best = {
          x: Math.round(res.projX),
          y: Math.round(res.projY),
          angle: res.angle,
          wallId: w.id
        };
      }
    }
  }
  return best;
}

/**
 * Chaikin corner-cutting subdivision for organic smooth paths & ponds.
 * Preserves endpoints on open paths; smooths all corners on closed polygons.
 */
export function sampleSmoothPoints(points: Point[], closed: boolean, iterations = 3): Point[] {
  if (points.length < 3) return points;
  let pts = points.map((p) => ({ x: p.x, y: p.y }));
  for (let it = 0; it < iterations; it++) {
    const next: Point[] = [];
    if (closed) {
      const n = pts.length;
      for (let i = 0; i < n; i++) {
        const a = pts[i];
        const b = pts[(i + 1) % n];
        next.push(
          { x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 },
          { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 }
        );
      }
    } else {
      next.push(pts[0]);
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        next.push(
          { x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 },
          { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 }
        );
      }
      next.push(pts[pts.length - 1]);
    }
    pts = next;
  }
  return pts;
}

/**
 * Adds candidate walls to existingWalls while automatically deduplicating & trimming
 * collinear overlapping wall segments (so adjacent rooms never create double-stacked shared walls!).
 */
export function addWallsDeduplicated(existingWalls: WallSegment[], candidates: WallSegment[]): WallSegment[] {
  const result = existingWalls.slice();
  const EPS = 4; // px tolerance for collinearity

  for (const cand of candidates) {
    if (cand.curve) {
      result.push(cand);
      continue;
    }
    const dx = cand.x2 - cand.x1;
    const dy = cand.y2 - cand.y1;
    const len = Math.hypot(dx, dy);
    if (len < 6) continue;
    const ux = dx / len;
    const uy = dy / len;

    // Collect intervals [t0, t1] along candidate already covered by collinear existing straight walls
    const covered: Array<[number, number]> = [];
    for (const ex of result) {
      if (ex.curve) continue;
      const exDx = ex.x2 - ex.x1;
      const exDy = ex.y2 - ex.y1;
      const exLen = Math.hypot(exDx, exDy);
      if (exLen < 2) continue;
      // Check parallel (cross product near 0)
      const cross = Math.abs(ux * (exDy / exLen) - uy * (exDx / exLen));
      if (cross > 0.03) continue;
      // Check perpendicular distance from ex.x1, ex.y1 to candidate line
      const perp = Math.abs((ex.x1 - cand.x1) * -uy + (ex.y1 - cand.y1) * ux);
      if (perp > EPS) continue;
      // Project ex endpoints onto candidate [0, len]
      const p1 = (ex.x1 - cand.x1) * ux + (ex.y1 - cand.y1) * uy;
      const p2 = (ex.x2 - cand.x1) * ux + (ex.y2 - cand.y1) * uy;
      const lo = clamp(Math.min(p1, p2), 0, len);
      const hi = clamp(Math.max(p1, p2), 0, len);
      if (hi - lo > 2) covered.push([lo, hi]);
    }

    if (covered.length === 0) {
      result.push(cand);
      continue;
    }

    // Merge covered intervals and keep only uncovered sub-segments
    covered.sort((a, b) => a[0] - b[0]);
    const merged: Array<[number, number]> = [];
    for (const iv of covered) {
      const last = merged[merged.length - 1];
      if (!last || iv[0] > last[1] + 2) {
        merged.push([iv[0], iv[1]]);
      } else {
        last[1] = Math.max(last[1], iv[1]);
      }
    }

    let cursor = 0;
    let partIdx = 0;
    const emit = (s: number, e: number) => {
      if (e - s < 8) return;
      result.push({
        ...cand,
        id: partIdx === 0 ? cand.id : `${cand.id}_p${partIdx}`,
        x1: Math.round(cand.x1 + ux * s),
        y1: Math.round(cand.y1 + uy * s),
        x2: Math.round(cand.x1 + ux * e),
        y2: Math.round(cand.y1 + uy * e)
      });
      partIdx++;
    };
    for (const [lo, hi] of merged) {
      emit(cursor, lo);
      cursor = Math.max(cursor, hi);
    }
    emit(cursor, len);
  }
  return result;
}

export function pointInPolygon(pt: Point, polygon: Point[]): boolean {
  if (polygon.length < 3) return false;
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersect =
      yi > pt.y !== yj > pt.y &&
      pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function polygonCentroid(points: Point[]): Point {
  if (!points.length) return { x: 0, y: 0 };
  let sx = 0, sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / points.length, y: sy / points.length };
}

export function roomBounds(r: RoomRect): { x: number; y: number; w: number; h: number } {
  if (r.points && r.points.length >= 3) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of r.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  return { x: r.x, y: r.y, w: r.w, h: r.h };
}

export function pointInRoom(pt: Point, r: RoomRect, margin = 0): boolean {
  if (r.shape === 'ellipse') {
    const cx = r.x + r.w / 2;
    const cy = r.y + r.h / 2;
    const rx = Math.max(1, r.w / 2 + margin);
    const ry = Math.max(1, r.h / 2 + margin);
    const nx = (pt.x - cx) / rx;
    const ny = (pt.y - cy) / ry;
    return nx * nx + ny * ny <= 1;
  }
  if (r.points && r.points.length >= 3) {
    if (pointInPolygon(pt, r.points)) return true;
    if (margin > 0) {
      for (let i = 0; i < r.points.length; i++) {
        const a = r.points[i];
        const b = r.points[(i + 1) % r.points.length];
        if (distToSegment(pt.x, pt.y, a.x, a.y, b.x, b.y).dist <= margin) return true;
      }
    }
    return false;
  }
  return pt.x >= r.x - margin && pt.x <= r.x + r.w + margin && pt.y >= r.y - margin && pt.y <= r.y + r.h + margin;
}

export function toLocalObjectPoint(obj: MapObject, wx: number, wy: number): Point {
  const rad = (-obj.rotation * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const dx = wx - obj.x;
  const dy = wy - obj.y;
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}

export function objectCorners(obj: MapObject): Point[] {
  const rad = (obj.rotation * Math.PI) / 180;
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const hw = obj.w / 2;
  const hh = obj.h / 2;
  const pts = [
    { x: -hw, y: -hh },
    { x: hw, y: -hh },
    { x: hw, y: hh },
    { x: -hw, y: hh }
  ];
  return pts.map((p) => ({
    x: obj.x + p.x * c - p.y * s,
    y: obj.y + p.x * s + p.y * c
  }));
}

export function hitTestFloor(floor: MapFloor, wx: number, wy: number): SelectionRef | null {
  if (floor.layers.labels) {
    for (let i = floor.labels.length - 1; i >= 0; i--) {
      const lb = floor.labels[i];
      const hw = Math.max(36, lb.text.length * lb.fontSize * 0.48 + 14);
      const hh = lb.fontSize * 0.8 + 8;
      if (Math.abs(wx - lb.x) <= hw && Math.abs(wy - lb.y) <= hh) {
        return { type: 'label', id: lb.id };
      }
    }
  }

  if (floor.layers.lights) {
    for (let i = floor.lights.length - 1; i >= 0; i--) {
      const lt = floor.lights[i];
      if (Math.hypot(wx - lt.x, wy - lt.y) <= 18) {
        return { type: 'light', id: lt.id };
      }
    }
  }

  if (floor.layers.walls) {
    for (let i = floor.openings.length - 1; i >= 0; i--) {
      const op = floor.openings[i];
      const c = Math.cos(-op.angle);
      const s = Math.sin(-op.angle);
      const dx = wx - op.x;
      const dy = wy - op.y;
      const lx = dx * c - dy * s;
      const ly = dx * s + dy * c;
      if (Math.abs(lx) <= op.width / 2 + 8 && Math.abs(ly) <= 18) {
        return { type: 'opening', id: op.id };
      }
    }
  }

  if (floor.layers.objects) {
    for (let i = floor.objects.length - 1; i >= 0; i--) {
      const obj = floor.objects[i];
      const lp = toLocalObjectPoint(obj, wx, wy);
      if (Math.abs(lp.x) <= obj.w / 2 + 4 && Math.abs(lp.y) <= obj.h / 2 + 4) {
        return { type: 'object', id: obj.id };
      }
    }
  }

  if (floor.layers.walls) {
    for (let i = floor.walls.length - 1; i >= 0; i--) {
      const w = floor.walls[i];
      const pts = sampleWallPoints(w, w.curve ? 20 : 1);
      const hitTol = Math.max(10, w.thickness / 2 + 6);
      for (let j = 0; j < pts.length - 1; j++) {
        const d = distToSegment(wx, wy, pts[j].x, pts[j].y, pts[j + 1].x, pts[j + 1].y);
        if (d.dist <= hitTol) {
          return { type: 'wall', id: w.id };
        }
      }
    }
  }

  if (floor.layers.paths) {
    for (let i = floor.paths.length - 1; i >= 0; i--) {
      const path = floor.paths[i];
      const pts = path.smooth ? sampleSmoothPoints(path.points, false, 2) : path.points;
      for (let j = 0; j < pts.length - 1; j++) {
        const a = pts[j];
        const b = pts[j + 1];
        const d = distToSegment(wx, wy, a.x, a.y, b.x, b.y);
        if (d.dist <= Math.max(10, path.width / 2 + 6)) {
          return { type: 'path', id: path.id };
        }
      }
    }
  }

  if (floor.layers.rooms) {
    for (let i = floor.rooms.length - 1; i >= 0; i--) {
      const r = floor.rooms[i];
      if (pointInRoom({ x: wx, y: wy }, r)) {
        return { type: 'room', id: r.id };
      }
    }
  }

  if (floor.layers.zones) {
    for (let i = floor.zones.length - 1; i >= 0; i--) {
      const z = floor.zones[i];
      const pts = z.smooth ? sampleSmoothPoints(z.points, true, 2) : z.points;
      if (pointInPolygon({ x: wx, y: wy }, pts)) {
        return { type: 'zone', id: z.id };
      }
    }
  }

  return null;
}

/** Finds all visible entities whose center/anchor lies inside the marquee rectangle */
export function selectEntitiesInBox(
  floor: MapFloor,
  x0: number,
  y0: number,
  x1: number,
  y1: number
): SelectionRef[] {
  const minX = Math.min(x0, x1);
  const maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1);
  const maxY = Math.max(y0, y1);
  const inBox = (x: number, y: number) => x >= minX && x <= maxX && y >= minY && y <= maxY;
  const out: SelectionRef[] = [];

  if (floor.layers.objects) {
    for (const o of floor.objects) if (inBox(o.x, o.y)) out.push({ type: 'object', id: o.id });
  }
  if (floor.layers.walls) {
    for (const op of floor.openings) if (inBox(op.x, op.y)) out.push({ type: 'opening', id: op.id });
    for (const w of floor.walls) if (inBox((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2)) out.push({ type: 'wall', id: w.id });
  }
  if (floor.layers.rooms) {
    for (const r of floor.rooms) {
      const b = roomBounds(r);
      if (inBox(b.x + b.w / 2, b.y + b.h / 2)) out.push({ type: 'room', id: r.id });
    }
  }
  if (floor.layers.paths) {
    for (const p of floor.paths) {
      if (p.points.length && p.points.some((pt) => inBox(pt.x, pt.y))) out.push({ type: 'path', id: p.id });
    }
  }
  if (floor.layers.zones) {
    for (const z of floor.zones) {
      const c = polygonCentroid(z.points);
      if (z.points.length && inBox(c.x, c.y)) out.push({ type: 'zone', id: z.id });
    }
  }
  if (floor.layers.lights) {
    for (const lt of floor.lights) if (inBox(lt.x, lt.y)) out.push({ type: 'light', id: lt.id });
  }
  if (floor.layers.labels) {
    for (const lb of floor.labels) if (inBox(lb.x, lb.y)) out.push({ type: 'label', id: lb.id });
  }
  return out;
}

export function translateEntity(floor: MapFloor, ref: SelectionRef, dx: number, dy: number): void {
  if (ref.type === 'room') {
    const item = floor.rooms.find((r) => r.id === ref.id);
    if (item) {
      item.x += dx;
      item.y += dy;
      if (item.points) item.points = item.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy }));
    }
  } else if (ref.type === 'wall') {
    const item = floor.walls.find((w) => w.id === ref.id);
    if (item) {
      item.x1 += dx;
      item.y1 += dy;
      item.x2 += dx;
      item.y2 += dy;
      if (item.curve) {
        item.curve.cx += dx;
        item.curve.cy += dy;
      }
    }
  } else if (ref.type === 'opening') {
    const item = floor.openings.find((o) => o.id === ref.id);
    if (item) { item.x += dx; item.y += dy; }
  } else if (ref.type === 'object') {
    const item = floor.objects.find((o) => o.id === ref.id);
    if (item) { item.x += dx; item.y += dy; }
  } else if (ref.type === 'path') {
    const item = floor.paths.find((p) => p.id === ref.id);
    if (item) { item.points = item.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })); }
  } else if (ref.type === 'zone') {
    const item = floor.zones.find((z) => z.id === ref.id);
    if (item) { item.points = item.points.map((pt) => ({ x: pt.x + dx, y: pt.y + dy })); }
  } else if (ref.type === 'light') {
    const item = floor.lights.find((l) => l.id === ref.id);
    if (item) { item.x += dx; item.y += dy; }
  } else if (ref.type === 'label') {
    const item = floor.labels.find((l) => l.id === ref.id);
    if (item) { item.x += dx; item.y += dy; }
  }
}

export function getEntityByRef(
  floor: MapFloor,
  ref: SelectionRef | null
): RoomRect | WallSegment | WallOpening | MapObject | MapPath | MapZone | PointLight | TextLabel | null {
  if (!ref) return null;
  switch (ref.type) {
    case 'room': return floor.rooms.find((x) => x.id === ref.id) || null;
    case 'wall': return floor.walls.find((x) => x.id === ref.id) || null;
    case 'opening': return floor.openings.find((x) => x.id === ref.id) || null;
    case 'object': return floor.objects.find((x) => x.id === ref.id) || null;
    case 'path': return floor.paths.find((x) => x.id === ref.id) || null;
    case 'zone': return floor.zones.find((x) => x.id === ref.id) || null;
    case 'light': return floor.lights.find((x) => x.id === ref.id) || null;
    case 'label': return floor.labels.find((x) => x.id === ref.id) || null;
  }
}

export function isEntityLocked(floor: MapFloor, ref: SelectionRef): boolean {
  const ent = getEntityByRef(floor, ref) as { locked?: boolean } | null;
  return !!ent?.locked;
}

export function getEntityGroupId(floor: MapFloor, ref: SelectionRef): string | undefined {
  const ent = getEntityByRef(floor, ref) as { groupId?: string } | null;
  const g = (ent?.groupId || '').trim();
  return g || undefined;
}

/** Collects all entity refs belonging to any groupId referenced by `refs` */
export function expandGroupSelections(floor: MapFloor, refs: SelectionRef[]): SelectionRef[] {
  const groups = new Set<string>();
  for (const r of refs) {
    const g = getEntityGroupId(floor, r);
    if (g) groups.add(g);
  }
  if (groups.size === 0) return refs;
  const seen = new Set<string>();
  const out: SelectionRef[] = [];
  const push = (ref: SelectionRef) => {
    const k = `${ref.type}:${ref.id}`;
    if (!seen.has(k)) {
      seen.add(k);
      out.push(ref);
    }
  };
  for (const r of refs) push(r);
  const scan = <T extends { id: string; groupId?: string }>(arr: T[], type: SelectionRef['type']) => {
    for (const item of arr) {
      if (item.groupId && groups.has(item.groupId)) push({ type, id: item.id });
    }
  };
  scan(floor.rooms, 'room');
  scan(floor.walls, 'wall');
  scan(floor.openings, 'opening');
  scan(floor.objects, 'object');
  scan(floor.paths, 'path');
  scan(floor.zones, 'zone');
  scan(floor.lights, 'light');
  scan(floor.labels, 'label');
  return out;
}

export function getEntityBounds(floor: MapFloor, ref: SelectionRef): BoundsBox | null {
  if (ref.type === 'object') {
    const o = floor.objects.find((x) => x.id === ref.id);
    if (!o) return null;
    const cs = objectCorners(o);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const c of cs) {
      if (c.x < minX) minX = c.x;
      if (c.y < minY) minY = c.y;
      if (c.x > maxX) maxX = c.x;
      if (c.y > maxY) maxY = c.y;
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY, cx: o.x, cy: o.y };
  }
  if (ref.type === 'room') {
    const r = floor.rooms.find((x) => x.id === ref.id);
    if (!r) return null;
    const b = roomBounds(r);
    return { ...b, cx: b.x + b.w / 2, cy: b.y + b.h / 2 };
  }
  if (ref.type === 'wall') {
    const w = floor.walls.find((x) => x.id === ref.id);
    if (!w) return null;
    const pts = sampleWallPoints(w, w.curve ? 10 : 1);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }
  if (ref.type === 'opening') {
    const op = floor.openings.find((x) => x.id === ref.id);
    if (!op) return null;
    return { x: op.x - op.width / 2, y: op.y - 8, w: op.width, h: 16, cx: op.x, cy: op.y };
  }
  if (ref.type === 'light') {
    const lt = floor.lights.find((x) => x.id === ref.id);
    if (!lt) return null;
    return { x: lt.x - 10, y: lt.y - 10, w: 20, h: 20, cx: lt.x, cy: lt.y };
  }
  if (ref.type === 'label') {
    const lb = floor.labels.find((x) => x.id === ref.id);
    if (!lb) return null;
    const hw = Math.max(32, lb.text.length * lb.fontSize * 0.45);
    const hh = lb.fontSize * 0.7;
    return { x: lb.x - hw, y: lb.y - hh, w: hw * 2, h: hh * 2, cx: lb.x, cy: lb.y };
  }
  if (ref.type === 'path' || ref.type === 'zone') {
    const pts = ref.type === 'path'
      ? floor.paths.find((x) => x.id === ref.id)?.points
      : floor.zones.find((x) => x.id === ref.id)?.points;
    if (!pts || !pts.length) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }
  return null;
}

/**
 * Computes smart alignment snap delta & visual guide lines when moving entities.
 * Compares moving selection's left/center/right & top/center/bottom against other visible entities + canvas center.
 */
export function computeSmartGuides(
  floor: MapFloor,
  movingRefs: SelectionRef[],
  dx: number,
  dy: number,
  canvasW: number,
  canvasH: number,
  threshold = 7
): { snapDx: number; snapDy: number; guides: AlignmentGuide[] } {
  if (!movingRefs.length) return { snapDx: dx, snapDy: dy, guides: [] };
  const movingKeys = new Set(movingRefs.map((r) => `${r.type}:${r.id}`));

  let mMinX = Infinity, mMinY = Infinity, mMaxX = -Infinity, mMaxY = -Infinity;
  for (const r of movingRefs) {
    const b = getEntityBounds(floor, r);
    if (!b) continue;
    if (b.x < mMinX) mMinX = b.x;
    if (b.y < mMinY) mMinY = b.y;
    if (b.x + b.w > mMaxX) mMaxX = b.x + b.w;
    if (b.y + b.h > mMaxY) mMaxY = b.y + b.h;
  }
  if (!isFinite(mMinX)) return { snapDx: dx, snapDy: dy, guides: [] };

  const curMinX = mMinX + dx;
  const curMaxX = mMaxX + dx;
  const curCx = (curMinX + curMaxX) / 2;
  const curMinY = mMinY + dy;
  const curMaxY = mMaxY + dy;
  const curCy = (curMinY + curMaxY) / 2;

  const candX: Array<{ pos: number; from: number; to: number }> = [
    { pos: canvasW / 2, from: 0, to: canvasH }
  ];
  const candY: Array<{ pos: number; from: number; to: number }> = [
    { pos: canvasH / 2, from: 0, to: canvasW }
  ];

  const addRefCandidates = (ref: SelectionRef) => {
    if (movingKeys.has(`${ref.type}:${ref.id}`)) return;
    const b = getEntityBounds(floor, ref);
    if (!b) return;
    candX.push(
      { pos: b.x, from: b.y, to: b.y + b.h },
      { pos: b.cx, from: b.y, to: b.y + b.h },
      { pos: b.x + b.w, from: b.y, to: b.y + b.h }
    );
    candY.push(
      { pos: b.y, from: b.x, to: b.x + b.w },
      { pos: b.cy, from: b.x, to: b.x + b.w },
      { pos: b.y + b.h, from: b.x, to: b.x + b.w }
    );
  };

  if (floor.layers.objects) floor.objects.forEach((o) => addRefCandidates({ type: 'object', id: o.id }));
  if (floor.layers.rooms) floor.rooms.forEach((r) => addRefCandidates({ type: 'room', id: r.id }));
  if (floor.layers.lights) floor.lights.forEach((l) => addRefCandidates({ type: 'light', id: l.id }));
  if (floor.layers.labels) floor.labels.forEach((l) => addRefCandidates({ type: 'label', id: l.id }));

  let bestDx = 0;
  let bestXDist = threshold + 0.01;
  let bestXGuide: AlignmentGuide | null = null;
  const moveXs = [curMinX, curCx, curMaxX];
  for (const c of candX) {
    for (const mx of moveXs) {
      const diff = c.pos - mx;
      const dist = Math.abs(diff);
      if (dist < bestXDist) {
        bestXDist = dist;
        bestDx = diff;
        bestXGuide = {
          axis: 'x',
          pos: c.pos,
          from: Math.min(c.from, curMinY) - 18,
          to: Math.max(c.to, curMaxY) + 18
        };
      }
    }
  }

  let bestDy = 0;
  let bestYDist = threshold + 0.01;
  let bestYGuide: AlignmentGuide | null = null;
  const moveYs = [curMinY, curCy, curMaxY];
  for (const c of candY) {
    for (const my of moveYs) {
      const diff = c.pos - my;
      const dist = Math.abs(diff);
      if (dist < bestYDist) {
        bestYDist = dist;
        bestDy = diff;
        bestYGuide = {
          axis: 'y',
          pos: c.pos,
          from: Math.min(c.from, curMinX) - 18,
          to: Math.max(c.to, curMaxX) + 18
        };
      }
    }
  }

  const guides: AlignmentGuide[] = [];
  if (bestXGuide) guides.push(bestXGuide);
  if (bestYGuide) guides.push(bestYGuide);
  return {
    snapDx: dx + bestDx,
    snapDy: dy + bestDy,
    guides
  };
}
