import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');
const releaseDir = path.join(projectRoot, 'release');
const outZipPath = path.join(releaseDir, 'COC-MAP-plugin.zip');

const skipBuild = process.argv.includes('--skip-build');

if (!skipBuild) {
  console.log('[plugin-zip] 1/2 正在构建生产静态产物 (npm run build)...');
  const build =
    process.platform === 'win32'
      ? spawnSync(process.env.ComSpec || 'cmd.exe', ['/d', '/s', '/c', 'npm run build'], {
          cwd: projectRoot,
          stdio: 'inherit'
        })
      : spawnSync('npm', ['run', 'build'], {
          cwd: projectRoot,
          stdio: 'inherit'
        });
  if (build.status !== 0) {
    console.error('[plugin-zip] 构建失败，已中止打包。');
    process.exit(build.status || 1);
  }
}

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error(`[plugin-zip] 找不到 dist/index.html，请先运行 npm run build`);
  process.exit(1);
}

// Standard CRC-32 table
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function collectFiles(absPath, zipPrefix, out) {
  const st = fs.statSync(absPath);
  if (st.isDirectory()) {
    for (const entry of fs.readdirSync(absPath)) {
      collectFiles(path.join(absPath, entry), `${zipPrefix}/${entry}`, out);
    }
  } else if (st.isFile()) {
    out.push({ absPath, zipName: zipPrefix.replace(/\\/g, '/') });
  }
}

function buildZipBuffer(fileList) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    (Math.floor(now.getSeconds() / 2) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const item of fileList) {
    const raw = fs.readFileSync(item.absPath);
    const nameBuf = Buffer.from(item.zipName, 'utf8');
    const ext = path.extname(item.absPath).toLowerCase();
    // Already-compressed formats use STORE (0); text/js/css/json/html use DEFLATE (8)
    const alreadyCompressed = ['.png', '.jpg', '.jpeg', '.webp', '.woff2', '.zip'].includes(ext);
    const method = alreadyCompressed ? 0 : 8;
    const comp = method === 8 ? zlib.deflateRawSync(raw, { level: 9 }) : raw;
    const crc = crc32(raw);

    const lh = Buffer.alloc(30 + nameBuf.length);
    lh.writeUInt32LE(0x04034b50, 0);
    lh.writeUInt16LE(20, 4);
    lh.writeUInt16LE(0x0800, 6); // UTF-8
    lh.writeUInt16LE(method, 8);
    lh.writeUInt16LE(dosTime, 10);
    lh.writeUInt16LE(dosDate, 12);
    lh.writeUInt32LE(crc, 14);
    lh.writeUInt32LE(comp.length, 18);
    lh.writeUInt32LE(raw.length, 22);
    lh.writeUInt16LE(nameBuf.length, 26);
    lh.writeUInt16LE(0, 28);
    nameBuf.copy(lh, 30);

    localParts.push(lh, comp);

    const ch = Buffer.alloc(46 + nameBuf.length);
    ch.writeUInt32LE(0x02014b50, 0);
    ch.writeUInt16LE(20, 4);
    ch.writeUInt16LE(20, 6);
    ch.writeUInt16LE(0x0800, 8);
    ch.writeUInt16LE(method, 10);
    ch.writeUInt16LE(dosTime, 12);
    ch.writeUInt16LE(dosDate, 14);
    ch.writeUInt32LE(crc, 16);
    ch.writeUInt32LE(comp.length, 20);
    ch.writeUInt32LE(raw.length, 24);
    ch.writeUInt16LE(nameBuf.length, 28);
    ch.writeUInt16LE(0, 30);
    ch.writeUInt16LE(0, 32);
    ch.writeUInt16LE(0, 34);
    ch.writeUInt16LE(0, 36);
    ch.writeUInt32LE(0, 38);
    ch.writeUInt32LE(offset, 42);
    nameBuf.copy(ch, 46);
    centralParts.push(ch);

    offset += lh.length + comp.length;
  }

  const centralBuf = Buffer.concat(centralParts);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(fileList.length, 8);
  eocd.writeUInt16LE(fileList.length, 10);
  eocd.writeUInt32LE(centralBuf.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralBuf, eocd]);
}

console.log('[plugin-zip] 2/2 正在打包免编译插件包 (COC-MAP-plugin.zip)...');
const files = [];
collectFiles(path.join(projectRoot, 'plugin.json'), 'COC-MAP/plugin.json', files);
collectFiles(path.join(projectRoot, 'plugin'), 'COC-MAP/plugin', files);
collectFiles(distDir, 'COC-MAP/dist', files);
if (fs.existsSync(path.join(projectRoot, 'README.md'))) {
  collectFiles(path.join(projectRoot, 'README.md'), 'COC-MAP/README.md', files);
}

fs.mkdirSync(releaseDir, { recursive: true });
const zipBuf = buildZipBuffer(files);
fs.writeFileSync(outZipPath, zipBuf);
console.log(
  `[plugin-zip] 完成！共打包 ${files.length} 个文件 -> ${outZipPath}（${(zipBuf.length / 1024 / 1024).toFixed(2)} MB）`
);
