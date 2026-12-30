import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Maximize2, Minus, Plus } from 'lucide-react';
import {
  MapFloor,
  MapObject,
  MapProject,
  SelectionRef,
  StoredAsset,
  ToolId,
  WallOpening,
  WallSegment,
  uid
} from '../model/types';
import { getCatalogItem } from '../model/catalog';
import { THEMES } from '../model/themes';
import {
  addWallsDeduplicated,
  AlignmentGuide,
  clamp,
  computeSmartGuides,
  createEllipseWalls,
  expandGroupSelections,
  hitTestFloor,
  isEntityLocked,
  objectCorners,
  Point,
  roomBounds,
  selectEntitiesInBox,
  snapOpeningToWalls,
  snapPoint,
  translateEntity
} from '../engine/geometry';
import { renderMapScene, RenderContextOptions } from '../engine/renderer';
import { onSpriteLoaded } from '../engine/sprites';
import { ToolOptions } from '../store/useEditorStore';

interface MapCanvasProps {
  project: MapProject;
  floor: MapFloor;
  onionFloor: MapFloor | null;
  assets: Record<string, StoredAsset>;
  tool: ToolId;
  toolOpts: ToolOptions;
  selections: SelectionRef[];
  aligningUnderlay: boolean;
  presenting: boolean;
  plPreview: boolean;
  onSelect: (ref: SelectionRef | null) => void;
  onSetSelections: (refs: SelectionRef[]) => void;
  onStopAlignUnderlay: () => void;
  onChangeTool: (tool: ToolId) => void;
  onCommitFloor: (updater: (f: MapFloor, p: MapProject) => void, recordHistory?: boolean) => void;
  onNotify: (msg: string, isError?: boolean) => void;
}

type DragState =
  | { kind: 'pan'; startX: number; startY: number; origOx: number; origOy: number }
  | { kind: 'align_underlay'; lastW: Point; moved: boolean }
  | { kind: 'marquee'; startW: Point; curW: Point }
  | { kind: 'move'; refs: SelectionRef[]; lastW: Point; moved: boolean }
  | { kind: 'vertex'; entityType: 'path' | 'zone' | 'room'; id: string; index: number }
  | { kind: 'resize_obj'; id: string; startW: Point; origW: number; origH: number; origX: number; origY: number }
  | { kind: 'rotate_obj'; id: string }
  | { kind: 'resize_room'; id: string; corner: number }
  | { kind: 'wall_end'; id: string; end: 1 | 2 }
  | { kind: 'wall_curve'; id: string }
  | { kind: 'draw_room'; start: Point; cur: Point; shape: 'rect' | 'ellipse' }
  | { kind: 'scatter'; lastPlaced: Point | null }
  | { kind: 'measure'; start: Point; cur: Point };

