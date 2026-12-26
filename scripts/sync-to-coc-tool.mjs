import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');
const distDir = path.join(projectRoot, 'dist');

const argIdx = process.argv.indexOf('--target');
const targetDir = path.resolve(
  (argIdx >= 0 && process.argv[argIdx + 1]) ||
    process.env.COC_TOOL_MAP_STUDIO_DIR ||
    path.join(projectRoot, '..', 'coc小工具', 'apps', 'desktop', 'src', 'renderer', 'map-studio')
);

const parentDir = path.dirname(targetDir);
if (!fs.existsSync(parentDir)) {
  console.error(`[sync:tool] 找不到目标目录的父目录：${parentDir}`);
  console.error('可通过环境变量 COC_TOOL_MAP_STUDIO_DIR 或 --target <目录> 指定 coc小工具 的 renderer/map-studio 路径。');
  process.exit(1);
}

console.log('[sync:tool] 1/2 正在构建 COC-MAP 生产包 (npm run build)...');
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
  console.error('[sync:tool] 构建失败，已中止同步。');
  process.exit(build.status || 1);
}

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error(`[sync:tool] 未找到构建产物：${path.join(distDir, 'index.html')}`);
  process.exit(1);
}

console.log(`[sync:tool] 2/2 正在同步静态产物到 ${targetDir} ...`);
fs.rmSync(targetDir, { recursive: true, force: true });
fs.cpSync(distDir, targetDir, { recursive: true });

function countStats(dir) {
  let files = 0;
  let bytes = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = countStats(full);
      files += sub.files;
      bytes += sub.bytes;
    } else {
      files += 1;
      bytes += fs.statSync(full).size;
    }
  }
  return { files, bytes };
}

const stats = countStats(targetDir);
console.log(
  `[sync:tool] 完成！共同步 ${stats.files} 个文件（${(stats.bytes / 1024 / 1024).toFixed(2)} MB）到 coc小工具。`
);
