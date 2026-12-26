import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import react from '@vitejs/plugin-react';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const spritesDir = path.join(projectRoot, 'public', 'sprites');
const releaseDir = path.join(projectRoot, 'release');
const outHtmlPath = path.join(releaseDir, 'COC-MAP-便携版.html');

function encodeSpritesAsDataUrls() {
  const pngFiles = fs
    .readdirSync(spritesDir)
    .filter((name) => name.endsWith('.png'))
    .sort();

  // Prefer high-quality transparent WebP via Pillow (~75% smaller than PNG)
  const pyScript = `
import base64, io, json, sys
from pathlib import Path
from PIL import Image, features

if not features.check("webp"):
    sys.exit(2)

root = Path(sys.argv[1])
out = {}
for p in sorted(root.glob("*.png")):
    im = Image.open(p).convert("RGBA")
    buf = io.BytesIO()
    im.save(buf, format="WEBP", quality=86, method=4)
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    out[p.stem] = "data:image/webp;base64," + b64
sys.stdout.write(json.dumps(out, separators=(",", ":")))
`;

  for (const pyBin of process.platform === 'win32' ? ['python', 'python3'] : ['python3', 'python']) {
    const res = spawnSync(pyBin, ['-c', pyScript, spritesDir], {
      encoding: 'utf8',
      maxBuffer: 40 * 1024 * 1024
    });
    if (res.status === 0 && res.stdout && res.stdout.startsWith('{')) {
      const map = JSON.parse(res.stdout);
      return { map, format: 'WebP (q=86, alpha)' };
    }
  }

  // Fallback: inline original PNGs directly (zero external dependency)
  const map = {};
  for (const file of pngFiles) {
    const id = file.replace(/\.png$/i, '');
    const b64 = fs.readFileSync(path.join(spritesDir, file)).toString('base64');
    map[id] = `data:image/png;base64,${b64}`;
  }
  return { map, format: 'PNG (raw fallback)' };
}

function escapeInlineTag(content, tagName) {
  const re = new RegExp(`</${tagName}`, 'gi');
  return content.replace(re, `<\\/${tagName}`);
}

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'coc-map-portable-'));
  try {
    console.log('[portable] 1/3 正在构建免模块单文件 JS/CSS (Vite IIFE)...');
    await build({
      configFile: false,
      root: projectRoot,
      base: './',
      plugins: [react()],
      publicDir: false,
      define: {
        'process.env.NODE_ENV': JSON.stringify('production')
      },
      build: {
        outDir: tmpDir,
        emptyOutDir: true,
        sourcemap: false,
        cssCodeSplit: false,
        assetsInlineLimit: 100 * 1024 * 1024,
        rollupOptions: {
          input: path.join(projectRoot, 'src', 'main.tsx'),
          output: {
            format: 'iife',
            name: 'CocMapApp',
            inlineDynamicImports: true,
            entryFileNames: 'bundle.js',
            assetFileNames: 'bundle.[ext]'
          }
        }
      },
      logLevel: 'warn'
    });

    const jsPath = path.join(tmpDir, 'bundle.js');
    const cssPath = path.join(tmpDir, 'bundle.css');
    if (!fs.existsSync(jsPath)) {
      throw new Error(`未生成 bundle.js：${jsPath}`);
    }
    const jsCode = fs.readFileSync(jsPath, 'utf8');
    const cssCode = fs.existsSync(cssPath) ? fs.readFileSync(cssPath, 'utf8') : '';

    console.log('[portable] 2/3 正在内嵌 62 张手绘水彩贴图...');
    const { map: spriteMap, format } = encodeSpritesAsDataUrls();
    const spriteCount = Object.keys(spriteMap).length;
    const spriteJson = JSON.stringify(spriteMap);

    console.log(`[portable] 3/3 正在组装单文件离线 HTML（贴图格式：${format}，共 ${spriteCount} 张）...`);
    const html = `<!doctype html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>COC-MAP · 克苏鲁跑团场景制图工坊（离线便携版）</title>
    <style>${escapeInlineTag(cssCode, 'style')}</style>
  </head>
  <body>
    <div id="root"></div>
    <script>window.__COC_MAP_EMBEDDED_SPRITES__=${escapeInlineTag(spriteJson, 'script')};</script>
    <script>${escapeInlineTag(jsCode, 'script')}</script>
  </body>
</html>
`;

    fs.mkdirSync(releaseDir, { recursive: true });
    fs.writeFileSync(outHtmlPath, html, 'utf8');

    const sizeMb = (fs.statSync(outHtmlPath).size / 1024 / 1024).toFixed(2);
    console.log(`[portable] 完成！输出文件：${outHtmlPath}（${sizeMb} MB）`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('[portable] 打包失败：', err);
  process.exit(1);
});
