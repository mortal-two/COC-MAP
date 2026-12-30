import { describe, expect, it } from 'vitest';
import { createSampleProjects } from '../model/samples';
import {
  addWallsDeduplicated,
  computeSmartGuides,
  createEllipseWalls,
  expandGroupSelections,
  hitTestFloor,
  isEntityLocked,
  pointInRoom,
  roomBounds,
  sampleSmoothPoints,
  sampleWallPoints,
  selectEntitiesInBox,
  snapOpeningToWalls,
  snapPoint,
  translateEntity
} from '../engine/geometry';
import { extractOverworldLandmarks, extractSnapZones, extractSyncablePins } from '../bridge/cocToolBridge';
import { buildZipArchive } from '../engine/zip';
import { getCatalogForMode } from '../model/catalog';
import { computeSecretGroupBounds, listSecretGroups } from '../engine/renderer';
import { cutoutPixels, detectBorderColor } from '../engine/cutout';
import { generateOverworldDraftFromScenario, matchOverworldSymbolForLocation } from '../bridge/pluginHost';
import { RoomRect, WallSegment } from '../model/types';

describe('COC-MAP 2.0 core engine', () => {
  it('snaps openings cleanly onto nearby walls with matching wall angle', () => {
    const walls = [
      { id: 'w1', x1: 100, y1: 200, x2: 500, y2: 200, thickness: 12, style: 'solid' as const },
      { id: 'w2', x1: 500, y1: 200, x2: 500, y2: 600, thickness: 12, style: 'solid' as const }
    ];
    const snapHoriz = snapOpeningToWalls({ x: 312, y: 214 }, walls, 30);
    expect(snapHoriz.wallId).toBe('w1');
    expect(snapHoriz.y).toBe(200);
    expect(snapHoriz.angle).toBeCloseTo(0);

    const snapVert = snapOpeningToWalls({ x: 486, y: 410 }, walls, 30);
    expect(snapVert.wallId).toBe('w2');
    expect(snapVert.x).toBe(500);
    expect(snapVert.angle).toBeCloseTo(Math.PI / 2);
  });

  it('snaps coordinates to grid only when snap is enabled', () => {
    expect(snapPoint({ x: 58, y: 83 }, 40, true)).toEqual({ x: 40, y: 80 });
    expect(snapPoint({ x: 58.2, y: 83.7 }, 40, false)).toEqual({ x: 58, y: 84 });
  });

  it('builds valid multi-floor indoor and overworld sample projects and extracts normalized pins', () => {
    const samples = createSampleProjects();
    expect(samples.length).toBe(2);

    const indoor = samples.find((s) => s.mode === 'indoor')!;
    const overworld = samples.find((s) => s.mode === 'overworld')!;
    expect(indoor.floors.length).toBe(2);
    expect(overworld.theme).toBe('meadow');

    const indoorPins = extractSyncablePins(indoor, indoor.floors[0]);
    expect(indoorPins.length).toBeGreaterThan(0);
    // Secret door must be flagged hidden=true for KP-only redaction in COC Tool
    const secretPin = indoorPins.find((p) => p.label.includes('暗门'));
    expect(secretPin).toBeDefined();
    expect(secretPin?.hidden).toBe(true);
    for (const pin of indoorPins) {
      expect(pin.x).toBeGreaterThanOrEqual(0);
      expect(pin.x).toBeLessThanOrEqual(1);
      expect(pin.y).toBeGreaterThanOrEqual(0);
      expect(pin.y).toBeLessThanOrEqual(1);
    }

    const owPins = extractSyncablePins(overworld, overworld.floors[0]);
    expect(owPins.length).toBeGreaterThanOrEqual(6);
  });

  it('hit-tests and translates floor entities accurately', () => {
    const indoor = createSampleProjects().find((s) => s.mode === 'indoor')!;
    const floor = indoor.floors[0];
    // Lamp l2 sits on top of the desk center (800, 310), while (770, 310) hits the desk itself
    expect(hitTestFloor(floor, 800, 310)).toEqual({ type: 'light', id: 'l2' });
    const hit = hitTestFloor(floor, 770, 310);
    expect(hit).toEqual({ type: 'object', id: 'ob_desk' });

    translateEntity(floor, hit!, 40, -20);
    const desk = floor.objects.find((o) => o.id === 'ob_desk');
    expect(desk?.x).toBe(840);
    expect(desk?.y).toBe(290);
  });

  it('filters catalog appropriately for indoor vs overworld modes', () => {
    const indoorCat = getCatalogForMode('indoor');
    const owCat = getCatalogForMode('overworld');
    expect(indoorCat.some((c) => c.id === 'bookshelf')).toBe(true);
    expect(indoorCat.some((c) => c.id === 'ow_lighthouse')).toBe(false);
    expect(owCat.some((c) => c.id === 'ow_lighthouse')).toBe(true);
    expect(owCat.some((c) => c.id === 'bookshelf')).toBe(false);
  });

  it('detects secret areas, computes tight bounds, and marks pins inside secret rooms hidden by default', () => {
    const samples = createSampleProjects();
    const indoor = samples.find((s) => s.mode === 'indoor')!;
    const overworld = samples.find((s) => s.mode === 'overworld')!;
    const groups = listSecretGroups(indoor.floors[0]);
    expect(groups).toContain('书柜后密室');

    const bounds = computeSecretGroupBounds(indoor.floors[0], '书柜后密室', indoor.width, indoor.height);
    expect(bounds).not.toBeNull();
    expect(bounds!.w).toBeGreaterThan(200);
    expect(bounds!.h).toBeGreaterThan(100);

    const pins = extractSyncablePins(indoor, indoor.floors[0]);
    const secretChestPin = pins.find((p) => p.label === '禁忌典籍箱');
    expect(secretChestPin).toBeDefined();
    expect(secretChestPin?.hidden).toBe(true);
    expect(secretChestPin?.secretGroup).toBe('书柜后密室');

    expect(listSecretGroups(overworld.floors[0])).toContain('深潜者暗礁神殿');
  });

  it('deduplicates collinear shared walls and trims partial wall overlaps cleanly', () => {
    const walls: WallSegment[] = [
      { id: 'w1', x1: 0, y1: 0, x2: 200, y2: 0, thickness: 12, style: 'solid' },
      { id: 'w2', x1: 200, y1: 0, x2: 200, y2: 200, thickness: 12, style: 'solid' }
    ];
    // Adjacent room shares x=200 from y=0..200 (exact reverse overlap) and extends x=200..400, plus a partial overlap x=100..300 on y=0
    const merged = addWallsDeduplicated(walls, [
      { id: 'w_dup', x1: 200, y1: 200, x2: 200, y2: 0, thickness: 12, style: 'solid' },
      { id: 'w_part', x1: 100, y1: 0, x2: 300, y2: 0, thickness: 12, style: 'solid' },
      { id: 'w_new', x1: 400, y1: 0, x2: 400, y2: 200, thickness: 12, style: 'solid' }
    ]);
    // w_dup should be dropped completely, w_part trimmed to x=200..300, w_new kept intact (total 2 + 2 = 4)
    expect(merged.length).toBe(4);
    const trimmed = merged.find((w) => w.id === 'w_part');
    expect(trimmed).toBeDefined();
    expect(Math.min(trimmed!.x1, trimmed!.x2)).toBeCloseTo(200);
    expect(Math.max(trimmed!.x1, trimmed!.x2)).toBeCloseTo(300);
    expect(merged.some((w) => w.id === 'w_dup')).toBe(false);
  });

  it('smooths open and closed paths with Chaikin subdivision while preserving endpoints for open paths', () => {
    const open = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 }
    ];
    const smoothOpen = sampleSmoothPoints(open, false, 2);
    expect(smoothOpen.length).toBeGreaterThan(open.length);
    expect(smoothOpen[0]).toEqual({ x: 0, y: 0 });
    expect(smoothOpen[smoothOpen.length - 1]).toEqual({ x: 100, y: 100 });

    const closed = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 }
    ];
    const smoothClosed = sampleSmoothPoints(closed, true, 2);
    expect(smoothClosed.length).toBe(16);
  });

  it('supports L-shaped polygon room hit-testing, bounds, and marquee box selection', () => {
    const lRoom: RoomRect = {
      id: 'rm_l',
      label: 'L形走廊',
      x: 100,
      y: 100,
      w: 200,
      h: 200,
      points: [
        { x: 100, y: 100 },
        { x: 300, y: 100 },
        { x: 300, y: 200 },
        { x: 200, y: 200 },
        { x: 200, y: 300 },
        { x: 100, y: 300 }
      ],
      material: 'wood'
    };
    expect(roomBounds(lRoom)).toEqual({ x: 100, y: 100, w: 200, h: 200 });
    expect(pointInRoom({ x: 150, y: 150 }, lRoom)).toBe(true);
    expect(pointInRoom({ x: 150, y: 250 }, lRoom)).toBe(true);
    // Cut-out corner of the L-shape must not be inside
    expect(pointInRoom({ x: 250, y: 250 }, lRoom)).toBe(false);

    const indoor = createSampleProjects().find((s) => s.mode === 'indoor')!;
    const boxHits = selectEntitiesInBox(indoor.floors[0], 640, 120, 960, 440);
    expect(boxHits.length).toBeGreaterThan(2);
    expect(boxHits.some((r) => r.id === 'ob_desk')).toBe(true);
  });

  it('auto-detects solid border color, removes outer background, respects inner-hole option, and computes tight crop', () => {
    // Build a 16x16 white-background image with a dark brown 8x8 hollow frame (4..11) and white interior (6..9)
    const W = 16;
    const H = 16;
    const makeBuf = () => {
      const data = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const inOuter = x >= 4 && x <= 11 && y >= 4 && y <= 11;
          const inHole = x >= 6 && x <= 9 && y >= 6 && y <= 9;
          if (inOuter && !inHole) {
            data[i] = 90;
            data[i + 1] = 55;
            data[i + 2] = 30;
            data[i + 3] = 255;
          } else {
            data[i] = 252;
            data[i + 1] = 252;
            data[i + 2] = 250;
            data[i + 3] = 255;
          }
        }
      }
      return data;
    };

    const buf1 = makeBuf();
    const bg = detectBorderColor(buf1, W, H);
    expect(bg[0]).toBeGreaterThan(245);
    expect(bg[1]).toBeGreaterThan(245);

    // Default: outer white removed, enclosed white hole preserved
    const r1 = cutoutPixels(buf1, W, H, { tolerance: 30, removeInnerHoles: false, softEdge: false, crop: true });
    expect(buf1[3]).toBe(0); // corner (0,0) transparent
    expect(buf1[(4 * W + 4) * 4 + 3]).toBe(255); // frame pixel opaque
    expect(buf1[(7 * W + 7) * 4 + 3]).toBe(255); // enclosed hole kept when removeInnerHoles=false
    expect(r1.cropRect.w).toBeLessThan(W);
    expect(r1.cropRect.h).toBeLessThan(H);

    // With removeInnerHoles=true: enclosed white hole also cleared
    const buf2 = makeBuf();
    cutoutPixels(buf2, W, H, { tolerance: 30, removeInnerHoles: true, softEdge: false, crop: true });
    expect(buf2[(7 * W + 7) * 4 + 3]).toBe(0);
    expect(buf2[(4 * W + 4) * 4 + 3]).toBe(255);
  });

  it('matches scenario location names to 1920s sprites and auto-tags unrevealed places as secret areas', () => {
    expect(matchOverworldSymbolForLocation('沉思礼拜堂')).toBe('ow_church');
    expect(matchOverworldSymbolForLocation('米斯卡托尼克大学图书馆')).toBe('ow_library');
    expect(matchOverworldSymbolForLocation('罗克斯伯里疗养院')).toBe('ow_hospital');
    expect(matchOverworldSymbolForLocation('因斯茅斯灯塔')).toBe('ow_lighthouse');
    expect(matchOverworldSymbolForLocation('未知异界入口')).toBe('poi_node');

    const draft = generateOverworldDraftFromScenario(
      {
        ok: true,
        room: '阿卡姆夜话',
        rooms: [{ room: '阿卡姆夜话', players: 3, hasPassword: false }],
        title: '鬼屋奇谈',
        locations: [
          { id: 'l1', name: '中央图书馆', parent: null, desc: '查旧报纸', revealed: true, hasMap: false },
          { id: 'l2', name: '深潜者神殿', parent: null, desc: '海下秘密祭坛', revealed: false, hasMap: false }
        ],
        clues: [
          { id: 'c1', title: '泛黄剪报', revealed: true },
          { id: 'c2', title: '密室钥匙', revealed: false }
        ],
        npcs: []
      },
      {
        theme: 'autumn',
        markUnrevealedAsSecret: true,
        addRoadsAndTrees: true,
        includeClues: true
      }
    );

    expect(draft.mode).toBe('overworld');
    expect(draft.theme).toBe('autumn');
    const fl = draft.floors[0];
    const lib = fl.objects.find((o) => o.label === '中央图书馆');
    const temple = fl.objects.find((o) => o.label === '深潜者神殿');
    expect(lib?.symbolId).toBe('ow_library');
    expect(lib?.secretGroup).toBeUndefined();
    expect(temple?.symbolId).toBe('ow_church');
    expect(temple?.secretGroup).toBe('深潜者神殿');
    expect(fl.paths.length).toBeGreaterThanOrEqual(2);
    const secClue = fl.objects.find((o) => o.label === '密室钥匙');
    expect(secClue?.secretGroup).toContain('密室钥匙');
  });

  it('supports circular/ellipse rooms, curved arc walls, and tangent door snapping along curves', () => {
    const circleRoom: RoomRect = {
      id: 'rm_tower',
      x: 100,
      y: 100,
      w: 200,
      h: 200,
      shape: 'ellipse',
      material: 'stone'
    };
    expect(pointInRoom({ x: 200, y: 200 }, circleRoom)).toBe(true);
    expect(pointInRoom({ x: 295, y: 200 }, circleRoom)).toBe(true);
    // Corner of bounding box is outside the inscribed circle!
    expect(pointInRoom({ x: 105, y: 105 }, circleRoom)).toBe(false);

    let seq = 0;
    const arcWalls = createEllipseWalls(100, 100, 200, 200, 12, 'hatched', () => `aw_${seq++}`);
    expect(arcWalls.length).toBe(8);
    expect(arcWalls[0].curve).toBeDefined();

    const sampled = sampleWallPoints(arcWalls[0], 16);
    expect(sampled.length).toBe(17);

    // Door placed near top of circular tower (200, 102) snaps cleanly to top arc with near-horizontal tangent
    const snapped = snapOpeningToWalls({ x: 200, y: 103 }, arcWalls, 25);
    expect(snapped.wallId).not.toBeNull();
    expect(Math.abs(snapped.y - 100)).toBeLessThanOrEqual(4);

    // Translating a curved wall shifts its control point too
    const indoor = createSampleProjects().find((s) => s.mode === 'indoor')!;
    const floor = indoor.floors[0];
    const curved: WallSegment = {
      id: 'w_arc_test',
      x1: 100,
      y1: 200,
      x2: 300,
      y2: 200,
      curve: { cx: 200, cy: 120 },
      thickness: 12,
      style: 'solid'
    };
    floor.walls.push(curved);
    // Hit test at apex of Bezier: t=0.5 -> y = 0.25*200 + 0.5*120 + 0.25*200 = 160
    expect(hitTestFloor(floor, 200, 160)).toEqual({ type: 'wall', id: 'w_arc_test' });
    translateEntity(floor, { type: 'wall', id: 'w_arc_test' }, 30, -10);
    expect(curved.curve).toEqual({ cx: 230, cy: 110 });
  });

  it('handles entity grouping, lock checks, and smart alignment guide snapping', () => {
    const indoor = createSampleProjects().find((s) => s.mode === 'indoor')!;
    const floor = indoor.floors[0];
    const [a, b] = floor.objects;
    a.groupId = 'grp_study';
    b.groupId = 'grp_study';
    a.locked = true;

    expect(isEntityLocked(floor, { type: 'object', id: a.id })).toBe(true);
    expect(isEntityLocked(floor, { type: 'object', id: b.id })).toBe(false);

    const expanded = expandGroupSelections(floor, [{ type: 'object', id: a.id }]);
    expect(expanded.length).toBe(2);
    expect(expanded.some((r) => r.id === b.id)).toBe(true);

    // Smart guide aligns object b's center X to object a's center X on an isolated floor
    const isolatedFloor = {
      ...floor,
      rooms: [],
      walls: [],
      openings: [],
      lights: [],
      labels: [],
      paths: [],
      zones: [],
      objects: [
        { ...a, id: 'iso_a', x: 400, y: 300, w: 60, h: 60, rotation: 0 },
        { ...b, id: 'iso_b', x: 200, y: 500, w: 80, h: 40, rotation: 0 }
      ]
    };
    const smart = computeSmartGuides(
      isolatedFloor,
      [{ type: 'object', id: 'iso_b' }],
      203, // target cx = 403, within 8px of iso_a.x = 400
      0,
      indoor.width,
      indoor.height,
      8
    );
    expect(smart.snapDx).toBeCloseTo(200, 1);
    expect(smart.guides.some((g) => g.axis === 'x' && Math.abs(g.pos - 400) < 0.5)).toBe(true);
  });

  it('extracts named overworld landmarks for reverse location-tree sync and builds valid ZIP archives', () => {
    const overworld = createSampleProjects().find((s) => s.mode === 'overworld')!;
    const landmarks = extractOverworldLandmarks(overworld, overworld.floors[0]);
    expect(landmarks.length).toBeGreaterThanOrEqual(5);
    const secretShrine = landmarks.find((l) => l.secretGroup === '深潜者暗礁神殿');
    expect(secretShrine).toBeDefined();
    expect(secretShrine?.revealed).toBe(false);

    const zip = buildZipArchive([
      { name: 'PL纯净版/1F.png', data: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]) },
      { name: 'KP完整版/1F.png', data: new Uint8Array([1, 2, 3, 4]) }
    ]);
    // Local file header signature PK\x03\x04
    expect(zip[0]).toBe(0x50);
    expect(zip[1]).toBe(0x4b);
    expect(zip[2]).toBe(0x03);
    expect(zip[3]).toBe(0x04);
    // End of central directory signature PK\x05\x06 at tail
    expect(zip[zip.length - 22]).toBe(0x50);
    expect(zip[zip.length - 21]).toBe(0x4b);
    expect(zip[zip.length - 20]).toBe(0x05);
    expect(zip[zip.length - 19]).toBe(0x06);
  });

  it('extracts normalized snap zones for rooms, labeled indoor objects, overworld landmarks, and secret rooms', () => {
    const samples = createSampleProjects();
    const indoor = samples.find((s) => s.mode === 'indoor')!;
    const overworld = samples.find((s) => s.mode === 'overworld')!;

    const indoorZones = extractSnapZones(indoor, indoor.floors[0]);
    const studyZone = indoorZones.find((z) => z.kind === 'room' && z.name === '主人书房');
    const deskZone = indoorZones.find((z) => z.kind === 'object' && z.name === '红木书桌');
    const secretZone = indoorZones.find((z) => z.secretGroup === '书柜后密室');
    expect(studyZone).toBeDefined();
    expect(deskZone).toBeDefined();
    expect(secretZone).toBeDefined();
    expect(studyZone!.w).toBeGreaterThan(0.2);
    expect(studyZone!.cx).toBeGreaterThan(0);
    expect(studyZone!.cx).toBeLessThan(1);

    const owZones = extractSnapZones(overworld, overworld.floors[0]);
    expect(owZones.some((z) => z.kind === 'landmark')).toBe(true);
    expect(owZones.some((z) => z.secretGroup === '深潜者暗礁神殿')).toBe(true);

    // Module-underlay invisible snap_zone polygons also export as room-type snapZones
    indoor.floors[0].zones.push({
      id: 'zn_underlay_1',
      kind: 'snap_zone',
      label: '模组原图·阁楼暗室',
      opacity: 0.5,
      points: [
        { x: 100, y: 100 },
        { x: 300, y: 100 },
        { x: 300, y: 260 },
        { x: 100, y: 260 }
      ]
    });
    const withUnderlaySnap = extractSnapZones(indoor, indoor.floors[0]);
    const underlaySnap = withUnderlaySnap.find((z) => z.name === '模组原图·阁楼暗室');
    expect(underlaySnap).toBeDefined();
    expect(underlaySnap?.kind).toBe('room');
  });
});
