import React, { useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpToLine,
  Copy,
  Eraser,
  Eye,
  EyeOff,
  Group,
  Lock,
  Move,
  RotateCw,
  Trash2,
  Ungroup,
  Unlock,
  Upload
} from 'lucide-react';
import {
  FloorMaterial,
  LayerKey,
  MapFloor,
  MapObject,
  MapPath,
  MapProject,
  MapZone,
  OpeningKind,
  PathKind,
  PointLight,
  RoomRect,
  SelectionRef,
  TextLabel,
  ToolId,
  WallOpening,
  WallSegment,
  ZoneKind
} from '../model/types';
import { FLOOR_MATERIALS } from '../model/themes';
import { clamp, getEntityByRef, getEntityGroupId, isEntityLocked, pointInRoom } from '../engine/geometry';
import { listSecretGroups } from '../engine/renderer';
import { ToolOptions } from '../store/useEditorStore';

interface InspectorProps {
  project: MapProject;
  floor: MapFloor;
  tool: ToolId;
  toolOpts: ToolOptions;
  selection: SelectionRef | null;
  selections: SelectionRef[];
  aligningUnderlay: boolean;
  onToggleAlignUnderlay: () => void;
  onChangeTool: (t: ToolId) => void;
  onChangeToolOpts: (patch: Partial<ToolOptions>) => void;
  onCommitProject: (updater: (p: MapProject) => void, recordHistory?: boolean) => void;
  onCommitFloor: (updater: (f: MapFloor, p: MapProject) => void, recordHistory?: boolean) => void;
  onDeleteSelection: () => void;
  onDuplicateSelection: () => void;
  onReorderSelection: (dir: 'front' | 'back') => void;
  onGroupSelection: () => void;
  onUngroupSelection: () => void;
  onToggleLockSelection: () => void;
  onImportUnderlay: (files: FileList) => void;
}

const LAYER_LABELS: Array<{ key: LayerKey; name: string }> = [
  { key: 'underlay', name: '模组底图' },
  { key: 'zones', name: '地形 / 遮罩' },
  { key: 'rooms', name: '房间地板' },
  { key: 'paths', name: '道路 / 路线' },
  { key: 'walls', name: '墙体与门窗' },
  { key: 'objects', name: '家具与地标' },
  { key: 'lights', name: '光影氛围' },
  { key: 'labels', name: '文字标注' }
];

const SCATTER_PRESETS: Array<{ id: string; label: string }> = [
  { id: 'tree', label: '橡树' },
  { id: 'ow_tree_flower', label: '开花灌木' },
  { id: 'bush', label: '绿灌木' },
  { id: 'ow_rock', label: '碎岩石' },
  { id: 'gravestone', label: '墓碑' },
  { id: 'crate', label: '木箱' },
  { id: 'barrel', label: '木桶' }
];

const SWATCHES = ['#c8a24b', '#8d3124', '#4d7682', '#5c8a54', '#7a5aa0', '#c78c52', '#d4d0c8'];

