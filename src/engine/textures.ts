import { FloorMaterial, MapThemeId } from '../model/types';
import { THEMES } from '../model/themes';

const patternCache = new Map<string, CanvasPattern | null>();

function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getFloorPattern(
  ctx: CanvasRenderingContext2D,
  themeId: MapThemeId,
  material: FloorMaterial
): CanvasPattern | null {
  const key = `${themeId}:${material}`;
  if (patternCache.has(key)) return patternCache.get(key) || null;

  const theme = THEMES[themeId];
  const palette = theme.floors[material];
  const c = document.createElement('canvas');
  const size = material === 'parquet' || material === 'stone' ? 96 : 64;
  c.width = size;
  c.height = size;
  const g = c.getContext('2d');
  if (!g) return null;

  const rnd = seeded(themeId.length * 997 + material.charCodeAt(0) * 131 + material.length * 17);
  g.fillStyle = palette.base;
  g.fillRect(0, 0, size, size);

  if (material === 'wood') {
    const plankH = 16;
    for (let y = 0; y < size; y += plankH) {
      if ((y / plankH) % 2 === 1) {
        g.fillStyle = palette.alt;
        g.fillRect(0, y, size, plankH);
      }
      g.strokeStyle = palette.line;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, y + 0.5);
      g.lineTo(size, y + 0.5);
      const seam = ((y / plankH) * 23) % size;
      g.moveTo(seam + 0.5, y);
      g.lineTo(seam + 0.5, y + plankH);
      g.stroke();
    }
  } else if (material === 'parquet') {
    const step = 24;
    for (let y = 0; y < size; y += step) {
      for (let x = 0; x < size; x += step) {
        const horiz = ((x + y) / step) % 2 === 0;
        g.fillStyle = horiz ? palette.base : palette.alt;
        g.fillRect(x, y, step, step);
        g.strokeStyle = palette.line;
        g.lineWidth = 0.8;
        g.strokeRect(x + 0.5, y + 0.5, step - 1, step - 1);
        g.beginPath();
        if (horiz) {
          g.moveTo(x, y + step / 2);
          g.lineTo(x + step, y + step / 2);
        } else {
          g.moveTo(x + step / 2, y);
          g.lineTo(x + step / 2, y + step);
        }
        g.stroke();
      }
    }
  } else if (material === 'stone') {
    const blocks = [
      [0, 0, 48, 32],
      [48, 0, 48, 32],
      [0, 32, 32, 32],
      [32, 32, 64, 32],
      [0, 64, 56, 32],
      [56, 64, 40, 32]
    ];
    for (let i = 0; i < blocks.length; i++) {
      const [bx, by, bw, bh] = blocks[i];
      if (i % 2 === 1) {
        g.fillStyle = palette.alt;
        g.fillRect(bx, by, bw, bh);
      }
      g.strokeStyle = palette.line;
      g.lineWidth = 1.1;
      g.strokeRect(bx + 0.5, by + 0.5, bw - 1, bh - 1);
    }
  } else if (material === 'tile') {
    const s = 32;
    for (let y = 0; y < size; y += s) {
      for (let x = 0; x < size; x += s) {
        if (((x + y) / s) % 2 === 0) {
          g.fillStyle = palette.alt;
          g.fillRect(x, y, s, s);
        }
        g.strokeStyle = palette.line;
        g.lineWidth = 1;
        g.strokeRect(x + 0.5, y + 0.5, s - 1, s - 1);
      }
    }
  } else if (material === 'carpet') {
    g.strokeStyle = palette.line;
    g.lineWidth = 1;
    for (let i = -size; i < size * 2; i += 16) {
      g.beginPath();
      g.moveTo(i, 0);
      g.lineTo(i + size, size);
      g.moveTo(i + size, 0);
      g.lineTo(i, size);
      g.stroke();
    }
    g.fillStyle = palette.alt;
    for (let y = 8; y < size; y += 16) {
      for (let x = 8; x < size; x += 16) {
        g.fillRect(x - 1, y - 1, 2, 2);
      }
    }
  } else if (material === 'cobble') {
    g.strokeStyle = palette.line;
    g.lineWidth = 1;
    for (let row = 0; row < 4; row++) {
      const y = row * 16;
      const off = (row % 2) * 10;
      for (let x = -10; x < size + 10; x += 20) {
        g.fillStyle = rnd() > 0.5 ? palette.alt : palette.base;
        g.beginPath();
        g.roundRect(x + off + 1, y + 1, 18, 14, 4);
        g.fill();
        g.stroke();
      }
    }
  } else if (material === 'water') {
    g.strokeStyle = palette.line;
    g.lineWidth = 1.2;
    for (let y = 8; y < size; y += 16) {
      g.beginPath();
      for (let x = 0; x <= size; x += 16) {
        g.moveTo(x, y);
        g.quadraticCurveTo(x + 8, y - 4, x + 16, y);
      }
      g.stroke();
    }
  } else if (material === 'grass' || material === 'dirt') {
    for (let i = 0; i < 45; i++) {
      const x = rnd() * size;
      const y = rnd() * size;
      g.fillStyle = rnd() > 0.5 ? palette.alt : palette.line;
      if (material === 'grass') {
        g.fillRect(x, y, 1.5, 4);
      } else {
        g.fillRect(x, y, 2.2, 2.2);
      }
    }
  }

  const pat = ctx.createPattern(c, 'repeat');
  patternCache.set(key, pat);
  return pat;
}

