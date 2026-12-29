import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FloorMaterial,
  MapFloor,
  MapMode,
  MapProject,
  OpeningKind,
  PathKind,
  SelectionRef,
  StoredAsset,
  ToolId,
  ZoneKind,
  uid
} from '../model/types';
import { createBlankProject, createEmptyFloor, createSampleProjects } from '../model/samples';
import {
  compressImageFile,
  createExportBundle,
  deleteAsset,
  deleteProject,
  loadAllAssets,
  loadAllProjects,
  saveAsset,
  saveProject
} from '../storage/db';
import { detectPluginHost, PluginHostInfo } from '../bridge/pluginHost';
import { getEntityByRef, isEntityLocked } from '../engine/geometry';

export interface ToolOptions {
  floorMaterial: FloorMaterial;
  roomShape: 'rect' | 'ellipse' | 'poly';
  roomAutoWalls: boolean;
  wallThickness: number;
  wallStyle: 'solid' | 'hatched' | 'dashed';
  wallCurved: boolean;
  smartGuides: boolean;
  openingKind: OpeningKind;
  openingWidth: number;
  symbolId: string;
  customAssetId: string | null;
  pathKind: PathKind;
  pathWidth: number;
  pathSmooth: boolean;
  zoneKind: ZoneKind;
  zoneSmooth: boolean;
  scatterSymbols: string[];
  scatterSpacing: number;
  scatterRandomScale: boolean;
  scatterRandomRotate: boolean;
  lightColor: string;
  lightRadius: number;
  labelStyle: 'room' | 'banner' | 'note' | 'kp_secret';
}

const MAX_HISTORY = 60;

function cloneProject(p: MapProject): MapProject {
  return JSON.parse(JSON.stringify(p));
}