export const Inspector: React.FC<InspectorProps> = ({
  project,
  floor,
  tool,
  toolOpts,
  selection,
  selections,
  aligningUnderlay,
  onToggleAlignUnderlay,
  onChangeTool,
  onChangeToolOpts,
  onCommitProject,
  onCommitFloor,
  onDeleteSelection,
  onDuplicateSelection,
  onReorderSelection,
  onGroupSelection,
  onUngroupSelection,
  onToggleLockSelection,
  onImportUnderlay
}) => {
  const bgRef = useRef<HTMLInputElement>(null);
  const [tab, setTab] = useState<'scene' | 'underlay' | 'layers'>('scene');
  const entity = getEntityByRef(floor, selection);

  const renderToolQuickBar = () => {
    if (tool === 'room') {
      return (
        <section className="insp-sec highlight-sec">
          <h3>画房间设置</h3>
          <label>房间形状</label>
          <div className="btn-row" style={{ marginBottom: 6 }}>
            <button
              className={`btn xs ${toolOpts.roomShape === 'rect' ? 'primary' : 'ghost'}`}
              onClick={() => onChangeToolOpts({ roomShape: 'rect' })}
            >
              矩形
            </button>
            <button
              className={`btn xs ${toolOpts.roomShape === 'ellipse' ? 'primary' : 'ghost'}`}
              onClick={() => onChangeToolOpts({ roomShape: 'ellipse' })}
            >
              圆形 / 椭圆
            </button>
            <button
              className={`btn xs ${toolOpts.roomShape === 'poly' ? 'primary' : 'ghost'}`}
              onClick={() => onChangeToolOpts({ roomShape: 'poly' })}
            >
              L 形 / 多边形
            </button>
          </div>
          <label>地板材质</label>
          <select
            value={toolOpts.floorMaterial}
            onChange={(e) => onChangeToolOpts({ floorMaterial: e.target.value as FloorMaterial })}
          >
            {FLOOR_MATERIALS.map((m) => (
              <option key={m.id} value={m.id}>{m.label}</option>
            ))}
          </select>
          <label className="chk-row">
            <input
              type="checkbox"
              checked={toolOpts.roomAutoWalls}
              onChange={(e) => onChangeToolOpts({ roomAutoWalls: e.target.checked })}
            />
            <span>自动生成围墙（相邻公共墙自动去重）</span>
          </label>
        </section>
      );
    }
    if (tool === 'scatter') {
      const toggleItem = (id: string) => {
        const has = toolOpts.scatterSymbols.includes(id);
        const next = has
          ? toolOpts.scatterSymbols.filter((x) => x !== id)
          : [...toolOpts.scatterSymbols, id];
        onChangeToolOpts({ scatterSymbols: next.length ? next : ['tree'] });
      };
      return (
        <section className="insp-sec highlight-sec">
          <h3>景观撒点笔刷（按住涂抹）</h3>
          <label>选择要混合撒出的元素</label>
          <div className="pin-preview" style={{ marginBottom: 8 }}>
            {SCATTER_PRESETS.map((it) => (
              <button
                key={it.id}
                type="button"
                className={`cat-pill ${toolOpts.scatterSymbols.includes(it.id) ? 'active' : ''}`}
                onClick={() => toggleItem(it.id)}
              >
                {it.label}
              </button>
            ))}
          </div>
          <label>撒点间距：{toolOpts.scatterSpacing} px</label>
          <input
            type="range"
            min={36}
            max={160}
            value={toolOpts.scatterSpacing}
            onChange={(e) => onChangeToolOpts({ scatterSpacing: Number(e.target.value) })}
          />
          <label className="chk-row">
            <input
              type="checkbox"
              checked={toolOpts.scatterRandomScale}
              onChange={(e) => onChangeToolOpts({ scatterRandomScale: e.target.checked })}
            />
            <span>随机大小变化（更自然）</span>
          </label>
          <label className="chk-row">
            <input
              type="checkbox"
              checked={toolOpts.scatterRandomRotate}
              onChange={(e) => onChangeToolOpts({ scatterRandomRotate: e.target.checked })}
            />
            <span>随机旋转角度</span>
          </label>
        </section>
      );
    }
    if (tool === 'wall') {
      return (
        <section className="insp-sec highlight-sec">
          <h3>画墙设置</h3>
          <label>墙体形态</label>
          <div className="btn-row" style={{ marginBottom: 6 }}>
            <button
              className={`btn sm ${!toolOpts.wallCurved ? 'primary' : 'ghost'}`}
              onClick={() => onChangeToolOpts({ wallCurved: false })}
            >
              直线折墙
            </button>
            <button
              className={`btn sm ${toolOpts.wallCurved ? 'primary' : 'ghost'}`}
              onClick={() => onChangeToolOpts({ wallCurved: true })}
            >
              弧形弯墙
            </button>
          </div>
          <label>墙体样式</label>
          <select
            value={toolOpts.wallStyle}
            onChange={(e) => onChangeToolOpts({ wallStyle: e.target.value as 'solid' | 'hatched' | 'dashed' })}
          >
            <option value="hatched">斜线排线外墙</option>
            <option value="solid">实心内隔墙</option>
            <option value="dashed">虚线半墙 / 栏杆</option>
          </select>
          <label>厚度：{toolOpts.wallThickness} px</label>
          <input
            type="range"
            min={6}
            max={26}
            value={toolOpts.wallThickness}
            onChange={(e) => onChangeToolOpts({ wallThickness: Number(e.target.value) })}
          />
        </section>
      );
    }
    if (tool === 'opening') {
      return (
        <section className="insp-sec highlight-sec">
          <h3>放门窗（贴近墙边自动对齐）</h3>
          <label>门窗样式</label>
          <select
            value={toolOpts.openingKind}
            onChange={(e) => onChangeToolOpts({ openingKind: e.target.value as OpeningKind })}
          >
            <option value="door">普通单开门</option>
            <option value="door_locked">上锁的门（同步小工具 🔒）</option>
            <option value="door_double">双开大门</option>
            <option value="door_secret">隐藏暗门（导出玩家图自动隐藏）</option>
            <option value="window">窗户</option>
            <option value="arch">拱门通道</option>
          </select>
          <label>宽度：{toolOpts.openingWidth} px</label>
          <input
            type="range"
            min={32}
            max={140}
            value={toolOpts.openingWidth}
            onChange={(e) => onChangeToolOpts({ openingWidth: Number(e.target.value) })}
          />
        </section>
      );
    }
    if (tool === 'path') {
      return (
        <section className="insp-sec highlight-sec">
          <h3>画道路 / 路线（独立于主题）</h3>
          <select
            value={toolOpts.pathKind}
            onChange={(e) => onChangeToolOpts({ pathKind: e.target.value as PathKind })}
          >
            <option value="road">石板主干道</option>
            <option value="street">鹅卵石踏脚石小径</option>
            <option value="dirt_road">乡间土路 / 车辙泥路</option>
            <option value="railway">铁路轨道</option>
            <option value="river">溪流 / 河道（带水岸石）</option>
            <option value="route">调查虚线箭头路线</option>
            <option value="coast">海岸线</option>
          </select>
          <label>宽度：{toolOpts.pathWidth} px</label>
          <input
            type="range"
            min={3}
            max={36}
            value={toolOpts.pathWidth}
            onChange={(e) => onChangeToolOpts({ pathWidth: Number(e.target.value) })}
          />
          <label className="chk-row">
            <input
              type="checkbox"
              checked={toolOpts.pathSmooth}
              onChange={(e) => onChangeToolOpts({ pathSmooth: e.target.checked })}
            />
            <span>平滑曲线（自然弯曲）</span>
          </label>
        </section>
      );
    }
    if (tool === 'zone') {
      return (
        <section className="insp-sec highlight-sec">
          <h3>画地形 / 吸附定位区</h3>
          <select
            value={toolOpts.zoneKind}
            onChange={(e) => onChangeToolOpts({ zoneKind: e.target.value as ZoneKind })}
          >
            <option value="water">池塘 / 湖泊（带水岸石）</option>
            <option value="forest">森林 / 沼泽</option>
            <option value="district">城建街区</option>
            <option value="cemetery">墓园 / 禁区</option>
            <option value="highlight">重点标注区</option>
            <option value="snap_zone">🧲 透明吸附定位区（导出不可见，专供小工具吸附）</option>
          </select>
          {toolOpts.zoneKind === 'snap_zone' ? (
            <p className="hint" style={{ marginTop: 6 }}>
              适合在导入的模组原图 / AI 底图上框出房间或地点；导出 PNG 时完全隐形，推到小工具后棋子靠近自动吸附并显示位置名。
            </p>
          ) : (
            <label className="chk-row">
              <input
                type="checkbox"
                checked={toolOpts.zoneSmooth}
                onChange={(e) => onChangeToolOpts({ zoneSmooth: e.target.checked })}
              />
              <span>平滑曲线边界（适合池塘/自然地形）</span>
            </label>
          )}
        </section>
      );
    }
    if (tool === 'spoiler_mask') {
      return (
        <section className="insp-sec highlight-sec">
          <h3>遮盖原图剧透</h3>
          <p className="hint">逐点框选模组原图上需要遮住的暗门或文字，双击闭合即可用底纸色盖掉。</p>
        </section>
      );
    }
    if (tool === 'light') {
      return (
        <section className="insp-sec highlight-sec">
          <h3>放置点光源</h3>
          <div className="swatch-row">
            {['#ffbe66', '#ff8c42', '#90c8ff', '#a872f0', '#70e098'].map((c) => (
              <button
                key={c}
                className={`swatch ${toolOpts.lightColor === c ? 'on' : ''}`}
                style={{ background: c }}
                onClick={() => onChangeToolOpts({ lightColor: c })}
              />
            ))}
            <input
              type="color"
              value={toolOpts.lightColor}
              onChange={(e) => onChangeToolOpts({ lightColor: e.target.value })}
            />
          </div>
          <label>光圈半径：{toolOpts.lightRadius} px</label>
          <input
            type="range"
            min={60}
            max={480}
            value={toolOpts.lightRadius}
            onChange={(e) => onChangeToolOpts({ lightRadius: Number(e.target.value) })}
          />
        </section>
      );
    }
    if (tool === 'label') {
      return (
        <section className="insp-sec highlight-sec">
          <h3>添加文字标注</h3>
          <select
            value={toolOpts.labelStyle}
            onChange={(e) =>
              onChangeToolOpts({ labelStyle: e.target.value as 'room' | 'banner' | 'note' | 'kp_secret' })
            }
          >
            <option value="room">房间 / 地点名称</option>
            <option value="banner">大标题铭牌</option>
            <option value="note">说明批注</option>
            <option value="kp_secret">仅 KP 机密标注（导出不显示）</option>
          </select>
        </section>
      );
    }
    return null;
  };

  // Multi-selection batch panel
  if (selections.length > 1) {
    const existingGroups = listSecretGroups(floor);
    const hasGrouped = selections.some((ref) => !!getEntityGroupId(floor, ref));
    const allLocked = selections.every((ref) => isEntityLocked(floor, ref));
    const setBatchSecret = (val: string | undefined) => {
      onCommitFloor((f) => {
        for (const ref of selections) {
          const item = getEntityByRef(f, ref) as { secretGroup?: string } | null;
          if (item) item.secretGroup = val;
        }
      });
    };
    return (
      <aside className="inspector">
        <section className="insp-sec highlight-sec">
          <h3>已多选 {selections.length} 个元素</h3>
          <p className="hint" style={{ marginBottom: 10 }}>
            在画布上拖动其中任意未锁定元素即可整组移动（拖动时自动弹出智能对齐参考线）。
          </p>
          <div className="btn-row" style={{ marginBottom: 6 }}>
            <button className="btn ghost sm" onClick={onGroupSelection} title="将选中元素合并为一个组合 (Ctrl+G)">
              <Group size={13} /> 打组 (Ctrl+G)
            </button>
            {hasGrouped && (
              <button className="btn ghost sm" onClick={onUngroupSelection} title="拆分组合 (Ctrl+Shift+G)">
                <Ungroup size={13} /> 拆组
              </button>
            )}
          </div>
          <div className="btn-row" style={{ marginBottom: 6 }}>
            <button
              className={`btn sm ${allLocked ? 'primary' : 'ghost'}`}
              onClick={onToggleLockSelection}
              title="锁定后防误拖、防误删 (Ctrl+L)"
            >
              {allLocked ? <Unlock size={13} /> : <Lock size={13} />} {allLocked ? '解锁整组' : '锁定防误拖'}
            </button>
          </div>
          <div className="btn-row" style={{ marginBottom: 6 }}>
            <button className="btn ghost sm" onClick={() => onReorderSelection('front')}>
              <ArrowUpToLine size={13} /> 整组置顶
            </button>
            <button className="btn ghost sm" onClick={() => onReorderSelection('back')}>
              <ArrowDownToLine size={13} /> 整组置底
            </button>
          </div>
          <div className="btn-row">
            <button className="btn ghost sm" onClick={onDuplicateSelection}>
              <Copy size={13} /> 复制整组
            </button>
            <button className="btn danger sm" onClick={onDeleteSelection}>
              <Trash2 size={13} /> 删除整组
            </button>
          </div>
        </section>

        <section className="insp-sec secret-sec">
          <h3>
            <Lock size={12} style={{ verticalAlign: -1, marginRight: 4 }} />
            批量归入隐藏区域
          </h3>
          <div className="btn-row">
            <button
              className="btn ghost sm"
              onClick={() => {
                const name = window.prompt('输入隐藏区域开关名称', existingGroups[0] || '隐藏密室');
                if (name && name.trim()) setBatchSecret(name.trim());
              }}
            >
              🔒 整组设为隐藏
            </button>
            <button className="btn ghost sm" onClick={() => setBatchSecret(undefined)}>
              取消隐藏
            </button>
          </div>
        </section>
      </aside>
    );
  }

  // Single selection panel
  if (selection && entity) {
    const existingGroups = listSecretGroups(floor);
    const curSecret = (entity as { secretGroup?: string }).secretGroup || '';
    const defaultGroupName =
      ((entity as { label?: string }).label || '').trim() ||
      existingGroups[0] ||
      `隐藏区域 ${existingGroups.length + 1}`;
    const canReorder = ['object', 'room', 'zone', 'path', 'wall'].includes(selection.type);

    const setSecretGroup = (val: string | undefined) => {
      onCommitFloor((f) => {
        const target = getEntityByRef(f, selection) as { secretGroup?: string } | null;
        if (target) target.secretGroup = val;
      });
    };

    const adoptRoomContents = (r: RoomRect, grpName: string) => {
      onCommitFloor((f) => {
        for (const w of f.walls) {
          if (pointInRoom({ x: w.x1, y: w.y1 }, r, 12) && pointInRoom({ x: w.x2, y: w.y2 }, r, 12)) {
            const mid = { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2 };
            const touchesPublicRoom = f.rooms.some(
              (other) => other.id !== r.id && !(other.secretGroup || '').trim() && pointInRoom(mid, other, 6)
            );
            if (!touchesPublicRoom) w.secretGroup = grpName;
          }
        }
        for (const o of f.objects) if (pointInRoom({ x: o.x, y: o.y }, r, 10)) o.secretGroup = grpName;
        for (const op of f.openings) if (pointInRoom({ x: op.x, y: op.y }, r, 12)) op.secretGroup = grpName;
        for (const lt of f.lights) if (pointInRoom({ x: lt.x, y: lt.y }, r, 10)) lt.secretGroup = grpName;
        for (const lb of f.labels) if (pointInRoom({ x: lb.x, y: lb.y }, r, 10)) lb.secretGroup = grpName;
      });
    };

    const curLocked = isEntityLocked(floor, selection);
    const curGroupId = getEntityGroupId(floor, selection);

    return (
      <aside className="inspector">
        <section className="insp-sec highlight-sec">
          <div className="sec-head">
            <h3>{curLocked ? '🔒 已锁定' : '当前选中'}</h3>
            <div className="sec-btns">
              <button
                className={`btn xs ${curLocked ? 'primary' : 'ghost'}`}
                onClick={onToggleLockSelection}
                title="锁定/解锁元素 (Ctrl+L)"
              >
                {curLocked ? <Unlock size={12} /> : <Lock size={12} />} {curLocked ? '解锁' : '锁定'}
              </button>
              <button className="btn ghost xs" onClick={onDuplicateSelection} title="复制 (Ctrl+D)">
                <Copy size={12} />
              </button>
              <button className="btn danger xs" onClick={onDeleteSelection} title="删除 (Delete)">
                <Trash2 size={12} />
              </button>
            </div>
          </div>

          {curGroupId && (
            <button
              className="btn ghost xs full"
              style={{ marginBottom: 6 }}
              onClick={onUngroupSelection}
            >
              <Ungroup size={12} /> 拆分所在组合 (Ctrl+Shift+G)
            </button>
          )}

          {canReorder && (
            <div className="btn-row" style={{ marginBottom: 8 }}>
              <button
                className="btn ghost xs"
                onClick={() => onReorderSelection('front')}
                title="放到同层最前面"
              >
                <ArrowUpToLine size={12} /> 置顶
              </button>
              <button
                className="btn ghost xs"
                onClick={() => onReorderSelection('back')}
                title="沉到同层最底层（如把地毯压到沙发下）"
              >
                <ArrowDownToLine size={12} /> 置底
              </button>
            </div>
          )}

          {selection.type === 'object' && (() => {
            const obj = entity as MapObject;
            return (
              <>
                <label>名称标注</label>
                <input
                  type="text"
                  value={obj.label || ''}
                  placeholder="留空则不显示名字"
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.objects.find((x) => x.id === obj.id);
                      if (item) item.label = e.target.value;
                    }, false)
                  }
                />
                <div className="btn-row" style={{ marginTop: 8 }}>
                  <button
                    className="btn ghost sm"
                    onClick={() =>
                      onCommitFloor((f) => {
                        const item = f.objects.find((x) => x.id === obj.id);
                        if (item) item.rotation = (item.rotation + 90) % 360;
                      })
                    }
                  >
                    <RotateCw size={13} /> 旋转 90°
                  </button>
                  <button
                    className="btn ghost sm"
                    onClick={() =>
                      onCommitFloor((f) => {
                        const item = f.objects.find((x) => x.id === obj.id);
                        if (item) item.flipX = !item.flipX;
                      })
                    }
                  >
                    水平翻转
                  </button>
                </div>
                <div className="two-col">
                  <div>
                    <label>宽</label>
                    <input
                      type="number"
                      value={Math.round(obj.w)}
                      onChange={(e) =>
                        onCommitFloor((f) => {
                          const item = f.objects.find((x) => x.id === obj.id);
                          if (item) item.w = Math.max(16, Number(e.target.value) || 40);
                        }, false)
                      }
                    />
                  </div>
                  <div>
                    <label>高</label>
                    <input
                      type="number"
                      value={Math.round(obj.h)}
                      onChange={(e) =>
                        onCommitFloor((f) => {
                          const item = f.objects.find((x) => x.id === obj.id);
                          if (item) item.h = Math.max(16, Number(e.target.value) || 40);
                        }, false)
                      }
                    />
                  </div>
                </div>
                <div className="two-col">
                  <div>
                    <label>编号徽章</label>
                    <input
                      type="text"
                      value={obj.badge || ''}
                      placeholder="如 01"
                      onChange={(e) =>
                        onCommitFloor((f) => {
                          const item = f.objects.find((x) => x.id === obj.id);
                          if (item) item.badge = e.target.value.slice(0, 4);
                        }, false)
                      }
                    />
                  </div>
                  <div>
                    <label>角度 (°)</label>
                    <input
                      type="number"
                      value={Math.round(obj.rotation)}
                      onChange={(e) =>
                        onCommitFloor((f) => {
                          const item = f.objects.find((x) => x.id === obj.id);
                          if (item) item.rotation = Number(e.target.value) || 0;
                        }, false)
                      }
                    />
                  </div>
                </div>
                <label>微调染色</label>
                <div className="swatch-row">
                  {SWATCHES.map((c) => (
                    <button
                      key={c}
                      className={`swatch ${obj.tint === c ? 'on' : ''}`}
                      style={{ background: c }}
                      onClick={() =>
                        onCommitFloor((f) => {
                          const item = f.objects.find((x) => x.id === obj.id);
                          if (item) item.tint = c;
                        })
                      }
                    />
                  ))}
                  <button
                    className="btn ghost xs"
                    onClick={() =>
                      onCommitFloor((f) => {
                        const item = f.objects.find((x) => x.id === obj.id);
                        if (item) item.tint = undefined;
                      })
                    }
                  >
                    原色
                  </button>
                </div>
                <label className="chk-row">
                  <input
                    type="checkbox"
                    checked={!!obj.syncPin}
                    onChange={(e) =>
                      onCommitFloor((f) => {
                        const item = f.objects.find((x) => x.id === obj.id);
                        if (item) item.syncPin = e.target.checked;
                      })
                    }
                  />
                  <span>推送小工具时附带此点位图钉</span>
                </label>
              </>
            );
          })()}

          {selection.type === 'room' && (() => {
            const r = entity as RoomRect;
            return (
              <>
                <label>房间名称（同步小工具棋子吸附位置名）</label>
                <input
                  type="text"
                  value={r.label || ''}
                  placeholder="如：门厅 / 书房 / 祭坛室"
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.rooms.find((x) => x.id === r.id);
                      if (item) item.label = e.target.value;
                    }, false)
                  }
                />
                <label>地板材质</label>
                <select
                  value={r.material}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.rooms.find((x) => x.id === r.id);
                      if (item) item.material = e.target.value as FloorMaterial;
                    })
                  }
                >
                  {FLOOR_MATERIALS.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
                {!r.points ? (
                  <div className="two-col">
                    <div>
                      <label>宽 (px)</label>
                      <input
                        type="number"
                        value={Math.round(r.w)}
                        onChange={(e) =>
                          onCommitFloor((f) => {
                            const item = f.rooms.find((x) => x.id === r.id);
                            if (item) item.w = Math.max(20, Number(e.target.value) || 40);
                          })
                        }
                      />
                    </div>
                    <div>
                      <label>高 (px)</label>
                      <input
                        type="number"
                        value={Math.round(r.h)}
                        onChange={(e) =>
                          onCommitFloor((f) => {
                            const item = f.rooms.find((x) => x.id === r.id);
                            if (item) item.h = Math.max(20, Number(e.target.value) || 40);
                          })
                        }
                      />
                    </div>
                  </div>
                ) : (
                  <p className="hint" style={{ marginTop: 6 }}>
                    多边形房间：拖动金色顶点改形状、点边中点加拐角、右键顶点删除。
                  </p>
                )}
              </>
            );
          })()}

          {selection.type === 'wall' && (() => {
            const w = entity as WallSegment;
            return (
              <>
                <label>墙体样式</label>
                <select
                  value={w.style}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.walls.find((x) => x.id === w.id);
                      if (item) item.style = e.target.value as 'solid' | 'hatched' | 'dashed';
                    })
                  }
                >
                  <option value="hatched">斜线排线外墙</option>
                  <option value="solid">实心内隔墙</option>
                  <option value="dashed">虚线半墙</option>
                </select>
                <label>厚度：{w.thickness} px</label>
                <input
                  type="range"
                  min={6}
                  max={28}
                  value={w.thickness}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.walls.find((x) => x.id === w.id);
                      if (item) item.thickness = Number(e.target.value);
                    }, false)
                  }
                />
                <button
                  className="btn ghost sm full"
                  style={{ marginTop: 8 }}
                  onClick={() =>
                    onCommitFloor((f) => {
                      const item = f.walls.find((x) => x.id === w.id);
                      if (!item) return;
                      if (item.curve) {
                        item.curve = undefined;
                      } else {
                        const dx = item.x2 - item.x1;
                        const dy = item.y2 - item.y1;
                        const len = Math.max(1, Math.hypot(dx, dy));
                        const bend = Math.min(80, Math.max(28, len * 0.25));
                        item.curve = {
                          cx: Math.round((item.x1 + item.x2) / 2 - (dy / len) * bend),
                          cy: Math.round((item.y1 + item.y2) / 2 + (dx / len) * bend)
                        };
                      }
                    })
                  }
                >
                  {w.curve ? '拉直为直线墙' : '转为弧形弯墙（拖画布蓝点调弧度）'}
                </button>
                <p className="hint" style={{ marginTop: 6 }}>
                  拖两端金点改起止点 · 拖中点蓝点弯曲弧度（门窗会自动沿弧线吸附）。
                </p>
              </>
            );
          })()}

          {selection.type === 'opening' && (() => {
            const op = entity as WallOpening;
            return (
              <>
                <label>门窗类型</label>
                <select
                  value={op.kind}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.openings.find((x) => x.id === op.id);
                      if (item) item.kind = e.target.value as OpeningKind;
                    })
                  }
                >
                  <option value="door">普通单开门</option>
                  <option value="door_locked">上锁的门</option>
                  <option value="door_double">双开大门</option>
                  <option value="door_secret">隐藏暗门（仅 KP 可见）</option>
                  <option value="window">窗户</option>
                  <option value="arch">拱洞</option>
                </select>
                <label>宽度：{op.width} px</label>
                <input
                  type="range"
                  min={28}
                  max={160}
                  value={op.width}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.openings.find((x) => x.id === op.id);
                      if (item) item.width = Number(e.target.value);
                    }, false)
                  }
                />
                <button
                  className="btn ghost sm full"
                  onClick={() =>
                    onCommitFloor((f) => {
                      const item = f.openings.find((x) => x.id === op.id);
                      if (item) item.flip = !item.flip;
                    })
                  }
                >
                  翻转开门方向
                </button>
                <label>门窗备注</label>
                <input
                  type="text"
                  value={op.label || ''}
                  placeholder="如：铜锁书房门"
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.openings.find((x) => x.id === op.id);
                      if (item) item.label = e.target.value;
                    }, false)
                  }
                />
                <label>KP 秘密备注（仅同步给小工具 KP 端）</label>
                <input
                  type="text"
                  value={op.kpNote || ''}
                  placeholder="如：困难开锁 / 钥匙在厨房"
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.openings.find((x) => x.id === op.id);
                      if (item) item.kpNote = e.target.value;
                    }, false)
                  }
                />
              </>
            );
          })()}

          {selection.type === 'path' && (() => {
            const p = entity as MapPath;
            return (
              <>
                <label>道路 / 路线类型</label>
                <select
                  value={p.kind}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.paths.find((x) => x.id === p.id);
                      if (item) item.kind = e.target.value as PathKind;
                    })
                  }
                >
                  <option value="road">石板主干道</option>
                  <option value="street">鹅卵石踏脚石小径</option>
                  <option value="dirt_road">乡间土路 / 车辙泥路</option>
                  <option value="railway">铁路轨道</option>
                  <option value="river">溪流 / 河道</option>
                  <option value="route">调查虚线箭头路线</option>
                  <option value="coast">海岸线</option>
                </select>
                <label className="chk-row">
                  <input
                    type="checkbox"
                    checked={!!p.smooth}
                    onChange={(e) =>
                      onCommitFloor((f) => {
                        const item = f.paths.find((x) => x.id === p.id);
                        if (item) item.smooth = e.target.checked;
                      })
                    }
                  />
                  <span>平滑曲线（自然弯曲）</span>
                </label>
                <label>道路 / 路线名</label>
                <input
                  type="text"
                  value={p.label || ''}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.paths.find((x) => x.id === p.id);
                      if (item) item.label = e.target.value;
                    }, false)
                  }
                />
                <label>线宽：{p.width} px</label>
                <input
                  type="range"
                  min={2}
                  max={36}
                  value={p.width}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.paths.find((x) => x.id === p.id);
                      if (item) item.width = Number(e.target.value);
                    }, false)
                  }
                />
                <p className="hint" style={{ marginTop: 6 }}>
                  拖金色顶点调走势 · 点线段中点圆圈加拐点 · 右键顶点删除
                </p>
              </>
            );
          })()}

          {selection.type === 'zone' && (() => {
            const z = entity as MapZone;
            const isSnapZone = z.kind === 'snap_zone';
            return (
              <>
                {isSnapZone && (
                  <p className="hint" style={{ marginBottom: 6, color: '#9cf0ff' }}>
                    🧲 透明吸附定位区：导出 PNG 时不可见，推送到小工具后棋子拖入自动吸附并显示下方名称。
                  </p>
                )}
                {!isSnapZone && (
                  <label className="chk-row">
                    <input
                      type="checkbox"
                      checked={!!z.smooth}
                      onChange={(e) =>
                        onCommitFloor((f) => {
                          const item = f.zones.find((x) => x.id === z.id);
                          if (item) item.smooth = e.target.checked;
                        })
                      }
                    />
                    <span>平滑曲线边界（适合池塘/自然地形）</span>
                  </label>
                )}
                <label>{isSnapZone ? '定位区名称（棋子位置名）' : '区域名称'}</label>
                <input
                  type="text"
                  value={z.label || ''}
                  placeholder={isSnapZone ? '如：书房 / 地下室' : ''}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.zones.find((x) => x.id === z.id);
                      if (item) item.label = e.target.value;
                    }, false)
                  }
                />
                {!isSnapZone && (
                  <>
                    <label>透明度：{Math.round(z.opacity * 100)}%</label>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={z.opacity}
                      onChange={(e) =>
                        onCommitFloor((f) => {
                          const item = f.zones.find((x) => x.id === z.id);
                          if (item) item.opacity = Number(e.target.value);
                        }, false)
                      }
                    />
                  </>
                )}
                <p className="hint" style={{ marginTop: 6 }}>
                  拖金色顶点改形状 · 点中点加拐点 · 右键顶点删除
                </p>
              </>
            );
          })()}

          {selection.type === 'light' && (() => {
            const lt = entity as PointLight;
            return (
              <>
                <label>光源名称</label>
                <input
                  type="text"
                  value={lt.label || ''}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.lights.find((x) => x.id === lt.id);
                      if (item) item.label = e.target.value;
                    }, false)
                  }
                />
                <label>光圈半径：{lt.radius} px</label>
                <input
                  type="range"
                  min={60}
                  max={500}
                  value={lt.radius}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.lights.find((x) => x.id === lt.id);
                      if (item) item.radius = Number(e.target.value);
                    }, false)
                  }
                />
                <label>亮度：{Math.round(lt.intensity * 100)}%</label>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.05}
                  value={lt.intensity}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.lights.find((x) => x.id === lt.id);
                      if (item) item.intensity = Number(e.target.value);
                    }, false)
                  }
                />
                <label>光色</label>
                <input
                  type="color"
                  value={lt.color}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.lights.find((x) => x.id === lt.id);
                      if (item) item.color = e.target.value;
                    }, false)
                  }
                />
                <label className="chk-row">
                  <input
                    type="checkbox"
                    checked={!!lt.syncPin}
                    onChange={(e) =>
                      onCommitFloor((f) => {
                        const item = f.lights.find((x) => x.id === lt.id);
                        if (item) item.syncPin = e.target.checked;
                      })
                    }
                  />
                  <span>推送小工具时同步为灯光开关 🕯️</span>
                </label>
              </>
            );
          })()}

          {selection.type === 'label' && (() => {
            const lb = entity as TextLabel;
            return (
              <>
                <label>文字内容</label>
                <input
                  type="text"
                  value={lb.text}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.labels.find((x) => x.id === lb.id);
                      if (item) item.text = e.target.value;
                    }, false)
                  }
                />
                <label>字号：{lb.fontSize} px</label>
                <input
                  type="range"
                  min={11}
                  max={44}
                  value={lb.fontSize}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.labels.find((x) => x.id === lb.id);
                      if (item) item.fontSize = Number(e.target.value);
                    }, false)
                  }
                />
                <label>文字样式</label>
                <select
                  value={lb.style}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      const item = f.labels.find((x) => x.id === lb.id);
                      if (item) item.style = e.target.value as TextLabel['style'];
                    })
                  }
                >
                  <option value="room">房间 / 区域名</option>
                  <option value="banner">大标题铭牌</option>
                  <option value="note">带框说明</option>
                  <option value="kp_secret">仅 KP 机密标注</option>
                </select>
              </>
            );
          })()}
        </section>

        <section className="insp-sec secret-sec">
          <h3>
            <Lock size={12} style={{ verticalAlign: -1, marginRight: 4 }} />
            隐藏区域（防剧透）
          </h3>
          <label className="chk-row">
            <input
              type="checkbox"
              checked={!!curSecret}
              onChange={(e) => setSecretGroup(e.target.checked ? defaultGroupName : undefined)}
            />
            <span>设为隐藏区域（PL 初始完全看不见）</span>
          </label>
          {curSecret && (
            <>
              <label>所属隐藏开关名称（同名元素一起显现）</label>
              <input
                type="text"
                value={curSecret}
                placeholder="如：书柜后密室"
                onChange={(e) => setSecretGroup(e.target.value)}
              />
              {existingGroups.length > 0 && (
                <div className="pin-preview" style={{ marginTop: 6 }}>
                  {existingGroups.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={`cat-pill ${curSecret === g ? 'active' : ''}`}
                      onClick={() => setSecretGroup(g)}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              )}
              {selection.type === 'room' && (
                <button
                  className="btn ghost sm full"
                  style={{ marginTop: 8 }}
                  onClick={() => adoptRoomContents(entity as RoomRect, curSecret)}
                >
                  把房间内的墙与物品一并归入「{curSecret}」
                </button>
              )}
            </>
          )}
        </section>
      </aside>
    );
  }

  // Nothing selected: clean 3-tab panel
  return (
    <aside className="inspector">
      {renderToolQuickBar()}

      <div className="insp-tabs">
        <button className={tab === 'scene' ? 'active' : ''} onClick={() => setTab('scene')}>
          画布氛围
        </button>
        <button className={tab === 'underlay' ? 'active' : ''} onClick={() => setTab('underlay')}>
          底图二改
        </button>
        <button className={tab === 'layers' ? 'active' : ''} onClick={() => setTab('layers')}>
          图层
        </button>
      </div>

      {tab === 'scene' && (
        <section className="insp-sec">
          <label>画布尺寸预设</label>
          <div className="pin-preview" style={{ marginBottom: 6 }}>
            {[
              { label: '横版标准', w: 1600, h: 1000 },
              { label: '超大城镇', w: 2400, h: 1600 },
              { label: '竖版手机', w: 1000, h: 1500 },
              { label: '正方形', w: 1400, h: 1400 }
            ].map((sz) => (
              <button
                key={sz.label}
                type="button"
                className={`cat-pill ${project.width === sz.w && project.height === sz.h ? 'active' : ''}`}
                onClick={() =>
                  onCommitProject((p) => {
                    p.width = sz.w;
                    p.height = sz.h;
                  })
                }
              >
                {sz.label}
              </button>
            ))}
          </div>
          <div className="two-col">
            <div>
              <label>画布宽 (px)</label>
              <input
                type="number"
                min={600}
                max={4000}
                step={40}
                value={project.width}
                onChange={(e) =>
                  onCommitProject((p) => {
                    p.width = clamp(Number(e.target.value) || 1600, 600, 4000);
                  })
                }
              />
            </div>
            <div>
              <label>画布高 (px)</label>
              <input
                type="number"
                min={600}
                max={4000}
                step={40}
                value={project.height}
                onChange={(e) =>
                  onCommitProject((p) => {
                    p.height = clamp(Number(e.target.value) || 1000, 600, 4000);
                  })
                }
              />
            </div>
          </div>

          <label className="chk-row" style={{ marginTop: 10 }}>
            <input
              type="checkbox"
              checked={project.lighting.enabled}
              onChange={(e) =>
                onCommitProject((p) => {
                  p.lighting.enabled = e.target.checked;
                })
              }
            />
            <span>开启点光源与夜间压暗</span>
          </label>
          {project.lighting.enabled && (
            <>
              <label>环境压暗：{Math.round(project.lighting.ambientDarkness * 100)}%</label>
              <input
                type="range"
                min={0}
                max={0.78}
                step={0.02}
                value={project.lighting.ambientDarkness}
                onChange={(e) =>
                  onCommitProject((p) => {
                    p.lighting.ambientDarkness = Number(e.target.value);
                  }, false)
                }
              />
            </>
          )}
          <label>四周暗角：{Math.round(project.lighting.vignette * 100)}%</label>
          <input
            type="range"
            min={0}
            max={0.75}
            step={0.02}
            value={project.lighting.vignette}
            onChange={(e) =>
              onCommitProject((p) => {
                p.lighting.vignette = Number(e.target.value);
              }, false)
            }
          />
          <label>阴影强度：{Math.round(project.lighting.shadowStrength * 100)}%</label>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={project.lighting.shadowStrength}
            onChange={(e) =>
              onCommitProject((p) => {
                p.lighting.shadowStrength = Number(e.target.value);
              }, false)
            }
          />
          <div className="two-col">
            <div>
              <label>网格大小</label>
              <input
                type="number"
                min={16}
                max={160}
                value={project.gridSize}
                onChange={(e) =>
                  onCommitProject((p) => {
                    p.gridSize = Math.max(16, Math.min(160, Number(e.target.value) || 40));
                  })
                }
              />
            </div>
            <div>
              <label>比例尺</label>
              <input
                type="text"
                value={project.scaleText}
                onChange={(e) =>
                  onCommitProject((p) => {
                    p.scaleText = e.target.value;
                  }, false)
                }
              />
            </div>
          </div>
          <label className="chk-row">
            <input
              type="checkbox"
              checked={project.showCompass}
              onChange={(e) =>
                onCommitProject((p) => {
                  p.showCompass = e.target.checked;
                })
              }
            />
            <span>显示罗盘玫瑰</span>
          </label>
          <label className="chk-row">
            <input
              type="checkbox"
              checked={toolOpts.smartGuides}
              onChange={(e) => onChangeToolOpts({ smartGuides: e.target.checked })}
            />
            <span>智能对齐参考线（拖动自动吸附边缘/中线）</span>
          </label>
        </section>
      )}

      {tab === 'underlay' && (
        <section className="insp-sec">
          <p className="hint" style={{ marginBottom: 8 }}>
            导入模组原图或 AI 房间图，可鼠标直接拖动对齐网格，或用「遮剧透」盖掉原图秘密标注。
          </p>
          <input
            ref={bgRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={(e) => {
              if (e.target.files?.length) onImportUnderlay(e.target.files);
              e.target.value = '';
            }}
          />
          <div className="btn-row">
            <button className="btn ghost sm" onClick={() => bgRef.current?.click()}>
              <Upload size={13} /> {floor.underlay ? '换底图' : '导入原图'}
            </button>
            <button
              className={`btn ghost sm ${tool === 'spoiler_mask' ? 'active' : ''}`}
              onClick={() => onChangeTool('spoiler_mask')}
            >
              <Eraser size={13} /> 遮剧透
            </button>
          </div>
          <button
            className={`btn sm full ${tool === 'zone' && toolOpts.zoneKind === 'snap_zone' ? 'primary' : 'ghost'}`}
            style={{ marginTop: 6 }}
            onClick={() => {
              onChangeToolOpts({ zoneKind: 'snap_zone' });
              onChangeTool('zone');
            }}
            title="在导入的模组原图上框出房间或地点，导出图片不可见，推给小工具后棋子靠近即自动吸附并显示位置"
          >
            🧲 画透明吸附定位区（供小工具棋子吸附）
          </button>

          {floor.underlay && (
            <div className="sub-box">
              <div className="sub-title">
                <span>{floor.underlay.name}</span>
                <button
                  className="btn ghost xs"
                  onClick={() =>
                    onCommitFloor((f) => {
                      f.underlay = null;
                    })
                  }
                >
                  移除
                </button>
              </div>
              <button
                className={`btn sm full ${aligningUnderlay ? 'primary' : 'ghost'}`}
                onClick={onToggleAlignUnderlay}
              >
                <Move size={13} /> {aligningUnderlay ? '完成拖动对齐 (Esc)' : '鼠标拖动底图对齐网格'}
              </button>
              <div className="two-col">
                <div>
                  <label>X 偏移</label>
                  <input
                    type="number"
                    value={Math.round(floor.underlay.offsetX)}
                    onChange={(e) =>
                      onCommitFloor((f) => {
                        if (f.underlay) f.underlay.offsetX = Number(e.target.value) || 0;
                      }, false)
                    }
                  />
                </div>
                <div>
                  <label>Y 偏移</label>
                  <input
                    type="number"
                    value={Math.round(floor.underlay.offsetY)}
                    onChange={(e) =>
                      onCommitFloor((f) => {
                        if (f.underlay) f.underlay.offsetY = Number(e.target.value) || 0;
                      }, false)
                    }
                  />
                </div>
              </div>
              <button
                className="btn ghost xs full"
                onClick={() =>
                  onCommitFloor((f) => {
                    if (f.underlay) {
                      f.underlay.offsetX = 0;
                      f.underlay.offsetY = 0;
                      f.underlay.scale = 1;
                    }
                  })
                }
              >
                归零居中重置
              </button>
              <label>透明度：{Math.round(floor.underlay.opacity * 100)}%</label>
              <input
                type="range"
                min={0.1}
                max={1}
                step={0.02}
                value={floor.underlay.opacity}
                onChange={(e) =>
                  onCommitFloor((f) => {
                    if (f.underlay) f.underlay.opacity = Number(e.target.value);
                  }, false)
                }
              />
              <label>缩放：{Math.round(floor.underlay.scale * 100)}%</label>
              <input
                type="range"
                min={0.3}
                max={2.6}
                step={0.02}
                value={floor.underlay.scale}
                onChange={(e) =>
                  onCommitFloor((f) => {
                    if (f.underlay) f.underlay.scale = Number(e.target.value);
                  }, false)
                }
              />
              <label>压暗：{Math.round(floor.underlay.darkness * 100)}%</label>
              <input
                type="range"
                min={0}
                max={0.75}
                step={0.02}
                value={floor.underlay.darkness}
                onChange={(e) =>
                  onCommitFloor((f) => {
                    if (f.underlay) f.underlay.darkness = Number(e.target.value);
                  }, false)
                }
              />
              <label className="chk-row">
                <input
                  type="checkbox"
                  checked={floor.underlay.grayscale}
                  onChange={(e) =>
                    onCommitFloor((f) => {
                      if (f.underlay) f.underlay.grayscale = e.target.checked;
                    })
                  }
                />
                <span>怀旧黑白</span>
              </label>
            </div>
          )}
        </section>
      )}

      {tab === 'layers' && (
        <section className="insp-sec">
          <div className="layer-list">
            {LAYER_LABELS.map((l) => {
              const on = floor.layers[l.key];
              return (
                <button
                  key={l.key}
                  className={`layer-item ${on ? 'on' : 'off'}`}
                  onClick={() =>
                    onCommitFloor((f) => {
                      f.layers[l.key] = !f.layers[l.key];
                    }, false)
                  }
                >
                  {on ? <Eye size={13} /> : <EyeOff size={13} />}
                  <span>{l.name}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}
    </aside>
  );
};
