import React, { useEffect, useState } from 'react';
import { useEditorStore } from './store/useEditorStore';
import { TopBar } from './components/TopBar';
import { ToolDock } from './components/ToolDock';
import { AssetDrawer } from './components/AssetDrawer';
import { MapCanvas } from './components/MapCanvas';
import { Inspector } from './components/Inspector';
import { BridgeModal } from './components/BridgeModal';
import { CutoutModal } from './components/CutoutModal';
import { ScenarioImportModal } from './components/ScenarioImportModal';
import { HelpModal } from './components/HelpModal';
import { listSecretGroups, renderToPngDataUrl } from './engine/renderer';
import { buildZipArchive, dataUrlToBytes, ZipEntry } from './engine/zip';
import { preloadSprites } from './engine/sprites';
import { CATALOG } from './model/catalog';
import { ToolId } from './model/types';

export const App: React.FC = () => {
  const store = useEditorStore();
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [scenarioImportOpen, setScenarioImportOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [cutoutAssetId, setCutoutAssetId] = useState<string | null>(null);
  const [plPreview, setPlPreview] = useState(false);

  useEffect(() => {
    preloadSprites(CATALOG.map((c) => c.id));
  }, []);

  const {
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
    toast,
    notify,
    undo,
    redo,
    commitProject,
    commitFloor,
    deleteSelection,
    duplicateSelection,
    reorderSelection,
    groupSelection,
    ungroupSelection,
    toggleLockSelection
  } = store;

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName)) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();

      if (ctrl && k === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (ctrl && k === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (ctrl && k === 'd') {
        e.preventDefault();
        duplicateSelection();
        return;
      }
      if (ctrl && k === 'g') {
        e.preventDefault();
        if (e.shiftKey) ungroupSelection();
        else groupSelection();
        return;
      }
      if (ctrl && k === 'l') {
        e.preventDefault();
        toggleLockSelection();
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selections.length > 0) {
          e.preventDefault();
          deleteSelection();
        }
        return;
      }
      if (e.key === 'Escape' && aligningUnderlay) {
        setAligningUnderlay(false);
        return;
      }
      if (ctrl) return;

      const toolHotkeys: Record<string, ToolId> = {
        v: 'select',
        h: 'pan',
        r: project.mode === 'indoor' ? 'room' : 'zone',
        w: project.mode === 'indoor' ? 'wall' : 'path',
        d: project.mode === 'indoor' ? 'opening' : 'select',
        z: 'zone',
        p: 'path',
        o: 'object',
        b: 'scatter',
        k: 'light',
        t: 'label',
        m: 'spoiler_mask',
        u: 'measure'
      };
      if (toolHotkeys[k]) {
        e.preventDefault();
        setTool(toolHotkeys[k]);
        return;
      }
      if (k === 'g') {
        commitProject((p) => { p.showGrid = !p.showGrid; }, false);
      } else if (k === 's') {
        commitProject((p) => { p.snap = !p.snap; }, false);
      } else if (k === 'l') {
        commitProject((p) => { p.showLabels = !p.showLabels; }, false);
      } else if (k === 'f') {
        setPresenting((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    project.mode,
    selections.length,
    aligningUnderlay,
    undo,
    redo,
    duplicateSelection,
    groupSelection,
    ungroupSelection,
    toggleLockSelection,
    deleteSelection,
    setAligningUnderlay,
    setTool,
    commitProject,
    setPresenting
  ]);

  const triggerPngDownload = (filename: string, dataUrl: string) => {
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = filename;
    a.click();
  };

  const handleExportPng = () => {
    const dataUrl = renderToPngDataUrl(project, floor, assets, {
      scale: 2,
      hideKpSecrets: true
    });
    const suffix = project.mode === 'indoor' && project.floors.length > 1 ? `-${floor.name}` : '';
    triggerPngDownload(`${project.name}${suffix}-PL纯净版.png`, dataUrl);
    notify('已导出 2× 高清 PNG（PL 纯净版，已隐藏 KP 机密与密室）');
  };

  const handleExportDualPng = () => {
    const suffix = project.mode === 'indoor' && project.floors.length > 1 ? `-${floor.name}` : '';
    const plUrl = renderToPngDataUrl(project, floor, assets, {
      scale: 2,
      hideKpSecrets: true
    });
    const kpUrl = renderToPngDataUrl(project, floor, assets, {
      scale: 2,
      hideKpSecrets: false,
      showKpSecretFrames: true
    });
    triggerPngDownload(`${project.name}${suffix}-PL纯净版.png`, plUrl);
    setTimeout(() => {
      triggerPngDownload(`${project.name}${suffix}-KP完整版.png`, kpUrl);
    }, 220);
    notify('已一键导出双版本：PL纯净版.png + KP完整版.png');
  };

  const handleExportAllFloorsZip = () => {
    const entries: ZipEntry[] = [];
    const safeProj = project.name.replace(/[\\/:*?"<>|]/g, '_') || 'COC-MAP';
    for (const fl of project.floors) {
      const safeFl = fl.name.replace(/[\\/:*?"<>|]/g, '_') || fl.id;
      const plUrl = renderToPngDataUrl(project, fl, assets, {
        scale: 2,
        hideKpSecrets: true
      });
      const kpUrl = renderToPngDataUrl(project, fl, assets, {
        scale: 2,
        hideKpSecrets: false,
        showKpSecretFrames: true
      });
      if (plUrl) entries.push({ name: `PL纯净版/${safeProj}-${safeFl}-PL纯净版.png`, data: dataUrlToBytes(plUrl) });
      if (kpUrl) entries.push({ name: `KP完整版/${safeProj}-${safeFl}-KP完整版.png`, data: dataUrlToBytes(kpUrl) });
    }
    const zipBytes = buildZipArchive(entries);
    const blob = new Blob([zipBytes.buffer as ArrayBuffer], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeProj}-全部楼层双版本(${project.floors.length}层).zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    notify(`已一键打包导出全部 ${project.floors.length} 层双版本 PNG（共 ${entries.length} 张图）`);
  };

  return (
    <div className={`studio ${presenting ? 'presenting' : ''}`}>
      <TopBar
        projects={store.projects}
        project={project}
        canUndo={store.canUndo}
        canRedo={store.canRedo}
        presenting={presenting}
        onSelectProject={store.switchProject}
        onCreateProject={store.createNewProject}
        onLoadSampleTown={store.loadSampleTownMap}
        onDeleteProject={store.removeProject}
        onRenameProject={(name) => commitProject((p) => { p.name = name; })}
        onSetTheme={(theme) => commitProject((p) => { p.theme = theme; })}
        onSelectFloor={(fid) => {
          commitProject((p) => { p.activeFloorId = fid; }, false);
          setSelection(null);
        }}
        onAddFloor={() => store.addFloor()}
        onDeleteFloor={store.removeFloor}
        onRenameFloor={store.renameFloor}
        onToggleOnionSkin={() => commitProject((p) => { p.onionSkin = !p.onionSkin; }, false)}
        onUndo={undo}
        onRedo={redo}
        onToggleGrid={() => commitProject((p) => { p.showGrid = !p.showGrid; }, false)}
        onToggleSnap={() => commitProject((p) => { p.snap = !p.snap; }, false)}
        onToggleLabels={() => commitProject((p) => { p.showLabels = !p.showLabels; }, false)}
        onExportPng={handleExportPng}
        onExportDualPng={handleExportDualPng}
        onExportAllFloorsZip={handleExportAllFloorsZip}
        onOpenBridge={() => setBridgeOpen(true)}
        onTogglePresent={() => setPresenting((v) => !v)}
        onExportJson={() => store.exportProjectsJson(false)}
        onImportJson={(file) => void store.importProjectsJson(file)}
        onOpenHelp={() => setHelpOpen(true)}
        plPreview={plPreview}
        secretCount={listSecretGroups(floor).length}
        onTogglePlPreview={() => setPlPreview((v) => !v)}
        pluginHost={store.pluginHost}
        onOpenScenarioImport={() => setScenarioImportOpen(true)}
      />

      <div className="workspace">
        {!presenting && (
          <>
            <ToolDock mode={project.mode} tool={tool} onChangeTool={setTool} />
            <AssetDrawer
              mode={project.mode}
              themeId={project.theme}
              tool={tool}
              toolOpts={toolOpts}
              assets={assets}
              onSelectSymbol={(symbolId) => {
                setToolOpts((prev) => ({ ...prev, symbolId, customAssetId: null }));
                setTool('object');
              }}
              onSelectCustomAsset={(assetId) => {
                setToolOpts((prev) => ({ ...prev, customAssetId: assetId }));
                setTool('object');
              }}
              onImportFiles={(files, kind) => void store.importAssetFiles(files, kind)}
              onCutoutAsset={(id) => setCutoutAssetId(id)}
              onDeleteAsset={(id) => void store.removeAsset(id)}
            />
          </>
        )}

        <MapCanvas
          project={project}
          floor={floor}
          onionFloor={onionFloor}
          assets={assets}
          tool={tool}
          toolOpts={toolOpts}
          selections={selections}
          aligningUnderlay={aligningUnderlay}
          presenting={presenting}
          plPreview={plPreview}
          onSelect={setSelection}
          onSetSelections={setSelections}
          onStopAlignUnderlay={() => setAligningUnderlay(false)}
          onChangeTool={setTool}
          onCommitFloor={commitFloor}
          onNotify={notify}
        />

        {!presenting && (
          <Inspector
            project={project}
            floor={floor}
            tool={tool}
            toolOpts={toolOpts}
            selection={selection}
            selections={selections}
            aligningUnderlay={aligningUnderlay}
            onToggleAlignUnderlay={() => setAligningUnderlay((v) => !v)}
            onChangeTool={setTool}
            onChangeToolOpts={(patch) => setToolOpts((prev) => ({ ...prev, ...patch }))}
            onCommitProject={commitProject}
            onCommitFloor={commitFloor}
            onDeleteSelection={deleteSelection}
            onDuplicateSelection={duplicateSelection}
            onReorderSelection={reorderSelection}
            onGroupSelection={groupSelection}
            onUngroupSelection={ungroupSelection}
            onToggleLockSelection={toggleLockSelection}
            onImportUnderlay={(files) => void store.importAssetFiles(files, 'underlay')}
          />
        )}
      </div>

      {bridgeOpen && (
        <BridgeModal
          project={project}
          floor={floor}
          assets={assets}
          onClose={() => setBridgeOpen(false)}
          onSuccess={(msg) => notify(msg)}
        />
      )}

      {cutoutAssetId && assets[cutoutAssetId] && (
        <CutoutModal
          asset={assets[cutoutAssetId]}
          onClose={() => setCutoutAssetId(null)}
          onApply={(updated) => void store.updateAsset(updated)}
        />
      )}

      {scenarioImportOpen && store.pluginHost && (
        <ScenarioImportModal
          pluginHost={store.pluginHost}
          onClose={() => setScenarioImportOpen(false)}
          onCreateDraft={(draft) => store.addDraftProject(draft)}
        />
      )}

      {helpOpen && <HelpModal onClose={() => setHelpOpen(false)} />}

      {toast && (
        <div className={`toast ${toast.isError ? 'error' : ''}`}>{toast.text}</div>
      )}
    </div>
  );
};

export default App;