export const MapCanvas: React.FC<MapCanvasProps> = ({
  project,
  floor,
  onionFloor,
  assets,
  tool,
  toolOpts,
  selections,
  aligningUnderlay,
  presenting,
  plPreview,
  onSelect,
  onSetSelections,
  onStopAlignUnderlay,
  onChangeTool,
  onCommitFloor,
  onNotify
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [view, setView] = useState({ ox: 40, oy: 40, scale: 0.72 });
  const [spaceDown, setSpaceDown] = useState(false);
  const [hoverRef, setHoverRef] = useState<SelectionRef | null>(null);
  const [polyPoints, setPolyPoints] = useState<Point[]>([]);
  const [mouseWorld, setMouseWorld] = useState<Point | null>(null);
  const [activeGuides, setActiveGuides] = useState<AlignmentGuide[]>([]);
  const [renderTick, setRenderTick] = useState(0);

  const dragRef = useRef<DragState | null>(null);
  const didFitForProjectRef = useRef<string>('');
  const primarySelection = selections.length === 1 ? selections[0] : null;

  const fitView = useCallback(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const pad = 42;
    const scale = clamp(
      Math.min((rect.width - pad * 2) / project.width, (rect.height - pad * 2) / project.height),
      0.12,
      2.5
    );
    const ox = (rect.width - project.width * scale) / 2;
    const oy = (rect.height - project.height * scale) / 2;
    setView({ ox, oy, scale });
  }, [project.width, project.height]);

  useEffect(() => {
    if (didFitForProjectRef.current !== project.id) {
      didFitForProjectRef.current = project.id;
      fitView();
    }
  }, [project.id, fitView]);

  useEffect(() => {
    const onResize = () => setRenderTick((t) => t + 1);
    window.addEventListener('resize', onResize);
    const unsubSprites = onSpriteLoaded(() => setRenderTick((t) => t + 1));
    return () => {
      window.removeEventListener('resize', onResize);
      unsubSprites();
    };
  }, []);

  useEffect(() => {
    setPolyPoints([]);
  }, [tool, toolOpts.roomShape, toolOpts.wallCurved, floor.id]);

  const screenToWorld = useCallback(
    (clientX: number, clientY: number): Point => {
      const cv = canvasRef.current;
      if (!cv) return { x: 0, y: 0 };
      const r = cv.getBoundingClientRect();
      return {
        x: (clientX - r.left - view.ox) / view.scale,
        y: (clientY - r.top - view.oy) / view.scale
      };
    },
    [view]
  );

  const finishPoly = useCallback(
    (pts: Point[]) => {
      if (tool === 'wall' && pts.length >= 2) {
        onCommitFloor((f) => {
          const candidates: WallSegment[] = [];
          for (let i = 0; i < pts.length - 1; i++) {
            const a = pts[i];
            const b = pts[i + 1];
            if (Math.hypot(b.x - a.x, b.y - a.y) < 4) continue;
            candidates.push({
              id: uid('w'),
              x1: a.x,
              y1: a.y,
              x2: b.x,
              y2: b.y,
              thickness: toolOpts.wallThickness,
              style: toolOpts.wallStyle
            });
          }
          f.walls = addWallsDeduplicated(f.walls, candidates);
        });
      } else if (tool === 'room' && toolOpts.roomShape === 'poly' && pts.length >= 3) {
        const id = uid('rm');
        const b = roomBounds({ id, x: 0, y: 0, w: 0, h: 0, points: pts, material: toolOpts.floorMaterial });
        onCommitFloor((f) => {
          f.rooms.push({
            id,
            x: b.x,
            y: b.y,
            w: b.w,
            h: b.h,
            points: pts,
            material: toolOpts.floorMaterial,
            autoWalls: toolOpts.roomAutoWalls
          });
          if (toolOpts.roomAutoWalls) {
            const candidates: WallSegment[] = [];
            for (let i = 0; i < pts.length; i++) {
              const a = pts[i];
              const nxt = pts[(i + 1) % pts.length];
              candidates.push({
                id: uid('w'),
                x1: a.x,
                y1: a.y,
                x2: nxt.x,
                y2: nxt.y,
                thickness: toolOpts.wallThickness,
                style: toolOpts.wallStyle
              });
            }
            f.walls = addWallsDeduplicated(f.walls, candidates);
          }
        });
        onSelect({ type: 'room', id });
      } else if (tool === 'path' && pts.length >= 2) {
        const id = uid('pt');
        onCommitFloor((f) => {
          f.paths.push({
            id,
            kind: toolOpts.pathKind,
            points: pts,
            width: toolOpts.pathWidth,
            dashed: toolOpts.pathKind === 'route',
            smooth: toolOpts.pathSmooth
          });
        });
        onSelect({ type: 'path', id });
      } else if ((tool === 'zone' || tool === 'spoiler_mask') && pts.length >= 3) {
        const zKind = tool === 'spoiler_mask' ? 'spoiler_mask' : toolOpts.zoneKind;
        let zLabel: string | undefined;
        if (zKind === 'snap_zone') {
          const input = window.prompt('输入透明吸附定位区名称（推到小工具后棋子拖入即自动吸附并显示此位置）', '书房');
          if (!input || !input.trim()) {
            setPolyPoints([]);
            return;
          }
          zLabel = input.trim();
        }
        const id = uid('zn');
        onCommitFloor((f) => {
          f.zones.push({
            id,
            kind: zKind,
            points: pts,
            opacity: zKind === 'spoiler_mask' ? 1 : 0.72,
            smooth: zKind === 'spoiler_mask' || zKind === 'snap_zone' ? false : toolOpts.zoneSmooth,
            label: zLabel
          });
        });
        onSelect({ type: 'zone', id });
      }
      setPolyPoints([]);
    },
    [tool, toolOpts, onCommitFloor, onSelect]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        setSpaceDown(true);
      } else if (e.key === 'Escape') {
        if (aligningUnderlay) {
          onStopAlignUnderlay();
        } else if (polyPoints.length > 0) {
          setPolyPoints([]);
        } else if (tool !== 'select') {
          onChangeTool('select');
        } else {
          onSetSelections([]);
        }
      } else if (e.key === 'Enter' && polyPoints.length >= 2) {
        finishPoly(polyPoints);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setSpaceDown(false);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  });

  const placeScatterAt = useCallback(
    (pt: Point, recordHistory: boolean) => {
      const pool = toolOpts.scatterSymbols.length ? toolOpts.scatterSymbols : ['tree'];
      const sid = pool[Math.floor(Math.random() * pool.length)];
      const cat = getCatalogItem(sid);
      if (!cat) return;
      const scaleK = toolOpts.scatterRandomScale ? 0.78 + Math.random() * 0.44 : 1;
      const rot = toolOpts.scatterRandomRotate ? Math.round(Math.random() * 360) : 0;
      const jitter = toolOpts.scatterSpacing * 0.22;
      const px = Math.round(pt.x + (Math.random() - 0.5) * jitter);
      const py = Math.round(pt.y + (Math.random() - 0.5) * jitter);
      onCommitFloor((f) => {
        f.objects.push({
          id: uid('ob'),
          kind: 'symbol',
          symbolId: cat.id,
          x: px,
          y: py,
          w: Math.max(18, Math.round(cat.w * scaleK)),
          h: Math.max(18, Math.round(cat.h * scaleK)),
          rotation: rot,
          opacity: 1
        });
      }, recordHistory);
    },
    [toolOpts, onCommitFloor]
  );

  const marqueeRect = React.useMemo(() => {
    const drag = dragRef.current;
    if (drag?.kind !== 'marquee') return null;
    return {
      x: Math.min(drag.startW.x, drag.curW.x),
      y: Math.min(drag.startW.y, drag.curW.y),
      w: Math.abs(drag.curW.x - drag.startW.x),
      h: Math.abs(drag.curW.y - drag.startW.y)
    };
  }, [renderTick]);

  const draftPreview = React.useMemo<RenderContextOptions['draftPreview']>(() => {
    const drag = dragRef.current;
    if (drag?.kind === 'draw_room') {
      const x = Math.min(drag.start.x, drag.cur.x);
      const y = Math.min(drag.start.y, drag.cur.y);
      const w = Math.abs(drag.cur.x - drag.start.x);
      const h = Math.abs(drag.cur.y - drag.start.y);
      return { kind: drag.shape === 'ellipse' ? 'room_ellipse' : 'room', rect: { x, y, w, h } };
    }
    if (drag?.kind === 'measure') {
      return { kind: 'measure', points: [drag.start, drag.cur] };
    }
    if (tool === 'wall' && toolOpts.wallCurved && polyPoints.length > 0 && mouseWorld) {
      const p = snapPoint(mouseWorld, project.gridSize / 2, project.snap);
      return { kind: 'wall_curve', points: [...polyPoints, p] };
    }
    const isPolyTool =
      (tool === 'wall' && !toolOpts.wallCurved) ||
      tool === 'path' ||
      tool === 'zone' ||
      tool === 'spoiler_mask' ||
      (tool === 'room' && toolOpts.roomShape === 'poly');
    if (isPolyTool && polyPoints.length > 0 && mouseWorld) {
      const step = tool === 'wall' || tool === 'room' ? project.gridSize : project.gridSize / 2;
      const p = snapPoint(mouseWorld, step, project.snap);
      return { kind: tool === 'room' ? 'room_poly' : tool, points: [...polyPoints, p] };
    }
    if (tool === 'opening' && mouseWorld) {
      const snapped = snapOpeningToWalls(mouseWorld, floor.walls);
      const op: WallOpening = {
        id: 'draft',
        kind: toolOpts.openingKind,
        x: snapped.x,
        y: snapped.y,
        angle: snapped.angle,
        width: toolOpts.openingWidth,
        flip: false
      };
      return { kind: 'opening', opening: op };
    }
    if (tool === 'object' && mouseWorld && !toolOpts.customAssetId) {
      const cat = getCatalogItem(toolOpts.symbolId);
      if (cat) {
        const pt = snapPoint(mouseWorld, project.gridSize / 2, project.snap);
        const obj: MapObject = {
          id: 'draft',
          kind: 'symbol',
          symbolId: cat.id,
          x: pt.x,
          y: pt.y,
          w: cat.w,
          h: cat.h,
          rotation: 0,
          opacity: 1,
          badge: cat.defaultBadge
        };
        return { kind: 'object', object: obj };
      }
    }
    return null;
  }, [tool, toolOpts, polyPoints, mouseWorld, floor.walls, project.gridSize, project.snap, renderTick]);

  // Main Canvas draw pass
  useEffect(() => {
    const cv = canvasRef.current;
    const wrap = wrapRef.current;
    if (!cv || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const rw = Math.max(1, Math.round(rect.width * dpr));
    const rh = Math.max(1, Math.round(rect.height * dpr));
    if (cv.width !== rw || cv.height !== rh) {
      cv.width = rw;
      cv.height = rh;
    }

    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const theme = THEMES[project.theme] || THEMES.eldritch;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = presenting ? '#08060b' : theme.canvasBg;
    ctx.fillRect(0, 0, rect.width, rect.height);

    ctx.save();
    ctx.translate(view.ox, view.oy);
    ctx.scale(view.scale, view.scale);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = 28;
    ctx.fillStyle = theme.paperBg;
    ctx.fillRect(0, 0, project.width, project.height);
    ctx.restore();

    renderMapScene(
      ctx,
      {
        project,
        floor,
        onionFloor,
        assets,
        selections: presenting || plPreview ? [] : selections,
        hoverRef: presenting || plPreview ? null : hoverRef,
        isExport: presenting,
        hideKpSecrets: presenting || plPreview,
        secretFilter: presenting || plPreview ? 'public_only' : 'all',
        marqueeRect: presenting ? null : marqueeRect,
        guides: presenting ? [] : activeGuides,
        draftPreview: presenting ? null : draftPreview
      },
      () => setRenderTick((t) => t + 1)
    );

    ctx.restore();
  }, [project, floor, onionFloor, assets, selections, hoverRef, view, presenting, plPreview, marqueeRect, activeGuides, draftPreview, renderTick]);

  // Check vertex / midpoint / resize / rotate handle hit on primary single selection
  const hitSelectionHandle = (wPt: Point, isRightOrAlt: boolean): DragState | 'deleted_vertex' | null => {
    if (!primarySelection || isEntityLocked(floor, primarySelection)) return null;
    const tol = 11 / view.scale;

    // Path, Zone, or Polygon Room vertex & midpoint handles
    if (
      primarySelection.type === 'path' ||
      primarySelection.type === 'zone' ||
      primarySelection.type === 'room'
    ) {
      let pts: Point[] | undefined;
      let closed = false;
      if (primarySelection.type === 'path') {
        pts = floor.paths.find((x) => x.id === primarySelection.id)?.points;
      } else if (primarySelection.type === 'zone') {
        pts = floor.zones.find((x) => x.id === primarySelection.id)?.points;
        closed = true;
      } else {
        const rm = floor.rooms.find((x) => x.id === primarySelection.id);
        pts = rm?.points;
        closed = true;
      }

      if (pts && pts.length) {
        const minPts = closed ? 3 : 2;
        for (let i = 0; i < pts.length; i++) {
          if (Math.hypot(wPt.x - pts[i].x, wPt.y - pts[i].y) <= tol) {
            if (isRightOrAlt) {
              if (pts.length > minPts) {
                const etype = primarySelection.type;
                const eid = primarySelection.id;
                const idx = i;
                onCommitFloor((f) => {
                  const arr =
                    etype === 'path'
                      ? f.paths.find((x) => x.id === eid)?.points
                      : etype === 'zone'
                        ? f.zones.find((x) => x.id === eid)?.points
                        : f.rooms.find((x) => x.id === eid)?.points;
                  if (arr && arr.length > minPts) arr.splice(idx, 1);
                });
                return 'deleted_vertex';
              }
              return null;
            }
            return { kind: 'vertex', entityType: primarySelection.type, id: primarySelection.id, index: i };
          }
        }
        // Check midpoint "+" insert handles
        if (!isRightOrAlt) {
          const edgeCount = closed ? pts.length : pts.length - 1;
          for (let i = 0; i < edgeCount; i++) {
            const a = pts[i];
            const b = pts[(i + 1) % pts.length];
            if (Math.hypot(b.x - a.x, b.y - a.y) < 28) continue;
            const mx = (a.x + b.x) / 2;
            const my = (a.y + b.y) / 2;
            if (Math.hypot(wPt.x - mx, wPt.y - my) <= tol) {
              const etype = primarySelection.type;
              const eid = primarySelection.id;
              const insertAt = i + 1;
              onCommitFloor((f) => {
                const arr =
                  etype === 'path'
                    ? f.paths.find((x) => x.id === eid)?.points
                    : etype === 'zone'
                      ? f.zones.find((x) => x.id === eid)?.points
                      : f.rooms.find((x) => x.id === eid)?.points;
                if (arr) arr.splice(insertAt, 0, { x: Math.round(mx), y: Math.round(my) });
              });
              return { kind: 'vertex', entityType: etype, id: eid, index: insertAt };
            }
          }
        }
      }
    }

    if (isRightOrAlt) return null;

    if (primarySelection.type === 'object') {
      const obj = floor.objects.find((x) => x.id === primarySelection.id);
      if (!obj) return null;
      const cs = objectCorners(obj);
      const midTopX = (cs[0].x + cs[1].x) / 2;
      const midTopY = (cs[0].y + cs[1].y) / 2;
      const rad = (obj.rotation * Math.PI) / 180;
      const rx = midTopX + Math.sin(rad) * 26;
      const ry = midTopY - Math.cos(rad) * 26;
      if (Math.hypot(wPt.x - rx, wPt.y - ry) <= tol + 3) {
        return { kind: 'rotate_obj', id: obj.id };
      }
      for (const c of cs) {
        if (Math.hypot(wPt.x - c.x, wPt.y - c.y) <= tol) {
          return {
            kind: 'resize_obj',
            id: obj.id,
            startW: wPt,
            origW: obj.w,
            origH: obj.h,
            origX: obj.x,
            origY: obj.y
          };
        }
      }
    } else if (primarySelection.type === 'room') {
      const r = floor.rooms.find((x) => x.id === primarySelection.id);
      if (!r || r.points) return null;
      const corners = [
        { x: r.x, y: r.y },
        { x: r.x + r.w, y: r.y },
        { x: r.x + r.w, y: r.y + r.h },
        { x: r.x, y: r.y + r.h }
      ];
      for (let i = 0; i < 4; i++) {
        if (Math.hypot(wPt.x - corners[i].x, wPt.y - corners[i].y) <= tol) {
          return { kind: 'resize_room', id: r.id, corner: i };
        }
      }
    } else if (primarySelection.type === 'wall') {
      const w = floor.walls.find((x) => x.id === primarySelection.id);
      if (!w) return null;
      if (Math.hypot(wPt.x - w.x1, wPt.y - w.y1) <= tol) return { kind: 'wall_end', id: w.id, end: 1 };
      if (Math.hypot(wPt.x - w.x2, wPt.y - w.y2) <= tol) return { kind: 'wall_end', id: w.id, end: 2 };
      const cx = w.curve ? w.curve.cx : (w.x1 + w.x2) / 2;
      const cy = w.curve ? w.curve.cy : (w.y1 + w.y2) / 2;
      if (Math.hypot(wPt.x - cx, wPt.y - cy) <= tol + 2) return { kind: 'wall_curve', id: w.id };
    }
    return null;
  };

  const onMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (e.button === 1 || spaceDown || tool === 'pan' || presenting) {
      dragRef.current = {
        kind: 'pan',
        startX: e.clientX,
        startY: e.clientY,
        origOx: view.ox,
        origOy: view.oy
      };
      return;
    }

    const wPt = screenToWorld(e.clientX, e.clientY);

    // Module Underlay Drag-to-Align mode
    if (aligningUnderlay && floor.underlay && e.button === 0) {
      dragRef.current = { kind: 'align_underlay', lastW: wPt, moved: false };
      return;
    }

    if (e.button === 2) {
      e.preventDefault();
      if (polyPoints.length >= 2) {
        finishPoly(polyPoints);
        return;
      }
      if (polyPoints.length > 0) {
        setPolyPoints([]);
        return;
      }
      // Right-click on a selected path/zone vertex removes that vertex
      if (tool === 'select' && hitSelectionHandle(wPt, true) === 'deleted_vertex') {
        return;
      }
      if (tool !== 'select') {
        onChangeTool('select');
      }
      return;
    }

    const snapped = snapPoint(wPt, project.gridSize, project.snap && !e.shiftKey);
    const halfSnap = snapPoint(wPt, project.gridSize / 2, project.snap && !e.shiftKey);

    if (tool === 'select') {
      const handleDrag = hitSelectionHandle(wPt, e.altKey);
      if (handleDrag === 'deleted_vertex') return;
      if (handleDrag) {
        onCommitFloor(() => {}, true);
        dragRef.current = handleDrag;
        return;
      }
      const hit = hitTestFloor(floor, wPt.x, wPt.y);
      if (hit) {
        const hitGroup = expandGroupSelections(floor, [hit]);
        const alreadySelected = selections.some((s) => s.type === hit.type && s.id === hit.id);
        let nextSel: SelectionRef[];
        if (e.shiftKey) {
          if (alreadySelected) {
            const drop = new Set(hitGroup.map((x) => `${x.type}:${x.id}`));
            nextSel = selections.filter((s) => !drop.has(`${s.type}:${s.id}`));
          } else {
            nextSel = expandGroupSelections(floor, [...selections, ...hitGroup]);
          }
          onSetSelections(nextSel);
          return;
        }
        nextSel = alreadySelected ? selections : hitGroup;
        if (!alreadySelected) onSetSelections(nextSel);
        const movable = nextSel.filter((ref) => !isEntityLocked(floor, ref));
        if (movable.length > 0) {
          dragRef.current = { kind: 'move', refs: movable, lastW: wPt, moved: false };
        }
      } else {
        if (!e.shiftKey) onSetSelections([]);
        dragRef.current = { kind: 'marquee', startW: wPt, curW: wPt };
        setRenderTick((t) => t + 1);
      }
      return;
    }

    if (tool === 'scatter') {
      placeScatterAt(wPt, true);
      dragRef.current = { kind: 'scatter', lastPlaced: wPt };
      return;
    }

    if (tool === 'room') {
      if (toolOpts.roomShape === 'poly') {
        setPolyPoints((prev) => [...prev, snapped]);
      } else {
        dragRef.current = { kind: 'draw_room', start: snapped, cur: snapped, shape: toolOpts.roomShape };
        setRenderTick((t) => t + 1);
      }
      return;
    }

    if (tool === 'measure') {
      dragRef.current = { kind: 'measure', start: halfSnap, cur: halfSnap };
      setRenderTick((t) => t + 1);
      return;
    }

    if (tool === 'wall' && toolOpts.wallCurved) {
      if (polyPoints.length < 2) {
        setPolyPoints((prev) => [...prev, halfSnap]);
      } else {
        const [p1, p2] = polyPoints;
        const id = uid('w');
        onCommitFloor((f) => {
          f.walls.push({
            id,
            x1: p1.x,
            y1: p1.y,
            x2: p2.x,
            y2: p2.y,
            curve: { cx: halfSnap.x, cy: halfSnap.y },
            thickness: toolOpts.wallThickness,
            style: toolOpts.wallStyle
          });
        });
        setPolyPoints([]);
        onSelect({ type: 'wall', id });
      }
      return;
    }

    if (tool === 'wall' || tool === 'path' || tool === 'zone' || tool === 'spoiler_mask') {
      const pt = tool === 'wall' ? snapped : halfSnap;
      setPolyPoints((prev) => [...prev, pt]);
      return;
    }

    if (tool === 'opening') {
      const snapRes = snapOpeningToWalls(wPt, floor.walls);
      const id = uid('op');
      onCommitFloor((f) => {
        f.openings.push({
          id,
          kind: toolOpts.openingKind,
          x: snapRes.x,
          y: snapRes.y,
          angle: snapRes.angle,
          width: toolOpts.openingWidth,
          flip: false,
          label:
            toolOpts.openingKind === 'door_locked'
              ? '上锁的门'
              : toolOpts.openingKind === 'door_secret'
                ? '暗门'
                : ''
        });
      });
      onSelect({ type: 'opening', id });
      return;
    }

    if (tool === 'object') {
      const id = uid('ob');
      if (toolOpts.customAssetId && assets[toolOpts.customAssetId]) {
        const a = assets[toolOpts.customAssetId];
        const maxSide = 140;
        const sc = Math.min(1, maxSide / Math.max(a.width, a.height));
        onCommitFloor((f) => {
          f.objects.push({
            id,
            kind: 'image',
            assetId: a.id,
            x: halfSnap.x,
            y: halfSnap.y,
            w: Math.max(24, Math.round(a.width * sc)),
            h: Math.max(24, Math.round(a.height * sc)),
            rotation: 0,
            opacity: 1,
            label: a.name
          });
        });
      } else {
        const cat = getCatalogItem(toolOpts.symbolId);
        if (!cat) return;
        onCommitFloor((f) => {
          f.objects.push({
            id,
            kind: 'symbol',
            symbolId: cat.id,
            x: halfSnap.x,
            y: halfSnap.y,
            w: cat.w,
            h: cat.h,
            rotation: 0,
            opacity: 1,
            label: cat.defaultLabel || '',
            badge: cat.defaultBadge,
            syncPin: cat.syncPin,
            pinKind: cat.pinKind
          });
        });
      }
      onSelect({ type: 'object', id });
      return;
    }

    if (tool === 'light') {
      const id = uid('lt');
      onCommitFloor((f, p) => {
        p.lighting.enabled = true;
        if (p.lighting.ambientDarkness < 0.15) p.lighting.ambientDarkness = 0.34;
        f.lights.push({
          id,
          x: halfSnap.x,
          y: halfSnap.y,
          radius: toolOpts.lightRadius,
          color: toolOpts.lightColor,
          intensity: 0.65,
          label: '光源',
          syncPin: true
        });
      });
      onSelect({ type: 'light', id });
      return;
    }

    if (tool === 'label') {
      const text = window.prompt('输入标注文字', toolOpts.labelStyle === 'banner' ? '场景标题' : '房间名称');
      if (text && text.trim()) {
        const id = uid('lb');
        onCommitFloor((f) => {
          f.labels.push({
            id,
            x: halfSnap.x,
            y: halfSnap.y,
            text: text.trim(),
            fontSize: toolOpts.labelStyle === 'banner' ? 24 : 16,
            style: toolOpts.labelStyle
          });
        });
        onSelect({ type: 'label', id });
      }
    }
  };

  const onMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const wPt = screenToWorld(e.clientX, e.clientY);
    setMouseWorld(wPt);
    const drag = dragRef.current;

    if (!drag) {
      if (tool === 'select' && !presenting && !aligningUnderlay) {
        const h = hitTestFloor(floor, wPt.x, wPt.y);
        if (h?.id !== hoverRef?.id || h?.type !== hoverRef?.type) {
          setHoverRef(h);
        }
      }
      return;
    }

    if (drag.kind === 'pan') {
      setView((v) => ({
        ...v,
        ox: drag.origOx + (e.clientX - drag.startX),
        oy: drag.origOy + (e.clientY - drag.startY)
      }));
      return;
    }

    if (drag.kind === 'align_underlay') {
      const dx = wPt.x - drag.lastW.x;
      const dy = wPt.y - drag.lastW.y;
      if (!drag.moved) {
        onCommitFloor(() => {}, true);
        drag.moved = true;
      }
      drag.lastW = wPt;
      onCommitFloor((f) => {
        if (f.underlay) {
          f.underlay.offsetX = Math.round(f.underlay.offsetX + dx);
          f.underlay.offsetY = Math.round(f.underlay.offsetY + dy);
        }
      }, false);
      return;
    }

    if (drag.kind === 'marquee') {
      drag.curW = wPt;
      setRenderTick((t) => t + 1);
      return;
    }

    if (drag.kind === 'scatter') {
      const last = drag.lastPlaced;
      if (!last || Math.hypot(wPt.x - last.x, wPt.y - last.y) >= toolOpts.scatterSpacing) {
        placeScatterAt(wPt, false);
        drag.lastPlaced = wPt;
      }
      return;
    }

    if (drag.kind === 'vertex') {
      const pt = snapPoint(wPt, project.gridSize / 2, project.snap && !e.shiftKey);
      onCommitFloor((f) => {
        if (drag.entityType === 'path') {
          const p = f.paths.find((x) => x.id === drag.id);
          if (p && p.points[drag.index]) p.points[drag.index] = pt;
        } else if (drag.entityType === 'zone') {
          const z = f.zones.find((x) => x.id === drag.id);
          if (z && z.points[drag.index]) z.points[drag.index] = pt;
        } else {
          const r = f.rooms.find((x) => x.id === drag.id);
          if (r && r.points && r.points[drag.index]) {
            r.points[drag.index] = pt;
            const b = roomBounds(r);
            r.x = b.x; r.y = b.y; r.w = b.w; r.h = b.h;
          }
        }
      }, false);
      return;
    }

    if (drag.kind === 'draw_room') {
      let cur = snapPoint(wPt, project.gridSize, project.snap && !e.shiftKey);
      if (drag.shape === 'ellipse' && e.shiftKey) {
        const dx = cur.x - drag.start.x;
        const dy = cur.y - drag.start.y;
        const side = Math.max(Math.abs(dx), Math.abs(dy));
        cur = {
          x: drag.start.x + Math.sign(dx || 1) * side,
          y: drag.start.y + Math.sign(dy || 1) * side
        };
      }
      drag.cur = cur;
      setRenderTick((t) => t + 1);
      return;
    }

    if (drag.kind === 'measure') {
      drag.cur = snapPoint(wPt, project.gridSize / 2, project.snap && !e.shiftKey);
      setRenderTick((t) => t + 1);
      return;
    }

    if (drag.kind === 'move') {
      let dx = wPt.x - drag.lastW.x;
      let dy = wPt.y - drag.lastW.y;
      if (!drag.moved && Math.hypot(dx, dy) < 2) return;
      if (!drag.moved) {
        onCommitFloor(() => {}, true);
        drag.moved = true;
      }

      if (drag.refs.length === 1 && drag.refs[0].type === 'opening') {
        drag.lastW = wPt;
        setActiveGuides([]);
        onCommitFloor((f) => {
          const op = f.openings.find((x) => x.id === drag.refs[0].id);
          if (op) {
            const snapRes = snapOpeningToWalls(wPt, f.walls, 28);
            op.x = snapRes.x;
            op.y = snapRes.y;
            if (snapRes.wallId) op.angle = snapRes.angle;
          }
        }, false);
        return;
      }

      if (toolOpts.smartGuides && !e.altKey) {
        const smart = computeSmartGuides(floor, drag.refs, dx, dy, project.width, project.height, 7 / view.scale);
        dx = smart.snapDx;
        dy = smart.snapDy;
        setActiveGuides(smart.guides);
        drag.lastW = { x: drag.lastW.x + dx, y: drag.lastW.y + dy };
      } else {
        setActiveGuides([]);
        drag.lastW = wPt;
      }

      onCommitFloor((f) => {
        for (const ref of drag.refs) translateEntity(f, ref, dx, dy);
      }, false);
      return;
    }

    if (drag.kind === 'resize_obj') {
      onCommitFloor((f) => {
        const obj = f.objects.find((x) => x.id === drag.id);
        if (!obj) return;
        const dx = Math.abs(wPt.x - obj.x) * 2;
        const dy = Math.abs(wPt.y - obj.y) * 2;
        if (e.shiftKey) {
          const ratio = drag.origW / Math.max(1, drag.origH);
          const nextW = clamp(Math.round(dx), 16, 1200);
          obj.w = nextW;
          obj.h = clamp(Math.round(nextW / ratio), 16, 1200);
        } else {
          obj.w = clamp(Math.round(dx), 16, 1200);
          obj.h = clamp(Math.round(dy), 16, 1200);
        }
      }, false);
      return;
    }

    if (drag.kind === 'rotate_obj') {
      onCommitFloor((f) => {
        const obj = f.objects.find((x) => x.id === drag.id);
        if (!obj) return;
        let deg = (Math.atan2(wPt.y - obj.y, wPt.x - obj.x) * 180) / Math.PI + 90;
        if (e.shiftKey) deg = Math.round(deg / 15) * 15;
        obj.rotation = Math.round(((deg % 360) + 360) % 360);
      }, false);
      return;
    }

    if (drag.kind === 'resize_room') {
      const snapped = snapPoint(wPt, project.gridSize, project.snap && !e.shiftKey);
      onCommitFloor((f) => {
        const r = f.rooms.find((x) => x.id === drag.id);
        if (!r) return;
        const right = r.x + r.w;
        const bottom = r.y + r.h;
        if (drag.corner === 0) {
          r.x = Math.min(snapped.x, right - 20);
          r.y = Math.min(snapped.y, bottom - 20);
          r.w = right - r.x;
          r.h = bottom - r.y;
        } else if (drag.corner === 1) {
          r.w = Math.max(20, snapped.x - r.x);
          r.y = Math.min(snapped.y, bottom - 20);
          r.h = bottom - r.y;
        } else if (drag.corner === 2) {
          r.w = Math.max(20, snapped.x - r.x);
          r.h = Math.max(20, snapped.y - r.y);
        } else {
          r.x = Math.min(snapped.x, right - 20);
          r.w = right - r.x;
          r.h = Math.max(20, snapped.y - r.y);
        }
      }, false);
      return;
    }

    if (drag.kind === 'wall_end') {
      const snapped = snapPoint(wPt, project.gridSize / 2, project.snap && !e.shiftKey);
      onCommitFloor((f) => {
        const w = f.walls.find((x) => x.id === drag.id);
        if (!w) return;
        if (drag.end === 1) {
          w.x1 = snapped.x;
          w.y1 = snapped.y;
        } else {
          w.x2 = snapped.x;
          w.y2 = snapped.y;
        }
      }, false);
    } else if (drag.kind === 'wall_curve') {
      const snapped = snapPoint(wPt, project.gridSize / 2, project.snap && !e.shiftKey);
      onCommitFloor((f) => {
        const w = f.walls.find((x) => x.id === drag.id);
        if (!w) return;
        const mx = (w.x1 + w.x2) / 2;
        const my = (w.y1 + w.y2) / 2;
        if (Math.hypot(snapped.x - mx, snapped.y - my) < 6) {
          w.curve = undefined;
        } else {
          w.curve = { cx: snapped.x, cy: snapped.y };
        }
      }, false);
    }
  };

  const onMouseUp = () => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (activeGuides.length) setActiveGuides([]);
    if (!drag) return;

    if (drag.kind === 'marquee') {
      const w = Math.abs(drag.curW.x - drag.startW.x);
      const h = Math.abs(drag.curW.y - drag.startW.y);
      if (w > 6 || h > 6) {
        const found = expandGroupSelections(
          floor,
          selectEntitiesInBox(floor, drag.startW.x, drag.startW.y, drag.curW.x, drag.curW.y)
        );
        onSetSelections(found);
      }
      setRenderTick((t) => t + 1);
    } else if (drag.kind === 'draw_room') {
      const x = Math.min(drag.start.x, drag.cur.x);
      const y = Math.min(drag.start.y, drag.cur.y);
      const w = Math.abs(drag.cur.x - drag.start.x);
      const h = Math.abs(drag.cur.y - drag.start.y);
      if (w >= 20 && h >= 20) {
        const id = uid('rm');
        const isEllipse = drag.shape === 'ellipse';
        onCommitFloor((f) => {
          f.rooms.push({
            id,
            x,
            y,
            w,
            h,
            shape: isEllipse ? 'ellipse' : 'rect',
            material: toolOpts.floorMaterial,
            autoWalls: toolOpts.roomAutoWalls
          });
          if (toolOpts.roomAutoWalls) {
            const t = toolOpts.wallThickness;
            const st = toolOpts.wallStyle;
            if (isEllipse) {
              const arcWalls = createEllipseWalls(x, y, w, h, t, st, () => uid('w'));
              f.walls = addWallsDeduplicated(f.walls, arcWalls);
            } else {
              const candidates: WallSegment[] = [
                { id: uid('w'), x1: x, y1: y, x2: x + w, y2: y, thickness: t, style: st },
                { id: uid('w'), x1: x + w, y1: y, x2: x + w, y2: y + h, thickness: t, style: st },
                { id: uid('w'), x1: x + w, y1: y + h, x2: x, y2: y + h, thickness: t, style: st },
                { id: uid('w'), x1: x, y1: y + h, x2: x, y2: y, thickness: t, style: st }
              ];
              f.walls = addWallsDeduplicated(f.walls, candidates);
            }
          }
        });
        onSelect({ type: 'room', id });
      }
      setRenderTick((t) => t + 1);
    } else if (drag.kind === 'measure') {
      const px = Math.hypot(drag.cur.x - drag.start.x, drag.cur.y - drag.start.y);
      if (px > 8) {
        onNotify(`测量距离：${(px / project.gridSize).toFixed(1)} 格（${Math.round(px)} px）`);
      }
      setRenderTick((t) => t + 1);
    }
  };

  const onDoubleClick = () => {
    if (polyPoints.length >= 2) {
      const trimmed = polyPoints.length > 2 ? polyPoints.slice(0, -1) : polyPoints;
      finishPoly(trimmed);
    }
  };

  const onWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const cv = canvasRef.current;
    if (!cv) return;
    const r = cv.getBoundingClientRect();
    const cx = e.clientX - r.left;
    const cy = e.clientY - r.top;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setView((v) => {
      const nextScale = clamp(v.scale * factor, 0.12, 4.5);
      const ratio = nextScale / v.scale;
      return {
        scale: nextScale,
        ox: cx - (cx - v.ox) * ratio,
        oy: cy - (cy - v.oy) * ratio
      };
    });
  };

  const cursorClass =
    spaceDown || tool === 'pan' || presenting || aligningUnderlay
      ? 'cursor-grab'
      : tool === 'select'
        ? 'cursor-default'
        : 'cursor-crosshair';

  const activeItemName =
    toolOpts.customAssetId && assets[toolOpts.customAssetId]
      ? assets[toolOpts.customAssetId].name
      : getCatalogItem(toolOpts.symbolId)?.name || '物品';

  const toolHint = aligningUnderlay
    ? '底图对齐模式：按住左键拖动画布上的模组底图对齐网格 · Esc 或点击「完成对齐」退出'
    : tool === 'select'
      ? '选择模式：拖空白框选 · Ctrl+G 打组 · Ctrl+L 锁定 · 选中墙体拖蓝点可弯成弧形墙 · 按住 Alt 临时关闭对齐参考线'
      : tool === 'room'
        ? toolOpts.roomShape === 'poly'
          ? '多边形/L形房间：逐点点击房间拐角（自动吸附网格，公共墙自动去重）· 双击 / 右键闭合'
          : toolOpts.roomShape === 'ellipse'
            ? '圆形/椭圆房间：按住左键拖拽（按住 Shift 锁定正圆，自动生成弧形弯墙，适合灯塔/塔楼/祭坛）'
            : '矩形房间：按住左键拖拽出房间，公共墙自动去重不重叠'
        : tool === 'wall'
          ? toolOpts.wallCurved
            ? '弧形弯墙：第1点起点 → 第2点终点 → 第3点确定弧度弯曲方向（Esc 取消）'
            : '画墙：左键逐点连线画墙 · 双击 / 右键 / Enter 完成（选中后拖中点蓝点亦可弯曲）'
          : tool === 'opening'
            ? '放门窗：将鼠标移近墙体会自动对齐，点击放下 · 右键退出'
            : tool === 'object'
              ? `摆物品：点击画布放置「${activeItemName}」（可连续放）· 右键或 Esc 切回选择`
              : tool === 'scatter'
                ? '景观笔刷：按住左键在画布上涂抹，即可成片随机撒出树林 / 灌木 / 岩石 · 右键退出'
                : tool === 'path'
                  ? '画道路/路线：左键逐点绘制 · 双击 / 右键完成（选中后可随时拖动顶点与平滑弯曲）'
                  : tool === 'zone'
                    ? '画地形/区域：左键依次点击多边形顶点 · 双击 / 右键闭合（选中后可随时微调顶点）'
                    : tool === 'spoiler_mask'
                      ? '遮剧透：逐点框出模组原图上的剧透区域 · 双击 / 右键闭合遮盖'
                      : tool === 'light'
                        ? '放光源：点击画布添加照明光圈 · 右键或 Esc 退出'
                        : tool === 'label'
                          ? '加文字：点击画布放置文字标注 · 右键或 Esc 退出'
                          : tool === 'measure'
                            ? '测距：按住左键拖拽测量两点距离'
                            : '抓手平移：按住左键拖动画布';

  return (
    <div ref={wrapRef} className="canvas-stage">
      <canvas
        ref={canvasRef}
        className={`map-canvas ${cursorClass}`}
        onMouseDown={onMouseDown}
        onMouseMove={onMouseMove}
        onMouseUp={onMouseUp}
        onDoubleClick={onDoubleClick}
        onWheel={onWheel}
        onContextMenu={(e) => e.preventDefault()}
      />

      {!presenting && aligningUnderlay && (
        <div className="canvas-banner interactive">
          <span>🖐 正在鼠标拖动对齐模组底图</span>
          <button className="btn xs" onClick={onStopAlignUnderlay}>完成对齐</button>
        </div>
      )}

      {!presenting && !aligningUnderlay && polyPoints.length > 0 && (
        <div className="canvas-banner">
          已点击 {polyPoints.length} 个顶点 · 双击 / 右键 / Enter 完成 · Esc 取消
        </div>
      )}

      {!presenting && <div className="tool-hint-pill">{toolHint}</div>}

      <div className="zoom-hud">
        <button
          onClick={() => setView((v) => ({ ...v, scale: clamp(v.scale / 1.2, 0.12, 4.5) }))}
          title="缩小"
        >
          <Minus size={13} />
        </button>
        <span className="zoom-val">{Math.round(view.scale * 100)}%</span>
        <button
          onClick={() => setView((v) => ({ ...v, scale: clamp(v.scale * 1.2, 0.12, 4.5) }))}
          title="放大"
        >
          <Plus size={13} />
        </button>
        <button onClick={fitView} title="适应窗口">
          <Maximize2 size={13} />
        </button>
      </div>
    </div>
  );
};
