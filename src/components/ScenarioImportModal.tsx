import React, { useCallback, useEffect, useState } from 'react';
import { BookOpen, RefreshCw, Sparkles, X } from 'lucide-react';
import {
  fetchHostScenario,
  generateOverworldDraftFromScenario,
  HostScenarioData,
  matchOverworldSymbolForLocation,
  PluginHostInfo
} from '../bridge/pluginHost';
import { getCatalogItem } from '../model/catalog';
import { MapProject, MapThemeId } from '../model/types';

interface ScenarioImportModalProps {
  pluginHost: PluginHostInfo;
  onClose: () => void;
  onCreateDraft: (project: MapProject) => void;
}

const OVERWORLD_THEMES: Array<{ id: MapThemeId; name: string }> = [
  { id: 'meadow', name: '绿野城镇（春日草地）' },
  { id: 'autumn', name: '秋叶阿卡姆（金褐深秋）' },
  { id: 'night_rain', name: '雨夜诡镇（午夜雨丝）' },
  { id: 'coastal', name: '迷雾港湾（因斯茅斯）' },
  { id: 'snow', name: '极地雪原（疯狂山脉）' },
  { id: 'desert', name: '荒漠遗迹（沙丘神殿）' }
];

export const ScenarioImportModal: React.FC<ScenarioImportModalProps> = ({
  pluginHost,
  onClose,
  onCreateDraft
}) => {
  const [selectedRoom, setSelectedRoom] = useState(pluginHost.rooms[0]?.room || 'main');
  const [scenario, setScenario] = useState<HostScenarioData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [theme, setTheme] = useState<MapThemeId>('meadow');
  const [markUnrevealedAsSecret, setMarkUnrevealedAsSecret] = useState(true);
  const [addRoadsAndTrees, setAddRoadsAndTrees] = useState(true);
  const [includeClues, setIncludeClues] = useState(true);

  const load = useCallback(async (room: string) => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchHostScenario(room);
      setScenario(data);
      if (data.room && data.room !== room) setSelectedRoom(data.room);
    } catch (err) {
      setError((err as Error).message || '读取团本数据失败');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(selectedRoom);
  }, [load, selectedRoom]);

  const handleGenerate = () => {
    if (!scenario) return;
    const draft = generateOverworldDraftFromScenario(scenario, {
      theme,
      markUnrevealedAsSecret,
      addRoadsAndTrees,
      includeClues
    });
    onCreateDraft(draft);
    onClose();
  };

  const rooms = scenario?.rooms.length ? scenario.rooms : pluginHost.rooms;
  const topLocs = scenario ? scenario.locations.filter((l) => !l.parent) : [];
  const previewLocs = topLocs.length ? topLocs : scenario?.locations || [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card cutout-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>
            <BookOpen size={15} style={{ verticalAlign: -2, marginRight: 6 }} />
            从跑团助手当前团本一键生成大地图草稿
          </h2>
          <button className="btn icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="alert ok" style={{ marginBottom: 10 }}>
            <span>
              🔌 已接入宿主 <b>{pluginHost.hostName} v{pluginHost.hostVersion}</b>（端口 {pluginHost.port}）· 所有地图已自动开启宿主硬盘云库持久化
            </span>
          </div>

          <div className="two-col" style={{ marginBottom: 10 }}>
            <div>
              <label>读取哪个联机房间的剧本</label>
              <div className="field-row">
                <select
                  className="grow"
                  value={selectedRoom}
                  onChange={(e) => setSelectedRoom(e.target.value)}
                >
                  {rooms.length === 0 && <option value="main">main（默认房间）</option>}
                  {rooms.map((r) => (
                    <option key={r.room} value={r.room}>
                      {r.room}（在线 {r.players} 人）
                    </option>
                  ))}
                </select>
                <button className="btn ghost sm" onClick={() => void load(selectedRoom)} disabled={loading}>
                  <RefreshCw size={13} className={loading ? 'spin' : ''} />
                </button>
              </div>
            </div>

            <div>
              <label>初始大地图地貌主题</label>
              <select value={theme} onChange={(e) => setTheme(e.target.value as MapThemeId)}>
                {OVERWORLD_THEMES.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {error && <div className="alert error">{error}</div>}

          {scenario && (
            <div className="sync-box" style={{ marginBottom: 10 }}>
              <div style={{ fontSize: 12, color: 'var(--gold2)', marginBottom: 6 }}>
                团本「<b>{scenario.title}</b>」· 识别到 <b>{previewLocs.length}</b> 个地点、
                <b>{scenario.clues.length}</b> 条线索、<b>{scenario.npcs.length}</b> 名 NPC
              </div>

              {previewLocs.length === 0 ? (
                <div className="muted-sm">
                  当前房间暂未广播地点数据。请先在跑团助手 KP 端进入「联机 → 建房并开播」或在剧本中添加地点后再刷新。
                </div>
              ) : (
                <div className="pin-preview" style={{ maxHeight: 130, overflowY: 'auto' }}>
                  {previewLocs.slice(0, 18).map((loc) => {
                    const sym = getCatalogItem(matchOverworldSymbolForLocation(loc.name));
                    return (
                      <span
                        key={loc.id}
                        className={`pin-chip ${!loc.revealed ? 'secret' : ''}`}
                        title={`将智能匹配手绘建筑：${sym?.name || '调查点'}`}
                      >
                        {!loc.revealed ? '🔒 ' : '🏛 '}
                        {loc.name} → {sym?.name || '调查点'}
                      </span>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="sync-box">
            <label className="chk-row">
              <input
                type="checkbox"
                checked={markUnrevealedAsSecret}
                onChange={(e) => setMarkUnrevealedAsSecret(e.target.checked)}
              />
              <span>自动将团本中「未公开机密地点」设为 🔒 隐藏区域开关（推送回小工具后默认对 PL 完全隐身）</span>
            </label>
            <label className="chk-row">
              <input
                type="checkbox"
                checked={addRoadsAndTrees}
                onChange={(e) => setAddRoadsAndTrees(e.target.checked)}
              />
              <span>自动铺设十字石板主干道与四周树木灌木点缀</span>
            </label>
            <label className="chk-row">
              <input
                type="checkbox"
                checked={includeClues}
                onChange={(e) => setIncludeClues(e.target.checked)}
              />
              <span>将团本线索同步生成为地图上的 🔍 线索标记点（未公开线索自动隐藏）</span>
            </label>
          </div>
        </div>

        <div className="modal-foot">
          <button className="btn ghost" onClick={onClose}>
            取消
          </button>
          <button
            className="btn primary"
            onClick={handleGenerate}
            disabled={loading || !scenario || previewLocs.length === 0}
          >
            <Sparkles size={14} /> 一键生成可编辑地图草稿
          </button>
        </div>
      </div>
    </div>
  );
};
