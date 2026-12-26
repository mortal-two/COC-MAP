import { MapThemeId } from '../model/types';
import { ThemePalette } from '../model/themes';

const spriteCache = new Map<string, HTMLImageElement | 'error'>();
const tintCanvasCache = new Map<string, HTMLCanvasElement>();
const listeners = new Set<() => void>();

export function onSpriteLoaded(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function notifyLoaded(): void {
  for (const cb of Array.from(listeners)) {
    try {
      cb();
    } catch {
      // ignore
    }
  }
}

export function getSpriteImage(symbolId: string): HTMLImageElement | null {
  const existing = spriteCache.get(symbolId);
  if (existing === 'error') return null;
  if (existing) {
    return existing.complete && existing.naturalWidth > 0 ? existing : null;
  }

  const embedded = (
    globalThis as { __COC_MAP_EMBEDDED_SPRITES__?: Record<string, string> }
  ).__COC_MAP_EMBEDDED_SPRITES__;
  const src = embedded?.[symbolId] || `./sprites/${symbolId}.png`;

  const im = new Image();
  im.decoding = 'async';
  im.onload = () => notifyLoaded();
  im.onerror = () => {
    spriteCache.set(symbolId, 'error');
  };
  im.src = src;
  spriteCache.set(symbolId, im);
  return im.complete && im.naturalWidth > 0 ? im : null;
}

/** Pre-warm commonly visible sprites */
export function preloadSprites(ids: string[]): void {
  for (const id of ids) {
    getSpriteImage(id);
  }
}

/**
 * Returns an optionally tinted/theme-adapted canvas for a sprite image so
 * blueprint mode and custom tint swatches still look completely cohesive.
 */
export function getStyledSprite(
  symbolId: string,
  im: HTMLImageElement,
  themeId: MapThemeId,
  tint?: string
): HTMLImageElement | HTMLCanvasElement {
  if (!tint && themeId !== 'blueprint') return im;

  const key = `${symbolId}|${themeId}|${tint || ''}`;
  const cached = tintCanvasCache.get(key);
  if (cached) return cached;

  const w = im.naturalWidth || 128;
  const h = im.naturalHeight || 128;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  if (!g) return im;

  if (themeId === 'blueprint' && !tint) {
    g.filter = 'grayscale(100%) brightness(1.18) contrast(1.12)';
    g.drawImage(im, 0, 0, w, h);
    g.filter = 'none';
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = 'rgba(130, 205, 255, 0.42)';
    g.fillRect(0, 0, w, h);
  } else {
    g.drawImage(im, 0, 0, w, h);
    if (tint) {
      g.globalCompositeOperation = 'source-atop';
      g.fillStyle = tint;
      g.globalAlpha = 0.42;
      g.fillRect(0, 0, w, h);
    }
  }

  if (tintCanvasCache.size > 240) tintCanvasCache.clear();
  tintCanvasCache.set(key, c);
  return c;
}

/**
 * Draws a hand-painted PNG sprite centered at (0, 0) with optional theme/tint adaptation
 * and corner badge, falling back to a clean minimal frame while the PNG decodes.
 */
export function drawSprite(
  ctx: CanvasRenderingContext2D,
  symbolId: string,
  w: number,
  h: number,
  opts: { theme: ThemePalette; tint?: string; badge?: string }
): void {
  const { theme, tint, badge } = opts;
  const sp = getSpriteImage(symbolId);
  if (sp) {
    const styled = getStyledSprite(symbolId, sp, theme.id, tint);
    ctx.drawImage(styled, -w / 2, -h / 2, w, h);
  } else {
    ctx.save();
    ctx.fillStyle = tint || theme.symbolFill;
    ctx.globalAlpha = 0.35;
    ctx.strokeStyle = theme.symbolStroke;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.fillRect(-w / 2, -h / 2, w, h);
    ctx.strokeRect(-w / 2, -h / 2, w, h);
    ctx.restore();
  }

  if (badge) {
    const br = 12;
    const bx = w / 2 - 4;
    const by = -h / 2 + 4;
    ctx.save();
    ctx.shadowColor = 'transparent';
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fillStyle = theme.accent;
    ctx.fill();
    ctx.strokeStyle = theme.paperBg;
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = '#fff9eb';
    ctx.font = '700 11px "Georgia", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, bx, by + 1);
    ctx.restore();
  }
}
