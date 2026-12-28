import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PLUGIN_ROOT = path.resolve(__dirname, '..');
const DIST_DIR = path.join(PLUGIN_ROOT, 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8'
};

function isLocalReq(req) {
  const ip = (req && req.socket && req.socket.remoteAddress) || '';
  return ip === '127.0.0.1' || ip === '::1' || ip === '::ffff:127.0.0.1';
}

function sendJson(res, status, obj) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(JSON.stringify(obj));
}

function sendHtml(res, status, html) {
  res.writeHead(status, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(html);
}

function readJsonBody(req, maxBytes = 24 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > maxBytes) {
        req.destroy();
        reject(new Error('payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function safeId(raw) {
  const s = String(raw || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(s)) return null;
  return s;
}

function extractHostScenario(hostApi, roomName) {
  const rooms = hostApi.getHostRooms() || [];
  const targetRoom = roomName || (rooms[0] && rooms[0].room) || 'main';
  const snap = hostApi.getHostRoomSnapshot(targetRoom);
  const view = (snap && snap.view) || {};

  const seenLoc = new Set();
  const locations = [];
  const pushLoc = (l, revealedFallback) => {
    if (!l || !l.id || seenLoc.has(l.id)) return;
    seenLoc.add(l.id);
    locations.push({
      id: String(l.id),
      name: String(l.name || '未命名地点').slice(0, 60),
      parent: l.parent ? String(l.parent) : null,
      desc: String(l.desc || l.pub || '').slice(0, 160),
      revealed: revealedFallback !== undefined ? !!revealedFallback : !!l.revealed,
      hasMap: !!(l.map && l.map.imgId)
    });
  };
  if (Array.isArray(view.locations)) {
    view.locations.forEach((l) => pushLoc(l, l.revealed !== undefined ? l.revealed : true));
  }
  if (view.privateViews && typeof view.privateViews === 'object') {
    Object.values(view.privateViews).forEach((pv) => {
      if (pv && Array.isArray(pv.locations)) {
        pv.locations.forEach((l) => pushLoc(l, false));
      }
    });
  }

  const seenClue = new Set();
  const clues = [];
  const pushClue = (c, revealedFallback) => {
    if (!c || !c.id || seenClue.has(c.id)) return;
    seenClue.add(c.id);
    clues.push({
      id: String(c.id),
      title: String(c.title || c.name || '未命名线索').slice(0, 60),
      revealed: revealedFallback !== undefined ? !!revealedFallback : !!c.revealed
    });
  };
  if (Array.isArray(view.clues)) {
    view.clues.forEach((c) => pushClue(c, c.revealed !== undefined ? c.revealed : true));
  }
  if (view.privateViews && typeof view.privateViews === 'object') {
    Object.values(view.privateViews).forEach((pv) => {
      if (pv && Array.isArray(pv.clues)) {
        pv.clues.forEach((c) => pushClue(c, false));
      }
    });
  }

  const npcs = Array.isArray(view.npcs)
    ? view.npcs.slice(0, 80).map((n) => ({
        id: String(n.id || ''),
        name: String(n.name || '未知NPC').slice(0, 48),
        role: String(n.role || '').slice(0, 60)
      }))
    : [];

  return {
    ok: true,
    room: targetRoom,
    rooms,
    title: String(view.title || targetRoom || '未命名团本').slice(0, 80),
    locations,
    clues,
    npcs
  };
}

function serveDistFile(res, subPath) {
  const rel = subPath === '/' || subPath === '' ? 'index.html' : subPath.replace(/^\/+/, '');
  let decoded;
  try {
    decoded = decodeURIComponent(rel);
  } catch {
    return false;
  }
  if (!decoded || !/^[\w./-]+$/.test(decoded) || decoded.includes('..') || decoded.startsWith('/')) {
    return false;
  }
  const rootResolved = path.resolve(DIST_DIR);
  const full = path.resolve(rootResolved, decoded);
  if (!full.startsWith(rootResolved + path.sep)) return false;
  const ext = path.extname(full).toLowerCase();
  if (!MIME[ext]) return false;
  try {
    const stat = fs.statSync(full);
    if (!stat.isFile()) return false;
    const data = fs.readFileSync(full);
    res.writeHead(200, {
      'Content-Type': MIME[ext],
      'Cache-Control': 'no-cache'
    });
    res.end(data);
    return true;
  } catch {
    return false;
  }
}

export function mountPlugin(hostApi) {
  if (!hostApi || hostApi.hostId !== 'LAN-coc-tool') {
    throw new Error('COC-MAP 插件需要挂载在 LAN-coc-tool 宿主服务器上');
  }

  const projectsDir = path.join(hostApi.dataDir, 'projects');
  const assetsDir = path.join(hostApi.dataDir, 'assets');
  fs.mkdirSync(projectsDir, { recursive: true });
  fs.mkdirSync(assetsDir, { recursive: true });

  const listJsonDir = (dir) => {
    const items = [];
    for (const name of fs.readdirSync(dir)) {
      if (!name.endsWith('.json')) continue;
      try {
        items.push(JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8')));
      } catch {
        // skip corrupted file
      }
    }
    return items;
  };

  hostApi.registerHttpHandler(async (req, res, { urlObj, subPath }) => {
    // Strictly guard KP-only studio & host scenario APIs to loopback
    if (!isLocalReq(req)) {
      if (subPath.startsWith('/api/')) {
        return sendJson(res, 403, { ok: false, error: 'coc-map plugin is local KP only' });
      }
      return sendHtml(
        res,
        403,
        '<!doctype html><meta charset="utf-8"><title>COC-MAP</title><body style="background:#151019;color:#e7ddcf;font-family:sans-serif;display:grid;place-items:center;min-height:100vh;margin:0"><div style="text-align:center;max-width:420px;padding:24px;border:1px solid #3a2c44;border-radius:12px;background:#1c1522"><h2 style="color:#e6c877;margin-top:0">🗺 COC-MAP 制图工坊</h2><p style="color:#9c8ba6;line-height:1.7">制图工坊仅限守密人（KP）在本机使用。<br>请返回跑团助手查看 KP 投放的实时互动地图。</p></div></body>'
      );
    }

    // 1. Host discovery & plugin capabilities
    if (req.method === 'GET' && subPath === '/api/host-info') {
      return sendJson(res, 200, {
        ok: true,
        mode: 'plugin',
        hostId: hostApi.hostId,
        hostName: hostApi.hostName,
        hostVersion: hostApi.hostVersion,
        pluginId: hostApi.pluginId,
        mountPath: hostApi.mountPath,
        port: hostApi.getPort(),
        rooms: hostApi.getHostRooms(),
        lanAddresses: hostApi.getLanAddresses(),
        vaultReady: true
      });
    }

    // 2. Live KP room scenario reader (title, locations, clues, NPCs)
    if (req.method === 'GET' && subPath === '/api/host-scenario') {
      const room = urlObj.searchParams.get('room') || '';
      return sendJson(res, 200, extractHostScenario(hostApi, room));
    }

    // 3. Persistent disk vault for map projects (survives browser cache eviction)
    if (subPath === '/api/vault/projects' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, items: listJsonDir(projectsDir) });
    }
    const projMatch = /^\/api\/vault\/projects\/([^/]+)$/.exec(subPath);
    if (projMatch) {
      const id = safeId(decodeURIComponent(projMatch[1]));
      if (!id) return sendJson(res, 400, { ok: false, error: 'invalid project id' });
      const filePath = path.join(projectsDir, `${id}.json`);
      if (req.method === 'PUT') {
        try {
          const body = await readJsonBody(req);
          if (!body || body.id !== id) return sendJson(res, 400, { ok: false, error: 'project id mismatch' });
          fs.writeFileSync(filePath, JSON.stringify(body), 'utf8');
          return sendJson(res, 200, { ok: true, id });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err.message || 'bad project json' });
        }
      }
      if (req.method === 'DELETE') {
        try {
          fs.rmSync(filePath, { force: true });
        } catch {
          // ignore
        }
        return sendJson(res, 200, { ok: true, id });
      }
    }

    // 4. Persistent disk vault for custom uploaded sprites & module underlays
    if (subPath === '/api/vault/assets' && req.method === 'GET') {
      return sendJson(res, 200, { ok: true, items: listJsonDir(assetsDir) });
    }
    const assetMatch = /^\/api\/vault\/assets\/([^/]+)$/.exec(subPath);
    if (assetMatch) {
      const id = safeId(decodeURIComponent(assetMatch[1]));
      if (!id) return sendJson(res, 400, { ok: false, error: 'invalid asset id' });
      const filePath = path.join(assetsDir, `${id}.json`);
      if (req.method === 'PUT') {
        try {
          const body = await readJsonBody(req);
          if (!body || body.id !== id) return sendJson(res, 400, { ok: false, error: 'asset id mismatch' });
          fs.writeFileSync(filePath, JSON.stringify(body), 'utf8');
          return sendJson(res, 200, { ok: true, id });
        } catch (err) {
          return sendJson(res, 400, { ok: false, error: err.message || 'bad asset json' });
        }
      }
      if (req.method === 'DELETE') {
        try {
          fs.rmSync(filePath, { force: true });
        } catch {
          // ignore
        }
        return sendJson(res, 200, { ok: true, id });
      }
    }

    // 5. Static frontend assets from dist/
    if (req.method === 'GET') {
      if (serveDistFile(res, subPath)) return;
      if (!fs.existsSync(path.join(DIST_DIR, 'index.html'))) {
        return sendHtml(
          res,
          503,
          '<!doctype html><meta charset="utf-8"><title>COC-MAP 尚未构建</title><body style="background:#151019;color:#e7ddcf;font-family:sans-serif;display:grid;place-items:center;min-height:100vh;margin:0"><div style="max-width:480px;padding:24px;border:1px solid #3a2c44;border-radius:12px;background:#1c1522"><h2 style="color:#e6c877;margin-top:0">COC-MAP 前端尚未构建</h2><p style="color:#9c8ba6;line-height:1.7">请在 COC-MAP 目录执行 <code>npm install &amp;&amp; npm run build</code> 生成 <code>dist/</code> 后刷新本页。</p></div></body>'
        );
      }
    }

    return sendJson(res, 404, { ok: false, error: 'not found' });
  });

  hostApi.log(`已就绪（硬盘云库目录：${hostApi.dataDir}）`);
}
