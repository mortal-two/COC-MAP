import React, { useEffect, useRef, useState } from 'react';
import {
  Building2,
  ChevronDown,
  Compass,
  Download,
  Eye,
  FolderOpen,
  Globe2,
  Grid,
  HelpCircle,
  Layers,
  Magnet,
  Map as MapIcon,
  Palette,
  Pencil,
  Plus,
  Redo2,
  Send,
  Tag,
  Trash2,
  Undo2
} from 'lucide-react';
import { MapMode, MapProject, MapThemeId } from '../model/types';
import { THEME_LIST, THEMES } from '../model/themes';
import { PluginHostInfo } from '../bridge/pluginHost';

interface TopBarProps {
  projects: MapProject[];
  project: MapProject;
  canUndo: boolean;
  canRedo: boolean;
  presenting: boolean;
  onSelectProject: (id: string) => void;
  onCreateProject: (mode: MapMode) => void;
  onLoadSampleTown: () => void;
  onDeleteProject: (id: string) => void;
  onRenameProject: (name: string) => void;
  onSetTheme: (theme: MapThemeId) => void;
  onSelectFloor: (floorId: string) => void;
  onAddFloor: () => void;
  onDeleteFloor: (floorId: string) => void;
  onRenameFloor: (floorId: string, name: string) => void;
  onToggleOnionSkin: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleGrid: () => void;
  onToggleSnap: () => void;
  onToggleLabels: () => void;
  onExportPng: () => void;
  onExportDualPng: () => void;
  onExportAllFloorsZip: () => void;
  onOpenBridge: () => void;
  onTogglePresent: () => void;
  onExportJson: () => void;
  onImportJson: (file: File) => void;
  onOpenHelp: () => void;
  plPreview: boolean;
  secretCount: number;
  onTogglePlPreview: () => void;
  pluginHost?: PluginHostInfo | null;
  onOpenScenarioImport?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  projects,
  project,
  canUndo,
  canRedo,
  presenting,
  onSelectProject,
  onCreateProject,
  onLoadSampleTown,
  onDeleteProject,
  onRenameProject,
  onSetTheme,
  onSelectFloor,
  onAddFloor,
  onDeleteFloor,
  onRenameFloor,
  onToggleOnionSkin,
  onUndo,
  onRedo,
  onToggleGrid,
  onToggleSnap,
  onToggleLabels,
  onExportPng,
  onExportDualPng,
  onExportAllFloorsZip,
  onOpenBridge,
  onTogglePresent,
  onExportJson,
  onImportJson,
  onOpenHelp,
  plPreview,
  secretCount,
  onTogglePlPreview,
  pluginHost,
  onOpenScenarioImport
}) => {
  const fileRef = useRef<HTMLInputElement>(null);
  const [openMenu, setOpenMenu] = useState<'projects' | 'theme' | 'file' | null>(null);
  const curTheme = THEMES[project.theme] || THEMES.meadow;
  const overworldThemes = THEME_LIST.filter((t) => t.group === 'overworld');
  const classicThemes = THEME_LIST.filter((t) => t.group === 'classic');

  useEffect(() => {
    const close = () => setOpenMenu(null);
    if (!openMenu) return;
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [openMenu]);

  return (
    <header className="topbar">
      <div className="topbar-row">
        <div className="brand">
          <span className="brand-sigil">
            <Compass size={15} />
          </span>
          <span className="brand-title">COC-MAP</span>
        </div>

        {/* Clean Project Switcher Dropdown */}
        <div className="menu-wrap" onClick={(e) => e.stopPropagation()}>
          <button
            className="btn project-trigger"
            onClick={() => setOpenMenu((m) => (m === 'projects' ? null : 'projects'))}
          >
            {project.mode === 'indoor' ? <Building2 size={14} /> : <Globe2 size={14} />}
            <span className="project-trigger-name">{project.name}</span>
            <ChevronDown size={13} />
          </button>

          {openMenu === 'projects' && (
            <div className="dropdown-panel wide">
              <div className="dropdown-title">我的地图项目</div>
              {projects.map((p) => {
                const active = p.id === project.id;
                return (
                  <div key={p.id} className={`dropdown-row ${active ? 'active' : ''}`}>
                    <button
                      className="dropdown-item grow"
                      onClick={() => {
                        onSelectProject(p.id);
                        setOpenMenu(null);
                      }}
                    >
                      {p.mode === 'indoor' ? <Building2 size={13} /> : <Globe2 size={13} />}
                      <span className="ellipsis">{p.name}</span>
                      <span className="mini-tag">{p.mode === 'indoor' ? '室内' : '大地图'}</span>
                    </button>
                    {active && (
                      <button
                        className="icon-mini"
                        title="重命名"
                        onClick={() => {
                          const next = window.prompt('重命名当前地图', p.name);
                          if (next && next.trim()) onRenameProject(next.trim());
                          setOpenMenu(null);
                        }}
                      >
                        <Pencil size={12} />
                      </button>
                    )}
                    {projects.length > 1 && (
                      <button
                        className="icon-mini danger"
                        title="删除项目"
                        onClick={() => {
                          if (window.confirm(`确定删除地图「${p.name}」吗？`)) {
                            onDeleteProject(p.id);
                          }
                          setOpenMenu(null);
                        }}
                      >
                        <Trash2 size={12} />
                      </button>
                    )}
                  </div>
                );
              })}
              <div className="dropdown-sep" />
              <button
                className="dropdown-item accent"
                onClick={() => {
                  onCreateProject('indoor');
                  setOpenMenu(null);
                }}
              >
                <Plus size={14} /> 新建室内平面图
              </button>
              <button
                className="dropdown-item accent"
                onClick={() => {
                  onCreateProject('overworld');
                  setOpenMenu(null);
                }}
              >
                <Plus size={14} /> 新建绿野城镇大地图
              </button>
              <button
                className="dropdown-item"
                onClick={() => {
                  onLoadSampleTown();
                  setOpenMenu(null);
                }}
              >
                <Globe2 size={14} /> 加载「绿野城镇大地图」示例
              </button>
            </div>
          )}
        </div>

        {/* Multi-floor quick pills right inline when indoor */}
        {!presenting && project.mode === 'indoor' && (
          <div className="inline-floors">
            <Layers size={13} className="dim-ico" />
            {project.floors.map((fl) => {
              const active = fl.id === project.activeFloorId;
              return (
                <div key={fl.id} className={`ftab ${active ? 'active' : ''}`}>
                  <button
                    className="ftab-btn"
                    title="点击切换楼层 · 双击重命名楼层"
                    onClick={() => onSelectFloor(fl.id)}
                    onDoubleClick={() => {
                      const next = window.prompt('重命名楼层（如：2F 阁楼 / B1 地下室）', fl.name);
                      if (next && next.trim()) onRenameFloor(fl.id, next.trim());
                    }}
                  >
                    {fl.name}
                  </button>
                  {project.floors.length > 1 && (
                    <button
                      className="ftab-del"
                      title="删除此楼层"
                      onClick={() => {
                        if (window.confirm(`删除楼层「${fl.name}」？`)) onDeleteFloor(fl.id);
                      }}
                    >
                      ×
                    </button>
                  )}
                </div>
              );
            })}
            <button className="btn ghost xs" onClick={onAddFloor} title="新增楼层">
              <Plus size={12} />
            </button>
            {project.floors.length > 1 && (
              <button
                className={`btn ghost xs ${project.onionSkin ? 'active' : ''}`}
                onClick={onToggleOnionSkin}
                title="开启后可看到相邻楼层的墙体和楼梯轮廓，方便对齐"
              >
                底影
              </button>
            )}
          </div>
        )}

        <div className="spacer" />

        {!presenting && (
          <>
            {/* Clean Grouped Theme Picker Dropdown */}
            <div className="menu-wrap" onClick={(e) => e.stopPropagation()}>
              <button
                className="btn ghost sm"
                onClick={() => setOpenMenu((m) => (m === 'theme' ? null : 'theme'))}
                title="切换地貌 / 地图风格主题"
              >
                <span className="theme-dot" style={{ background: curTheme.swatch }} />
                <Palette size={13} />
                <span>{curTheme.name}</span>
                <ChevronDown size={13} />
              </button>
              {openMenu === 'theme' && (
                <div className="dropdown-panel wide right">
                  <div className="dropdown-title">大地图地貌主题（6 套）</div>
                  {overworldThemes.map((t) => (
                    <button
                      key={t.id}
                      className={`dropdown-item theme-opt ${project.theme === t.id ? 'accent' : ''}`}
                      onClick={() => {
                        onSetTheme(t.id);
                        setOpenMenu(null);
                      }}
                    >
                      <span className="theme-dot lg" style={{ background: t.swatch }} />
                      <div className="theme-opt-txt">
                        <div>{t.name}</div>
                        <small>{t.desc}</small>
                      </div>
                    </button>
                  ))}
                  <div className="dropdown-sep" />
                  <div className="dropdown-title">室内 / 经典模组风格（3 套）</div>
                  {classicThemes.map((t) => (
                    <button
                      key={t.id}
                      className={`dropdown-item theme-opt ${project.theme === t.id ? 'accent' : ''}`}
                      onClick={() => {
                        onSetTheme(t.id);
                        setOpenMenu(null);
                      }}
                    >
                      <span className="theme-dot lg" style={{ background: t.swatch }} />
                      <div className="theme-opt-txt">
                        <div>{t.name}</div>
                        <small>{t.desc}</small>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="divider" />

            <button className="btn icon" disabled={!canUndo} onClick={onUndo} title="撤销 (Ctrl+Z)">
              <Undo2 size={15} />
            </button>
            <button className="btn icon" disabled={!canRedo} onClick={onRedo} title="重做 (Ctrl+Y)">
              <Redo2 size={15} />
            </button>

            {/* Compact File / View Menu */}
            <div className="menu-wrap" onClick={(e) => e.stopPropagation()}>
              <button
                className="btn ghost sm"
                onClick={() => setOpenMenu((m) => (m === 'file' ? null : 'file'))}
              >
                文件 / 视图 <ChevronDown size={13} />
              </button>
              {openMenu === 'file' && (
                <div className="dropdown-panel right">
                  <button
                    className="dropdown-item"
                    onClick={() => {
                      onExportPng();
                      setOpenMenu(null);
                    }}
                  >
                    <Download size={14} /> 导出高清 PNG（PL 纯净版）
                  </button>
                  <button
                    className="dropdown-item accent"
                    onClick={() => {
                      onExportDualPng();
                      setOpenMenu(null);
                    }}
                  >
                    <Download size={14} /> 一键导出双版本（PL纯净 + KP完整）
                  </button>
                  {project.floors.length > 1 && (
                    <button
                      className="dropdown-item accent"
                      onClick={() => {
                        onExportAllFloorsZip();
                        setOpenMenu(null);
                      }}
                    >
                      <Layers size={14} /> 批量导出全部 {project.floors.length} 层双版本 (.zip)
                    </button>
                  )}
                  <button
                    className="dropdown-item"
                    onClick={() => {
                      onExportJson();
                      setOpenMenu(null);
                    }}
                  >
                    <MapIcon size={14} /> 保存工程备份 (.cocmap.json)
                  </button>
                  <button
                    className="dropdown-item"
                    onClick={() => {
                      fileRef.current?.click();
                      setOpenMenu(null);
                    }}
                  >
                    <FolderOpen size={14} /> 导入工程文件
                  </button>
                  <div className="dropdown-sep" />
                  <button className="dropdown-item" onClick={onToggleGrid}>
                    <Grid size={14} /> 网格线：{project.showGrid ? '开' : '关'}
                  </button>
                  <button className="dropdown-item" onClick={onToggleSnap}>
                    <Magnet size={14} /> 网格吸附：{project.snap ? '开' : '关'}
                  </button>
                  <button className="dropdown-item" onClick={onToggleLabels}>
                    <Tag size={14} /> 文字标注：{project.showLabels ? '常显' : '悬停显示'}
                  </button>
                </div>
              )}
            </div>

            <input
              ref={fileRef}
              type="file"
              accept=".json,.cocmap.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onImportJson(f);
                e.target.value = '';
              }}
            />

            <button
              className={`btn sm ${plPreview ? 'primary' : 'ghost'}`}
              onClick={onTogglePlPreview}
              title="切换 KP 全图视角 / PL 初始视角（检查隐藏区域是否对玩家完全不可见）"
            >
              {plPreview ? '👁 当前：PL 初始视角' : `🔒 KP 视角${secretCount ? ` (${secretCount}隐)` : ''}`}
            </button>

            {pluginHost && onOpenScenarioImport && (
              <button
                className="btn ghost sm"
                onClick={onOpenScenarioImport}
                title={`已接入宿主 ${pluginHost.hostName} v${pluginHost.hostVersion}（地图已自动同步至宿主硬盘云库）· 点击从当前团本一键生成大地图草稿`}
              >
                🧩 从团本生图
              </button>
            )}

            <button className="btn primary sm" onClick={onOpenBridge} title="直推到 COC 小工具 KP 端">
              <Send size={14} /> 直推小工具
            </button>

            <button className="btn icon" onClick={onOpenHelp} title="快速上手指南">
              <HelpCircle size={15} />
            </button>
          </>
        )}

        <button
          className={`btn sm ${presenting ? 'primary' : 'ghost'}`}
          onClick={onTogglePresent}
          title="全屏放映模式 (F)"
        >
          <Eye size={14} /> {presenting ? '退出放映' : '放映'}
        </button>
      </div>
    </header>
  );
};