export function getWallHatchPattern(ctx: CanvasRenderingContext2D, themeId: MapThemeId): CanvasPattern | null {
  const key = `hatch:${themeId}`;
  if (patternCache.has(key)) return patternCache.get(key) || null;

  const theme = THEMES[themeId];
  const c = document.createElement('canvas');
  c.width = 12;
  c.height = 12;
  const g = c.getContext('2d');
  if (!g) return null;

  g.fillStyle = theme.wallFill;
  g.fillRect(0, 0, 12, 12);
  g.strokeStyle = theme.wallHatch;
  g.lineWidth = 1.4;
  g.beginPath();
  g.moveTo(-2, 10);
  g.lineTo(10, -2);
  g.moveTo(2, 14);
  g.lineTo(14, 2);
  g.stroke();

  const pat = ctx.createPattern(c, 'repeat');
  patternCache.set(key, pat);
  return pat;
}

export function getPaperGrainPattern(ctx: CanvasRenderingContext2D, themeId: MapThemeId): CanvasPattern | null {
  const key = `grain:${themeId}`;
  if (patternCache.has(key)) return patternCache.get(key) || null;

  const theme = THEMES[themeId];
  const c = document.createElement('canvas');
  const sz = theme.scenic ? 128 : 96;
  c.width = sz;
  c.height = sz;
  const g = c.getContext('2d');
  if (!g) return null;

  const rnd = seeded(themeId.charCodeAt(0) * 733 + themeId.length * 97 + sz);
  if (themeId === 'meadow') {
    for (let i = 0; i < 24; i++) {
      const x = rnd() * sz, y = rnd() * sz, r = 10 + rnd() * 22;
      g.fillStyle = rnd() > 0.5 ? 'rgba(92, 114, 42, 0.22)' : 'rgba(132, 148, 62, 0.18)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 420; i++) {
      const x = rnd() * sz, y = rnd() * sz, h = 2 + rnd() * 4;
      g.fillStyle = rnd() > 0.48 ? 'rgba(54, 68, 22, 0.24)' : 'rgba(148, 166, 76, 0.20)';
      g.fillRect(x, y, 1.3, h);
    }
  } else if (themeId === 'autumn') {
    for (let i = 0; i < 26; i++) {
      const x = rnd() * sz, y = rnd() * sz, r = 10 + rnd() * 24;
      g.fillStyle = rnd() > 0.5 ? 'rgba(154, 96, 42, 0.22)' : 'rgba(104, 78, 36, 0.22)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 300; i++) {
      const x = rnd() * sz, y = rnd() * sz;
      g.fillStyle = rnd() > 0.7 ? 'rgba(186, 88, 36, 0.34)' : 'rgba(72, 48, 20, 0.22)';
      g.fillRect(x, y, 2, 3);
    }
  } else if (themeId === 'night_rain') {
    for (let i = 0; i < 24; i++) {
      const x = rnd() * sz, y = rnd() * sz, r = 12 + rnd() * 24;
      g.fillStyle = rnd() > 0.5 ? 'rgba(22, 34, 42, 0.30)' : 'rgba(66, 88, 98, 0.18)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // Fine diagonal rain shimmer streaks
    g.strokeStyle = 'rgba(168, 206, 224, 0.12)';
    g.lineWidth = 1;
    for (let i = 0; i < 65; i++) {
      const x = rnd() * sz, y = rnd() * sz;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x - 3, y + 8); g.stroke();
    }
  } else if (themeId === 'coastal') {
    for (let i = 0; i < 28; i++) {
      const x = rnd() * sz, y = rnd() * sz, r = 12 + rnd() * 24;
      g.fillStyle = rnd() > 0.5 ? 'rgba(64, 84, 76, 0.24)' : 'rgba(136, 154, 146, 0.16)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    for (let i = 0; i < 320; i++) {
      const x = rnd() * sz, y = rnd() * sz;
      g.fillStyle = rnd() > 0.5 ? 'rgba(42, 56, 50, 0.22)' : 'rgba(164, 182, 174, 0.16)';
      g.fillRect(x, y, 1.5, 3);
    }
  } else if (themeId === 'snow') {
    for (let i = 0; i < 24; i++) {
      const x = rnd() * sz, y = rnd() * sz, r = 14 + rnd() * 26;
      g.fillStyle = rnd() > 0.5 ? 'rgba(176, 198, 214, 0.26)' : 'rgba(255, 255, 255, 0.32)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    g.strokeStyle = 'rgba(136, 166, 188, 0.18)';
    g.lineWidth = 1.4;
    for (let y = 14; y < sz; y += 26) {
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(sz * 0.3, y - 5, sz * 0.7, y + 5, sz, y); g.stroke();
    }
  } else if (themeId === 'desert') {
    for (let i = 0; i < 22; i++) {
      const x = rnd() * sz, y = rnd() * sz, r = 12 + rnd() * 24;
      g.fillStyle = rnd() > 0.5 ? 'rgba(182, 134, 74, 0.22)' : 'rgba(232, 198, 142, 0.22)';
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    }
    // Wind-rippled sand dunes
    g.strokeStyle = 'rgba(146, 98, 44, 0.20)';
    g.lineWidth = 1.6;
    for (let y = 10; y < sz; y += 20) {
      g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(sz * 0.35, y + 6, sz * 0.65, y - 6, sz, y); g.stroke();
    }
  } else {
    g.fillStyle = theme.paperGrain;
    for (let i = 0; i < 160; i++) {
      const x = rnd() * sz, y = rnd() * sz, r = 0.6 + rnd() * 1.4;
      g.fillRect(x, y, r, r);
    }
  }

  const pat = ctx.createPattern(c, 'repeat');
  patternCache.set(key, pat);
  return pat;
}
