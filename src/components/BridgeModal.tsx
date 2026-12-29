import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, RefreshCw, Send, X } from 'lucide-react';
import { MapFloor, MapProject, StoredAsset } from '../model/types';
import {
  BatchFloorPayload,
  CocToolLocation,
  CocToolRoom,
  extractOverworldLandmarks,
  extractSnapZones,
  extractSyncablePins,
  fetchCocToolLocations,
  fetchCocToolRooms,
  pushMapToCocTool
} from '../bridge/cocToolBridge';
import { listSecretGroups, renderSecretAreaPatches, renderToPngDataUrl } from '../engine/renderer';

interface BridgeModalProps {
  project: MapProject;
  floor: MapFloor;
  assets: Record<string, StoredAsset>;
  onClose: () => void;
  onSuccess: (msg: string) => void;
}

const detectDefaultBaseUrl = (): string => {
  if (
    typeof window !== 'undefined' &&
    window.location.protocol.startsWith('http') &&
    (window.location.pathname.startsWith('/map-studio') ||
      window.location.pathname.startsWith('/plugins/coc-map'))
  ) {
    return window.location.origin;
  }
  return 'http://127.0.0.1:7788';
};

export const BridgeModal: React.FC<BridgeModalProps> = ({
  project,
  floor,
  assets,
  onClose,
  onSuccess
}) => {
  const [baseUrl, setBaseUrl] = useState(detectDefaultBaseUrl);
  const [rooms, setRooms] = useState<CocToolRoom[]>([]);
  const [selectedRoom, setSelectedRoom] = useState('');
  const [locations, setLocations] = useState<CocToolLocation[]>([]);
  const [locSupported, setLocSupported] = useState(true);
  const [scenarioTitle, setScenarioTitle] = useState('');
  const [selectedLocId, setSelectedLocId] = useState('');
  const [syncPins, setSyncPins] = useState(true);
  const [replacePins, setReplacePins] = useState(false);
  const [hideKpSecrets, setHideKpSecrets] = useState(true);
  const [pushAllFloors, setPushAllFloors] = useState(project.mode === 'indoor' && project.floors.length > 1);
  const [syncLandmarksToTree, setSyncLandmarksToTree] = useState(project.mode === 'overworld');
  const [loading, setLoading] = useState(false);
  const [pushing, setPushing] = useState(false);
  const [error, setError] = useState('');

  const syncablePins = useMemo(() => extractSyncablePins(project, floor), [project, floor]);
  const secretGroups = useMemo(() => listSecretGroups(floor), [floor]);
  const snapZones = useMemo(() => extractSnapZones(project, floor), [project, floor]);
  const landmarks = useMemo(
    () => (project.mode === 'overworld' ? extractOverworldLandmarks(project, floor) : []),
    [project, floor]
  );
  const isMultiFloor = project.mode === 'indoor' && project.floors.length > 1;

  const loadLocations = useCallback(
    async (url: string, roomName: string) => {
      if (!roomName) {
        setLocations([]);
        return;
      }
      try {
        const info = await fetchCocToolLocations(url, roomName);
        setLocSupported(info.supported);
        setScenarioTitle(info.title);
        setLocations(info.locations);
        if (info.locations.length > 0) {
          setSelectedLocId((prev) =>
            prev && (prev === '__new__' || info.locations.some((l) => l.id === prev))
              ? prev
              : info.locations[0].id
          );
        } else {
          setSelectedLocId('__new__');
        }
      } catch {
        setLocSupported(false);
        setLocations([]);
      }
    },
    []
  );

  const probe = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const list = await fetchCocToolRooms(baseUrl);
      setRooms(list);
      const target = list[0]?.room || 'main';
      setSelectedRoom(target);
      await loadLocations(baseUrl, target);
    } catch (err) {
      setRooms([]);
      setLocations([]);
      setError(`连不上 COC 小工具（${(err as Error).message}）。请确认已打开小工具「守密人 KP」端并开启联机服务。`);
    } finally {
      setLoading(false);
    }
  }, [baseUrl, loadLocations]);

  useEffect(() => {
    void probe();
  }, [probe]);

  const handlePush = async () => {
    setPushing(true);
    setError('');
    try {
      if (isMultiFloor && pushAllFloors) {
        const batchFloors: BatchFloorPayload[] = project.floors.map((fl) => {
          const dataUrl = renderToPngDataUrl(project, fl, assets, {
            scale: 1,
            hideKpSecrets
          });
          const secretAreas = hideKpSecrets ? renderSecretAreaPatches(project, fl, assets) : [];
          const pins = syncPins ? extractSyncablePins(project, fl) : [];
          const flSnapZones = extractSnapZones(project, fl);
          return {
            floorId: fl.id,
            floorName: fl.name,
            name: `${project.name} - ${fl.name}.png`,
            w: project.width,
            h: project.height,
            data: dataUrl,
            pins,
            secretAreas,
            snapZones: flSnapZones,
            isActive: fl.id === floor.id
          };
        });
        const res = await pushMapToCocTool({
          baseUrl,
          room: selectedRoom || 'main',
          locId: selectedLocId === '__current__' ? '' : selectedLocId,
          name: project.name,
          w: project.width,
          h: project.height,
          replacePins,
          batchFloors
        });
        onSuccess(`已一键批量推送全部 ${batchFloors.length} 个楼层到小工具房间「${res.room}」（已自动挂载为同级子楼层）`);
        onClose();
        return;
      }

      const dataUrl = renderToPngDataUrl(project, floor, assets, {
        scale: 1,
        hideKpSecrets
      });
      const secretAreas = hideKpSecrets ? renderSecretAreaPatches(project, floor, assets) : [];
      const mapName =
        project.mode === 'indoor' && project.floors.length > 1
          ? `${project.name} - ${floor.name}.png`
          : `${project.name}.png`;
      const childLocations = project.mode === 'overworld' && syncLandmarksToTree ? landmarks : [];
      const res = await pushMapToCocTool({
        baseUrl,
        room: selectedRoom || 'main',
        locId: selectedLocId === '__current__' ? '' : selectedLocId,
        name: mapName,
        w: project.width,
        h: project.height,
        dataUrl,
        pins: syncPins ? syncablePins : [],
        replacePins,
        secretAreas,
        snapZones,
        childLocations
      });
      const extra: string[] = [];
      if (secretAreas.length) extra.push(`${secretAreas.length} 个密室开关`);
      if (snapZones.length) extra.push(`${snapZones.length} 个棋子吸附区`);
      if (syncPins && syncablePins.length) extra.push(`${syncablePins.length} 个互动标记`);
      if (childLocations.length) extra.push(`${childLocations.length} 个下钻子地点`);
      onSuccess(
        `已推送到小工具房间「${res.room}」${extra.length ? `（含 ${extra.join('、')}）` : ''}`
      );
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPushing(false);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>一键直推到 COC 小工具</h2>
          <button className="btn icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="field-row">
            <div className="grow">
              <label>小工具本机服务地址</label>
              <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} />
            </div>
            <button className="btn ghost sm" onClick={probe} disabled={loading}>
              <RefreshCw size={14} className={loading ? 'spin' : ''} /> 刷新连接
            </button>
          </div>

          {error && <div className="alert error">{error}</div>}

          {!error && (
            <div className="alert ok">
              <CheckCircle2 size={15} />
              <span>
                已连接 COC 小工具{scenarioTitle ? ` · 当前团本「${scenarioTitle}」` : ''}
              </span>
            </div>
          )}

          <div className="two-col">
            <div>
              <label>目标联机房间</label>
              <select
                value={selectedRoom}
                onChange={(e) => {
                  setSelectedRoom(e.target.value);
                  void loadLocations(baseUrl, e.target.value);
                }}
              >
                {rooms.length === 0 && <option value="main">main（默认房间）</option>}
                {rooms.map((r) => (
                  <option key={r.room} value={r.room}>
                    {r.room}（在线 {r.players} 人）
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label>推送到哪个地点</label>
              <select value={selectedLocId} onChange={(e) => setSelectedLocId(e.target.value)}>
                <option value="__current__">KP 当前正在查看的地点</option>
                <option value="__new__">+ 自动新建地点「{project.name}」</option>
                {locSupported &&
                  locations.map((loc) => (
                    <option key={loc.id} value={loc.id}>
                      {loc.parent ? '└ ' : ''}
                      {loc.name} {loc.hasMap ? '🗺' : ''}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="sync-box">
            {isMultiFloor && (
              <label className="chk-row" style={{ marginBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={pushAllFloors}
                  onChange={(e) => setPushAllFloors(e.target.checked)}
                />
                <span>
                  🏢 <b>批量推送全部 {project.floors.length} 个楼层</b>（自动在所选地点下建立 {project.floors.map((f) => f.name).join(' / ')} 子楼层，小工具内可直接切层）
                </span>
              </label>
            )}

            {project.mode === 'overworld' && landmarks.length > 0 && (
              <>
                <label className="chk-row" style={{ marginBottom: 6 }}>
                  <input
                    type="checkbox"
                    checked={syncLandmarksToTree}
                    onChange={(e) => setSyncLandmarksToTree(e.target.checked)}
                  />
                  <span>
                    🌳 <b>反向同步大地图地标到小工具地点树</b>（识别到 <b>{landmarks.length}</b> 处具名建筑，自动建子地点并绑定点击下钻图钉）
                  </span>
                </label>
                {syncLandmarksToTree && (
                  <div className="pin-preview" style={{ marginBottom: 8 }}>
                    {landmarks.slice(0, 12).map((lm) => (
                      <span key={lm.id} className={`pin-chip ${!lm.revealed ? 'secret' : ''}`}>
                        {!lm.revealed ? '🔒 ' : '📍 '}
                        {lm.name}
                      </span>
                    ))}
                    {landmarks.length > 12 && <span className="pin-chip">+{landmarks.length - 12} 更多…</span>}
                  </div>
                )}
              </>
            )}

            <label className="chk-row">
              <input
                type="checkbox"
                checked={hideKpSecrets}
                onChange={(e) => setHideKpSecrets(e.target.checked)}
              />
              <span>防剧透模式：隐藏区域不画入初始底图，改为在小工具里生成「一键显现开关」</span>
            </label>

            {hideKpSecrets && secretGroups.length > 0 && (
              <div className="pin-preview" style={{ marginBottom: 8 }}>
                {secretGroups.map((g) => (
                  <span key={g} className="pin-chip secret">
                    🔒 密室开关：{g}（默认对PL不可见）
                  </span>
                ))}
              </div>
            )}

            <label className="chk-row">
              <input
                type="checkbox"
                checked={syncPins}
                onChange={(e) => setSyncPins(e.target.checked)}
              />
              <span>
                同步互动标记到小工具（当前识别出 <b>{syncablePins.length}</b> 个：门锁、灯光、暗门与线索点位）
              </span>
            </label>

            {syncPins && syncablePins.length > 0 && (
              <>
                <label className="chk-row indent">
                  <input
                    type="checkbox"
                    checked={replacePins}
                    onChange={(e) => setReplacePins(e.target.checked)}
                  />
                  <span>覆盖该地点原有的 COC-MAP 同步标记（保留玩家/NPC 定位钉）</span>
                </label>
                <div className="pin-preview">
                  {syncablePins.slice(0, 12).map((p) => (
                    <span key={p.id} className={`pin-chip ${p.hidden ? 'secret' : ''}`}>
                      {p.icon} {p.label}
                      {p.hidden ? ' (仅KP)' : ''}
                    </span>
                  ))}
                  {syncablePins.length > 12 && (
                    <span className="pin-chip">+{syncablePins.length - 12} 更多…</span>
                  )}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn ghost" onClick={onClose}>取消</button>
          <button className="btn primary" onClick={handlePush} disabled={pushing || !!error}>
            <Send size={14} />{' '}
            {pushing ? '推送中…' : isMultiFloor && pushAllFloors ? `批量推送全部 ${project.floors.length} 层` : '推送底图与标记'}
          </button>
        </div>
      </div>
    </div>
  );
};