export function useEditorStore() {
  const [projects, setProjects] = useState<MapProject[]>(() => createSampleProjects());
  const [activeProjectId, setActiveProjectId] = useState<string>(() => createSampleProjects()[0].id);
  const [assets, setAssets] = useState<Record<string, StoredAsset>>({});
  const [ready, setReady] = useState(false);

  const [tool, setTool] = useState<ToolId>('select');
  const [toolOpts, setToolOpts] = useState<ToolOptions>({
    floorMaterial: 'wood',
    roomShape: 'rect',
    roomAutoWalls: true,
    wallThickness: 12,
    wallStyle: 'hatched',
    wallCurved: false,
    smartGuides: true,
    openingKind: 'door',
    openingWidth: 54,
    symbolId: 'desk',
    customAssetId: null,
    pathKind: 'road',
    pathWidth: 20,
    pathSmooth: true,
    zoneKind: 'water',
    zoneSmooth: true,
    scatterSymbols: ['tree', 'ow_tree_flower', 'bush'],
    scatterSpacing: 72,
    scatterRandomScale: true,
    scatterRandomRotate: true,
    lightColor: '#ffbe66',
    lightRadius: 220,
    labelStyle: 'room'
  });

  const [selections, setSelections] = useState<SelectionRef[]>([]);
  const [aligningUnderlay, setAligningUnderlay] = useState(false);
  const [presenting, setPresenting] = useState(false);
  const [pluginHost, setPluginHost] = useState<PluginHostInfo | null>(null);
  const [toast, setToast] = useState<{ text: string; isError?: boolean } | null>(null);

  const undoStackRef = useRef<MapProject[]>([]);
  const redoStackRef = useRef<MapProject[]>([]);
  const [, bumpHistory] = useState(0);

  const selection = selections.length === 1 ? selections[0] : null;
  const setSelection = useCallback((ref: SelectionRef | null) => {
    setSelections(ref ? [ref] : []);
  }, []);

  const notify = useCallback((text: string, isError = false) => {
    setToast({ text, isError });
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // Detect optional LAN-coc-tool plugin host, then hydrate from IndexedDB (+ host disk vault when in plugin mode)
  useEffect(() => {
    let alive = true;
    (async () => {
      const hostInfo = await detectPluginHost();
      if (!alive) return;
      if (hostInfo) setPluginHost(hostInfo);
      const [loadedProjects, loadedAssets] = await Promise.all([loadAllProjects(), loadAllAssets()]);
      if (!alive) return;
      if (loadedProjects.length > 0) {
        setProjects(loadedProjects);
        setActiveProjectId(loadedProjects[0].id);
      } else {
        const samples = createSampleProjects();
        setProjects(samples);
        setActiveProjectId(samples[0].id);
        for (const sp of samples) void saveProject(sp);
      }
      const assetMap: Record<string, StoredAsset> = {};
      for (const a of loadedAssets) assetMap[a.id] = a;
      setAssets(assetMap);
      setReady(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  const project = useMemo(
    () => projects.find((p) => p.id === activeProjectId) || projects[0],
    [projects, activeProjectId]
  );

  const floor = useMemo(() => {
    if (!project) return createEmptyFloor('1F', 1);
    return project.floors.find((f) => f.id === project.activeFloorId) || project.floors[0];
  }, [project]);

  const onionFloor = useMemo(() => {
    if (!project || !project.onionSkin || project.floors.length < 2) return null;
    const sorted = [...project.floors].sort((a, b) => a.level - b.level);
    const idx = sorted.findIndex((f) => f.id === floor.id);
    if (idx > 0) return sorted[idx - 1];
    return sorted[idx + 1] || null;
  }, [project, floor]);

  const commitProject = useCallback(
    (updater: (draft: MapProject) => void, recordHistory = true) => {
      setProjects((prev) => {
        const cur = prev.find((p) => p.id === activeProjectId) || prev[0];
        if (!cur) return prev;
        if (recordHistory) {
          undoStackRef.current.push(cloneProject(cur));
          if (undoStackRef.current.length > MAX_HISTORY) undoStackRef.current.shift();
          redoStackRef.current = [];
          bumpHistory((n) => n + 1);
        }
        const next = cloneProject(cur);
        updater(next);
        next.updatedAt = Date.now();
        void saveProject(next);
        return prev.map((p) => (p.id === next.id ? next : p));
      });
    },
    [activeProjectId]
  );

  const commitFloor = useCallback(
    (updater: (f: MapFloor, p: MapProject) => void, recordHistory = true) => {
      commitProject((draft) => {
        const target = draft.floors.find((f) => f.id === draft.activeFloorId) || draft.floors[0];
        if (target) updater(target, draft);
      }, recordHistory);
    },
    [commitProject]
  );

  const undo = useCallback(() => {
    const prevSnap = undoStackRef.current.pop();
    if (!prevSnap) return;
    setProjects((prev) => {
      const cur = prev.find((p) => p.id === activeProjectId);
      if (cur) redoStackRef.current.push(cloneProject(cur));
      void saveProject(prevSnap);
      return prev.map((p) => (p.id === prevSnap.id ? prevSnap : p));
    });
    setSelections([]);
    bumpHistory((n) => n + 1);
  }, [activeProjectId]);

  const redo = useCallback(() => {
    const nextSnap = redoStackRef.current.pop();
    if (!nextSnap) return;
    setProjects((prev) => {
      const cur = prev.find((p) => p.id === activeProjectId);
      if (cur) undoStackRef.current.push(cloneProject(cur));
      void saveProject(nextSnap);
      return prev.map((p) => (p.id === nextSnap.id ? nextSnap : p));
    });
    setSelections([]);
    bumpHistory((n) => n + 1);
  }, [activeProjectId]);

  const switchProject = useCallback((id: string) => {
    setActiveProjectId(id);
    setSelections([]);
    setAligningUnderlay(false);
    setTool('select');
    undoStackRef.current = [];
    redoStackRef.current = [];
    bumpHistory((n) => n + 1);
  }, []);

  const createNewProject = useCallback(
    (mode: MapMode, name?: string) => {
      const p = createBlankProject(mode, name);
      setProjects((prev) => [p, ...prev]);
      setActiveProjectId(p.id);
      setSelections([]);
      setAligningUnderlay(false);
      setTool('select');
      undoStackRef.current = [];
      redoStackRef.current = [];
      void saveProject(p);
      notify(`已新建${mode === 'indoor' ? '室内平面图' : '绿野城镇大地图'}「${p.name}」`);
    },
    [notify]
  );

  const loadSampleTownMap = useCallback(() => {
    const samples = createSampleProjects();
    const townSample = samples.find((s) => s.mode === 'overworld') || samples[0];
    const copy: MapProject = { ...cloneProject(townSample), id: uid('prj'), updatedAt: Date.now() };
    setProjects((prev) => [copy, ...prev]);
    setActiveProjectId(copy.id);
    setSelections([]);
    setAligningUnderlay(false);
    setTool('select');
    void saveProject(copy);
    notify('已加载「鬼屋模组 · 绿野城镇大地图」示例');
  }, [notify]);

  const addDraftProject = useCallback(
    (draft: MapProject) => {
      setProjects((prev) => [draft, ...prev]);
      setActiveProjectId(draft.id);
      setSelections([]);
      setAligningUnderlay(false);
      setTool('select');
      undoStackRef.current = [];
      redoStackRef.current = [];
      bumpHistory((n) => n + 1);
      void saveProject(draft);
      notify(`已根据团本生成可编辑大地图「${draft.name}」`);
    },
    [notify]
  );

  const removeProject = useCallback(
    (id: string) => {
      setProjects((prev) => {
        if (prev.length <= 1) {
          notify('至少保留一张地图项目', true);
          return prev;
        }
        const rest = prev.filter((p) => p.id !== id);
        if (activeProjectId === id && rest[0]) setActiveProjectId(rest[0].id);
        void deleteProject(id);
        return rest;
      });
      setSelections([]);
    },
    [activeProjectId, notify]
  );

  const addFloor = useCallback(
    (name?: string, level?: number) => {
      commitProject((draft) => {
        const nextLvl =
          level !== undefined
            ? level
            : Math.max(...draft.floors.map((f) => f.level), 0) + 1;
        const label =
          name ||
          (nextLvl < 0 ? `B${Math.abs(nextLvl)} 地下层` : `${nextLvl}F 楼层`);
        const nf = createEmptyFloor(label, nextLvl);
        draft.floors.push(nf);
        draft.floors.sort((a, b) => a.level - b.level);
        draft.activeFloorId = nf.id;
      });
      setSelections([]);
    },
    [commitProject]
  );

  const removeFloor = useCallback(
    (floorId: string) => {
      commitProject((draft) => {
        if (draft.floors.length <= 1) return;
        draft.floors = draft.floors.filter((f) => f.id !== floorId);
        if (draft.activeFloorId === floorId) {
          draft.activeFloorId = draft.floors[0].id;
        }
      });
      setSelections([]);
    },
    [commitProject]
  );

  const renameFloor = useCallback(
    (floorId: string, name: string) => {
      const clean = name.trim();
      if (!clean) return;
      commitProject((draft) => {
        const target = draft.floors.find((f) => f.id === floorId);
        if (target) target.name = clean;
      });
      notify(`已将楼层重命名为「${clean}」`);
    },
    [commitProject, notify]
  );

  const deleteSelection = useCallback(() => {
    if (!selections.length) return;
    const unlocked = selections.filter((ref) => !isEntityLocked(floor, ref));
    if (!unlocked.length) {
      notify('所选元素已锁定，请先解锁再删除 (Ctrl+L)', true);
      return;
    }
    const skipped = selections.length - unlocked.length;
    const byType = new Map<string, Set<string>>();
    for (const ref of unlocked) {
      if (!byType.has(ref.type)) byType.set(ref.type, new Set());
      byType.get(ref.type)!.add(ref.id);
    }
    commitFloor((f) => {
      const rm = <T extends { id: string }>(arr: T[], t: string) => {
        const ids = byType.get(t);
        return ids ? arr.filter((x) => !ids.has(x.id)) : arr;
      };
      f.rooms = rm(f.rooms, 'room');
      f.walls = rm(f.walls, 'wall');
      f.openings = rm(f.openings, 'opening');
      f.objects = rm(f.objects, 'object');
      f.paths = rm(f.paths, 'path');
      f.zones = rm(f.zones, 'zone');
      f.lights = rm(f.lights, 'light');
      f.labels = rm(f.labels, 'label');
    });
    setSelections([]);
    if (skipped > 0) notify(`已删除 ${unlocked.length} 项（已跳过 ${skipped} 项锁定元素）`);
  }, [selections, floor, commitFloor, notify]);

  const groupSelection = useCallback(() => {
    if (selections.length < 2) {
      notify('请先框选或 Shift+点击选中至少 2 个元素再打组', true);
      return;
    }
    const gid = uid('grp');
    commitFloor((f) => {
      for (const ref of selections) {
        const ent = getEntityByRef(f, ref) as { groupId?: string } | null;
        if (ent) ent.groupId = gid;
      }
    });
    notify(`已将 ${selections.length} 个元素打为一组（点击任意成员即可整组选中）`);
  }, [selections, commitFloor, notify]);

  const ungroupSelection = useCallback(() => {
    if (!selections.length) return;
    let count = 0;
    commitFloor((f) => {
      for (const ref of selections) {
        const ent = getEntityByRef(f, ref) as { groupId?: string } | null;
        if (ent && ent.groupId) {
          ent.groupId = undefined;
          count++;
        }
      }
    });
    if (count > 0) notify(`已拆分 ${count} 个元素的组合`);
  }, [selections, commitFloor, notify]);

  const toggleLockSelection = useCallback(() => {
    if (!selections.length) return;
    const anyUnlocked = selections.some((ref) => !isEntityLocked(floor, ref));
    const nextLocked = anyUnlocked;
    commitFloor((f) => {
      for (const ref of selections) {
        const ent = getEntityByRef(f, ref) as { locked?: boolean } | null;
        if (ent) ent.locked = nextLocked || undefined;
      }
    });
    notify(nextLocked ? `🔒 已锁定 ${selections.length} 个元素（防止误拖/误删）` : `🔓 已解锁 ${selections.length} 个元素`);
  }, [selections, floor, commitFloor, notify]);

  const duplicateSelection = useCallback(() => {
    if (!selections.length) return;
    const created: SelectionRef[] = [];
    const groupRemap = new Map<string, string>();
    const mapGroup = (gid?: string) => {
      if (!gid) return undefined;
      if (!groupRemap.has(gid)) groupRemap.set(gid, uid('grp'));
      return groupRemap.get(gid);
    };
    commitFloor((f) => {
      for (const ref of selections) {
        if (ref.type === 'object') {
          const src = f.objects.find((x) => x.id === ref.id);
          if (src) {
            const nid = uid('ob');
            f.objects.push({
              ...src,
              id: nid,
              x: src.x + 28,
              y: src.y + 28,
              groupId: mapGroup(src.groupId),
              locked: undefined
            });
            created.push({ type: 'object', id: nid });
          }
        } else if (ref.type === 'room') {
          const src = f.rooms.find((x) => x.id === ref.id);
          if (src) {
            const nid = uid('rm');
            f.rooms.push({
              ...src,
              id: nid,
              x: src.x + 40,
              y: src.y + 40,
              points: src.points?.map((pt) => ({ x: pt.x + 40, y: pt.y + 40 })),
              groupId: mapGroup(src.groupId),
              locked: undefined
            });
            created.push({ type: 'room', id: nid });
          }
        } else if (ref.type === 'wall') {
          const src = f.walls.find((x) => x.id === ref.id);
          if (src) {
            const nid = uid('w');
            f.walls.push({
              ...src,
              id: nid,
              x1: src.x1 + 32,
              y1: src.y1 + 32,
              x2: src.x2 + 32,
              y2: src.y2 + 32,
              curve: src.curve ? { cx: src.curve.cx + 32, cy: src.curve.cy + 32 } : undefined,
              groupId: mapGroup(src.groupId),
              locked: undefined
            });
            created.push({ type: 'wall', id: nid });
          }
        } else if (ref.type === 'opening') {
          const src = f.openings.find((x) => x.id === ref.id);
          if (src) {
            const nid = uid('op');
            f.openings.push({
              ...src,
              id: nid,
              x: src.x + 28,
              y: src.y + 28,
              groupId: mapGroup(src.groupId),
              locked: undefined
            });
            created.push({ type: 'opening', id: nid });
          }
        } else if (ref.type === 'path') {
          const src = f.paths.find((x) => x.id === ref.id);
          if (src) {
            const nid = uid('pt');
            f.paths.push({
              ...src,
              id: nid,
              points: src.points.map((pt) => ({ x: pt.x + 32, y: pt.y + 32 })),
              groupId: mapGroup(src.groupId),
              locked: undefined
            });
            created.push({ type: 'path', id: nid });
          }
        } else if (ref.type === 'zone') {
          const src = f.zones.find((x) => x.id === ref.id);
          if (src) {
            const nid = uid('zn');
            f.zones.push({
              ...src,
              id: nid,
              points: src.points.map((pt) => ({ x: pt.x + 32, y: pt.y + 32 })),
              groupId: mapGroup(src.groupId),
              locked: undefined
            });
            created.push({ type: 'zone', id: nid });
          }
        } else if (ref.type === 'light') {
          const src = f.lights.find((x) => x.id === ref.id);
          if (src) {
            const nid = uid('lt');
            f.lights.push({
              ...src,
              id: nid,
              x: src.x + 32,
              y: src.y + 32,
              groupId: mapGroup(src.groupId),
              locked: undefined
            });
            created.push({ type: 'light', id: nid });
          }
        } else if (ref.type === 'label') {
          const src = f.labels.find((x) => x.id === ref.id);
          if (src) {
            const nid = uid('lb');
            f.labels.push({
              ...src,
              id: nid,
              x: src.x + 24,
              y: src.y + 24,
              groupId: mapGroup(src.groupId),
              locked: undefined
            });
            created.push({ type: 'label', id: nid });
          }
        }
      }
    });
    if (created.length) setSelections(created);
  }, [selections, commitFloor]);

  const reorderSelection = useCallback(
    (dir: 'front' | 'back') => {
      if (!selections.length) return;
      commitFloor((f) => {
        const move = <T extends { id: string }>(arr: T[], type: string): T[] => {
          const ids = new Set(selections.filter((s) => s.type === type).map((s) => s.id));
          if (!ids.size) return arr;
          const picked = arr.filter((x) => ids.has(x.id));
          const rest = arr.filter((x) => !ids.has(x.id));
          return dir === 'front' ? [...rest, ...picked] : [...picked, ...rest];
        };
        f.objects = move(f.objects, 'object');
        f.rooms = move(f.rooms, 'room');
        f.zones = move(f.zones, 'zone');
        f.paths = move(f.paths, 'path');
        f.walls = move(f.walls, 'wall');
      });
      notify(dir === 'front' ? '已置于当前图层最顶层' : '已置于当前图层最底层');
    },
    [selections, commitFloor, notify]
  );

  const importAssetFiles = useCallback(
    async (files: FileList | File[], kind: 'prop' | 'underlay') => {
      const list = Array.from(files).filter((f) => f.type.startsWith('image/'));
      if (!list.length) return;
      let firstAsset: StoredAsset | null = null;
      for (const file of list) {
        try {
          const asset = await compressImageFile(file, kind);
          if (!firstAsset) firstAsset = asset;
          await saveAsset(asset);
          setAssets((prev) => ({ ...prev, [asset.id]: asset }));
        } catch (err) {
          notify(`导入图片失败：${(err as Error).message}`, true);
        }
      }
      if (firstAsset && kind === 'underlay') {
        const a = firstAsset;
        commitFloor((f) => {
          f.underlay = {
            assetId: a.id,
            name: a.name,
            opacity: 0.92,
            scale: 1,
            offsetX: 0,
            offsetY: 0,
            grayscale: false,
            darkness: 0.08
          };
        });
        notify(`已导入底图「${a.name}」，可在右侧「底图二改」拖动对齐或遮盖剧透`);
      } else if (firstAsset) {
        setToolOpts((prev) => ({ ...prev, customAssetId: firstAsset!.id }));
        setTool('object');
        notify(`已导入 ${list.length} 张自定义素材（带纯色底可点卡片 🪄 一键抠透明）`);
      }
    },
    [commitFloor, notify]
  );

  const updateAsset = useCallback(
    async (updated: StoredAsset) => {
      await saveAsset(updated);
      setAssets((prev) => ({ ...prev, [updated.id]: updated }));
      // Keep aspect ratio of existing canvas objects that reference this asset
      if (updated.width > 0 && updated.height > 0) {
        const ratio = updated.width / updated.height;
        commitProject((p) => {
          for (const f of p.floors) {
            for (const o of f.objects) {
              if (o.kind === 'image' && o.assetId === updated.id) {
                const maxSide = Math.max(o.w, o.h);
                if (ratio >= 1) {
                  o.w = Math.round(maxSide);
                  o.h = Math.max(16, Math.round(maxSide / ratio));
                } else {
                  o.h = Math.round(maxSide);
                  o.w = Math.max(16, Math.round(maxSide * ratio));
                }
              }
            }
          }
        }, false);
      }
      notify(updated.originalDataUrl ? `已为「${updated.name}」自动去底色` : `已还原「${updated.name}」原图`);
    },
    [commitProject, notify]
  );

  const removeAsset = useCallback(
    async (assetId: string) => {
      await deleteAsset(assetId);
      setAssets((prev) => {
        const next = { ...prev };
        delete next[assetId];
        return next;
      });
      if (toolOpts.customAssetId === assetId) {
        setToolOpts((prev) => ({ ...prev, customAssetId: null }));
      }
    },
    [toolOpts.customAssetId]
  );

  const exportProjectsJson = useCallback(
    (all: boolean) => {
      const target = all ? projects : [project];
      const bundle = createExportBundle(target, Object.values(assets));
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${all ? 'COC-MAP-全部项目' : project.name}.cocmap.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify(all ? '已导出全部项目包 (.cocmap.json)' : `已导出「${project.name}.cocmap.json」`);
    },
    [projects, project, assets, notify]
  );

  const importProjectsJson = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!data || data.__type !== 'coc-map-project' || !Array.isArray(data.projects)) {
          throw new Error('不是有效的 COC-MAP v2 项目文件');
        }
        if (Array.isArray(data.assets)) {
          const added: Record<string, StoredAsset> = {};
          for (const a of data.assets as StoredAsset[]) {
            if (a && a.id && a.dataUrl) {
              await saveAsset(a);
              added[a.id] = a;
            }
          }
          setAssets((prev) => ({ ...prev, ...added }));
        }
        const incoming: MapProject[] = data.projects.map((p: MapProject) => ({
          ...p,
          id: uid('prj'),
          updatedAt: Date.now()
        }));
        for (const p of incoming) await saveProject(p);
        setProjects((prev) => [...incoming, ...prev]);
        if (incoming[0]) setActiveProjectId(incoming[0].id);
        notify(`已导入 ${incoming.length} 个地图项目`);
      } catch (err) {
        notify(`导入失败：${(err as Error).message}`, true);
      }
    },
    [notify]
  );

  return {
    ready,
    projects,
    project,
    floor,
    onionFloor,
    assets,
    tool,
    setTool,
    toolOpts,
    setToolOpts,
    selection,
    selections,
    setSelection,
    setSelections,
    aligningUnderlay,
    setAligningUnderlay,
    presenting,
    setPresenting,
    pluginHost,
    toast,
    notify,
    canUndo: undoStackRef.current.length > 0,
    canRedo: redoStackRef.current.length > 0,
    undo,
    redo,
    commitProject,
    commitFloor,
    switchProject,
    createNewProject,
    loadSampleTownMap,
    addDraftProject,
    removeProject,
    addFloor,
    removeFloor,
    renameFloor,
    deleteSelection,
    duplicateSelection,
    reorderSelection,
    groupSelection,
    ungroupSelection,
    toggleLockSelection,
    importAssetFiles,
    updateAsset,
    removeAsset,
    exportProjectsJson,
    importProjectsJson
  };
}
