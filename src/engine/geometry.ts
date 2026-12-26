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

/** Find the closest wall to snap a door/window onto */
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
    const res = distToSegment(pt.x, pt.y, w.x1, w.y1, w.x2, w.y2);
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
    const dx = cand.x2 - cand.x1;
    const dy = cand.y2 - cand.y1;
    const len = Math.hypot(dx, dy);
    if (len < 6) continue;
    const ux = dx / len;
    const uy = dy / len;

    // Collect intervals [t0, t1] along candidate already covered by collinear existing walls
    const covered: Array<[number, number]> = [];
    for (const ex of result) {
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
      const d = distToSegment(wx, wy, w.x1, w.y1, w.x2, w.y2);
      if (d.dist <= Math.max(10, w.thickness / 2 + 6)) {
        return { type: 'wall', id: w.id };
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
    if (item) { item.x1 += dx; item.y1 += dy; item.x2 += dx; item.y2 += dy; }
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
