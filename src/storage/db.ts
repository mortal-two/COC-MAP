import { ExportBundle, MapProject, StoredAsset, uid } from '../model/types';
import {
  isPluginHostActive,
  vaultDeleteAsset,
  vaultDeleteProject,
  vaultLoadAssets,
  vaultLoadProjects,
  vaultSaveAsset,
  vaultSaveProject
} from '../bridge/pluginHost';

const DB_NAME = 'coc_map_studio_v2';
const DB_VERSION = 1;
const STORE_PROJECTS = 'projects';
const STORE_ASSETS = 'assets';

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_PROJECTS)) {
        db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_ASSETS)) {
        db.createObjectStore(STORE_ASSETS, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getAllFromStore<T>(storeName: string): Promise<T[]> {
  try {
    const db = await openDb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const req = tx.objectStore(storeName).getAll();
      req.onsuccess = () => resolve((req.result as T[]) || []);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

async function putInStore<T>(storeName: string, item: T): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).put(item);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Fallback ignored in private mode
  }
}

async function deleteFromStore(storeName: string, id: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      tx.objectStore(storeName).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // ignore
  }
}

export async function loadAllProjects(): Promise<MapProject[]> {
  const local = await getAllFromStore<MapProject>(STORE_PROJECTS);
  const remote = isPluginHostActive() ? await vaultLoadProjects() : null;
  if (!remote) {
    return local.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  }
  const merged = new Map<string, MapProject>();
  for (const p of local) merged.set(p.id, p);
  for (const p of remote) {
    const prev = merged.get(p.id);
    if (!prev || (p.updatedAt || 0) >= (prev.updatedAt || 0)) {
      merged.set(p.id, p);
      void putInStore(STORE_PROJECTS, p);
    }
  }
  // Backfill any newer local-only projects to host disk vault
  const remoteMap = new Map(remote.map((p) => [p.id, p]));
  for (const p of merged.values()) {
    const r = remoteMap.get(p.id);
    if (!r || (p.updatedAt || 0) > (r.updatedAt || 0)) {
      void vaultSaveProject(p);
    }
  }
  return Array.from(merged.values()).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export async function saveProject(project: MapProject): Promise<void> {
  await putInStore(STORE_PROJECTS, project);
  void vaultSaveProject(project);
}

export async function deleteProject(id: string): Promise<void> {
  await deleteFromStore(STORE_PROJECTS, id);
  void vaultDeleteProject(id);
}

export async function loadAllAssets(): Promise<StoredAsset[]> {
  const local = await getAllFromStore<StoredAsset>(STORE_ASSETS);
  const remote = isPluginHostActive() ? await vaultLoadAssets() : null;
  if (!remote) {
    return local.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
  }
  const merged = new Map<string, StoredAsset>();
  for (const a of local) merged.set(a.id, a);
  for (const a of remote) {
    if (!merged.has(a.id)) {
      merged.set(a.id, a);
      void putInStore(STORE_ASSETS, a);
    }
  }
  const remoteIds = new Set(remote.map((a) => a.id));
  for (const a of merged.values()) {
    if (!remoteIds.has(a.id)) void vaultSaveAsset(a);
  }
  return Array.from(merged.values()).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
}

export async function saveAsset(asset: StoredAsset): Promise<void> {
  await putInStore(STORE_ASSETS, asset);
  void vaultSaveAsset(asset);
}

export async function deleteAsset(id: string): Promise<void> {
  await deleteFromStore(STORE_ASSETS, id);
  void vaultDeleteAsset(id);
}

export function compressImageFile(
  file: File,
  kind: 'prop' | 'underlay'
): Promise<StoredAsset> {
  const maxSide = kind === 'underlay' ? 2400 : 900;
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('文件读取失败'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('图片解码失败'));
      img.onload = () => {
        const iw = img.naturalWidth || 1;
        const ih = img.naturalHeight || 1;
        const scale = Math.min(1, maxSide / Math.max(iw, ih));
        const w = Math.max(1, Math.round(iw * scale));
        const h = Math.max(1, Math.round(ih * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('无法创建画布'));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        const preferPng = kind === 'prop' || file.type === 'image/png' || file.type === 'image/webp';
        const dataUrl = preferPng
          ? canvas.toDataURL('image/webp', 0.92)
          : canvas.toDataURL('image/jpeg', 0.88);
        const cleanName = file.name.replace(/\.[^.]+$/, '').slice(0, 32) || '未命名图片';
        resolve({
          id: uid(kind === 'underlay' ? 'bg' : 'img'),
          name: cleanName,
          kind,
          dataUrl,
          width: w,
          height: h,
          createdAt: Date.now()
        });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function collectUsedAssetIds(projects: MapProject[]): Set<string> {
  const used = new Set<string>();
  for (const p of projects) {
    for (const f of p.floors) {
      if (f.underlay?.assetId) used.add(f.underlay.assetId);
      for (const obj of f.objects) {
        if (obj.assetId) used.add(obj.assetId);
      }
    }
  }
  return used;
}

export function createExportBundle(projects: MapProject[], allAssets: StoredAsset[]): ExportBundle {
  const used = collectUsedAssetIds(projects);
  return {
    __type: 'coc-map-project',
    __ver: 2,
    exportedAt: new Date().toISOString(),
    projects,
    assets: allAssets.filter((a) => used.has(a.id))
  };
}
