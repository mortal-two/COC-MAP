export interface CutoutOptions {
  /** Euclidean RGB distance threshold (10..100, default 36) */
  tolerance?: number;
  /** Also remove enclosed matching-color holes (e.g. chair backs, iron bars) */
  removeInnerHoles?: boolean;
  /** Feather 1-2px border halo and despill background color bleed */
  softEdge?: boolean;
  /** Crop transparent outer margins tightly */
  crop?: boolean;
  /** Optional explicit background RGB; auto-detected from image borders if omitted */
  bgColor?: [number, number, number];
}

export interface CutoutPixelResult {
  detectedBg: [number, number, number];
  removedPixels: number;
  totalPixels: number;
  cropRect: { x: number; y: number; w: number; h: number };
}

export interface CutoutImageResult {
  dataUrl: string;
  width: number;
  height: number;
  detectedBg: [number, number, number];
  removedRatio: number;
}

/**
 * Samples opaque border & corner pixels and picks the dominant cluster average
 * so even if part of an object touches one edge, the true solid backdrop is detected.
 */
export function detectBorderColor(
  data: Uint8ClampedArray,
  width: number,
  height: number
): [number, number, number] {
  const buckets = new Map<string, { count: number; r: number; g: number; b: number }>();

  const sample = (x: number, y: number, weight = 1) => {
    const idx = (y * width + x) * 4;
    if (data[idx + 3] < 20) return;
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const key = `${r >> 4}_${g >> 4}_${b >> 4}`;
    const entry = buckets.get(key);
    if (entry) {
      entry.count += weight;
      entry.r += r * weight;
      entry.g += g * weight;
      entry.b += b * weight;
    } else {
      buckets.set(key, { count: weight, r: r * weight, g: g * weight, b: b * weight });
    }
  };

  // Corners weighted more heavily
  const corners: Array<[number, number]> = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1]
  ];
  for (const [cx, cy] of corners) {
    if (cx >= 0 && cy >= 0) sample(cx, cy, 4);
  }

  const stepX = Math.max(1, Math.floor(width / 48));
  const stepY = Math.max(1, Math.floor(height / 48));
  for (let x = 0; x < width; x += stepX) {
    sample(x, 0, 1);
    sample(x, height - 1, 1);
  }
  for (let y = 0; y < height; y += stepY) {
    sample(0, y, 1);
    sample(width - 1, y, 1);
  }

  let best: { count: number; r: number; g: number; b: number } | null = null;
  for (const b of buckets.values()) {
    if (!best || b.count > best.count) best = b;
  }
  if (!best || best.count === 0) return [255, 255, 255];
  return [
    Math.round(best.r / best.count),
    Math.round(best.g / best.count),
    Math.round(best.b / best.count)
  ];
}

/**
 * In-place solid-background flood-fill removal with soft anti-aliased fringe & tight crop calc.
 */
