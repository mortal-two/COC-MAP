import React, { useEffect, useState } from 'react';
import {
  DoorOpen,
  Eraser,
  Flame,
  Hand,
  MapPin,
  MoreHorizontal,
  MousePointer2,
  PenTool,
  Pentagon,
  Route,
  Ruler,
  Square,
  Trees,
  Type
} from 'lucide-react';
import { MapMode, ToolId } from '../model/types';

interface ToolDockProps {
  mode: MapMode;
  tool: ToolId;
  onChangeTool: (tool: ToolId) => void;
}

interface ToolDef {
  id: ToolId;
  label: string;
  keyHint: string;
  icon: React.ReactNode;
}

const INDOOR_PRIMARY: ToolDef[] = [
  { id: 'select', label: '选择', keyHint: 'V', icon: <MousePointer2 size={18} /> },
  { id: 'room', label: '房间', keyHint: 'R', icon: <Square size={18} /> },
  { id: 'wall', label: '画墙', keyHint: 'W', icon: <PenTool size={18} /> },
  { id: 'opening', label: '门窗', keyHint: 'D', icon: <DoorOpen size={18} /> },
  { id: 'object', label: '物品', keyHint: 'O', icon: <MapPin size={18} /> },
  { id: 'label', label: '文字', keyHint: 'T', icon: <Type size={18} /> }
];

const OVERWORLD_PRIMARY: ToolDef[] = [
  { id: 'select', label: '选择', keyHint: 'V', icon: <MousePointer2 size={18} /> },
  { id: 'zone', label: '地形', keyHint: 'Z', icon: <Pentagon size={18} /> },
  { id: 'path', label: '道路', keyHint: 'P', icon: <Route size={18} /> },
  { id: 'object', label: '地标', keyHint: 'O', icon: <MapPin size={18} /> },
  { id: 'scatter', label: '笔刷', keyHint: 'B', icon: <Trees size={18} /> },
  { id: 'label', label: '文字', keyHint: 'T', icon: <Type size={18} /> }
];

const EXTRA_TOOLS: ToolDef[] = [
  { id: 'scatter', label: '景观撒点笔刷', keyHint: 'B', icon: <Trees size={15} /> },
  { id: 'light', label: '添加光源', keyHint: 'K', icon: <Flame size={15} /> },
  { id: 'spoiler_mask', label: '遮盖原图剧透', keyHint: 'M', icon: <Eraser size={15} /> },
  { id: 'measure', label: '测量距离', keyHint: 'U', icon: <Ruler size={15} /> },
  { id: 'pan', label: '抓手平移', keyHint: 'H', icon: <Hand size={15} /> }
];

export const ToolDock: React.FC<ToolDockProps> = ({ mode, tool, onChangeTool }) => {
  const [moreOpen, setMoreOpen] = useState(false);
  const primary = mode === 'indoor' ? INDOOR_PRIMARY : OVERWORLD_PRIMARY;
  const activeInExtra = EXTRA_TOOLS.some((t) => t.id === tool);

  useEffect(() => {
    if (!moreOpen) return;
    const close = () => setMoreOpen(false);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [moreOpen]);

  return (
    <aside className="tooldock" aria-label="核心绘图工具">
      {primary.map((t) => (
        <button
          key={t.id}
          className={`dock-btn ${tool === t.id ? 'active' : ''}`}
          onClick={() => onChangeTool(t.id)}
          title={`${t.label} (${t.keyHint})`}
        >
          {t.icon}
          <span className="dock-label">{t.label}</span>
        </button>
      ))}

      <div className="dock-spacer" />

      <div className="dock-more-wrap" onClick={(e) => e.stopPropagation()}>
        <button
          className={`dock-btn ${activeInExtra || moreOpen ? 'active' : ''}`}
          onClick={() => setMoreOpen((v) => !v)}
          title="更多工具（光源、遮盖剧透、测距）"
        >
          <MoreHorizontal size={18} />
          <span className="dock-label">更多</span>
        </button>
        {moreOpen && (
          <div className="dock-popover">
            {EXTRA_TOOLS.map((t) => (
              <button
                key={t.id}
                className={`dropdown-item ${tool === t.id ? 'accent' : ''}`}
                onClick={() => {
                  onChangeTool(t.id);
                  setMoreOpen(false);
                }}
              >
                {t.icon}
                <span>{t.label}</span>
                <span className="mini-tag">{t.keyHint}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
};