export function cutoutPixels(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  opts: CutoutOptions = {}
): CutoutPixelResult {
  const tolerance = Math.max(6, Math.min(140, opts.tolerance ?? 36));
  const removeInnerHoles = !!opts.removeInnerHoles;
  const softEdge = opts.softEdge !== false;
  const crop = opts.crop !== false;
  const totalPixels = width * height;

  const detectedBg = opts.bgColor ?? detectBorderColor(data, width, height);
  const [br, bg, bb] = detectedBg;
  const tolSq = tolerance * tolerance * 3; // scale RGB Euclidean threshold intuitively (0..255 per channel)

  const colorDistSq = (idx4: number): number => {
    const dr = data[idx4] - br;
    const dg = data[idx4 + 1] - bg;
    const db = data[idx4 + 2] - bb;
    return dr * dr + dg * dg + db * db;
  };

  const bgMask = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const trySeed = (x: number, y: number) => {
    const p = y * width + x;
    if (bgMask[p]) return;
    const idx4 = p * 4;
    if (data[idx4 + 3] < 12 || colorDistSq(idx4) <= tolSq) {
      bgMask[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    trySeed(x, 0);
    trySeed(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    trySeed(0, y);
    trySeed(width - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const x = p % width;
    const y = (p - x) / width;

    if (x > 0) trySeed(x - 1, y);
    if (x + 1 < width) trySeed(x + 1, y);
    if (y > 0) trySeed(x, y - 1);
    if (y + 1 < height) trySeed(x, y + 1);
  }

  if (removeInnerHoles) {
    const innerTolSq = tolSq * 0.56;
    for (let p = 0; p < totalPixels; p++) {
      if (bgMask[p]) continue;
      const idx4 = p * 4;
      if (data[idx4 + 3] >= 12 && colorDistSq(idx4) <= innerTolSq) {
        bgMask[p] = 1;
      }
    }
  }

  let removedPixels = 0;
  for (let p = 0; p < totalPixels; p++) {
    if (bgMask[p]) {
      data[p * 4 + 3] = 0;
      removedPixels++;
    }
  }

  // Soften 2px boundary fringe & mildly unmix background color bleed
  if (softEdge && removedPixels > 0 && removedPixels < totalPixels) {
    const fringeMask = new Uint8Array(totalPixels);
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        const p = row + x;
        if (bgMask[p]) continue;
        let nearBg = 0;
        for (let dy = -1; dy <= 1 && !nearBg; dy++) {
          const ny = y + dy;
          if (ny < 0 || ny >= height) continue;
          const nrow = ny * width;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx;
            if (nx < 0 || nx >= width) continue;
            if (bgMask[nrow + nx]) {
              nearBg = 1;
              break;
            }
          }
        }
        if (nearBg) fringeMask[p] = 1;
      }
    }

    const tolLinear = Math.sqrt(tolSq);
    const outerBand = tolLinear * 1.75;
    for (let p = 0; p < totalPixels; p++) {
      if (!fringeMask[p]) continue;
      const idx4 = p * 4;
      const a = data[idx4 + 3];
      if (a === 0) continue;
      const dist = Math.sqrt(colorDistSq(idx4));
      if (dist < outerBand) {
        const t = Math.max(0, Math.min(1, (dist - tolLinear * 0.55) / Math.max(1, outerBand - tolLinear * 0.55)));
        data[idx4 + 3] = Math.round(a * t);
        // Subtle despill: pull edge color slightly away from background tint
        if (t > 0.12 && t < 0.92) {
          const pull = (1 - t) * 0.45;
          data[idx4] = Math.max(0, Math.min(255, Math.round((data[idx4] - br * pull) / (1 - pull))));
          data[idx4 + 1] = Math.max(0, Math.min(255, Math.round((data[idx4 + 1] - bg * pull) / (1 - pull))));
          data[idx4 + 2] = Math.max(0, Math.min(255, Math.round((data[idx4 + 2] - bb * pull) / (1 - pull))));
        }
      }
    }
  }

  let cropRect = { x: 0, y: 0, w: width, h: height };
  if (crop) {
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) {
        if (data[(row + x) * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX >= minX && maxY >= minY) {
      const pad = 3;
      const x0 = Math.max(0, minX - pad);
      const y0 = Math.max(0, minY - pad);
      const x1 = Math.min(width - 1, maxX + pad);
      const y1 = Math.min(height - 1, maxY + pad);
      cropRect = { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    }
  }

  return { detectedBg, removedPixels, totalPixels, cropRect };
}

/** Browser Canvas wrapper: loads a data URL, runs solid background cutout, and outputs transparent WebP. */
export function removeSolidBackground(
  sourceDataUrl: string,
  opts: CutoutOptions = {}
): Promise<CutoutImageResult> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onerror = () => reject(new Error('图片加载失败，无法执行抠图'));
    img.onload = () => {
      const w = img.naturalWidth || 1;
      const h = img.naturalHeight || 1;
      const cv = document.createElement('canvas');
      cv.width = w;
      cv.height = h;
      const ctx = cv.getContext('2d', { willReadFrequently: true });
      if (!ctx) {
        reject(new Error('无法创建画布上下文'));
        return;
      }
      ctx.drawImage(img, 0, 0, w, h);
      const imgData = ctx.getImageData(0, 0, w, h);
      const res = cutoutPixels(imgData.data, w, h, opts);
      ctx.putImageData(imgData, 0, 0);

      let outCanvas = cv;
      const { x, y, w: cw, h: ch } = res.cropRect;
      if (cw !== w || ch !== h) {
        const cropped = document.createElement('canvas');
        cropped.width = cw;
        cropped.height = ch;
        const cctx = cropped.getContext('2d');
        if (cctx) {
          cctx.drawImage(cv, x, y, cw, ch, 0, 0, cw, ch);
          outCanvas = cropped;
        }
      }

      const dataUrl = outCanvas.toDataURL('image/webp', 0.92);
      resolve({
        dataUrl,
        width: outCanvas.width,
        height: outCanvas.height,
        detectedBg: res.detectedBg,
        removedRatio: res.totalPixels > 0 ? res.removedPixels / res.totalPixels : 0
      });
    };
    img.src = sourceDataUrl;
  });
}
