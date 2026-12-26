import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus, Search, Trash2, Upload, Wand2 } from 'lucide-react';
import { CatalogItem, getCatalogForMode } from '../model/catalog';
import { MapMode, MapThemeId, StoredAsset, ToolId } from '../model/types';
import { THEMES } from '../model/themes';
import { drawSprite, getSpriteImage, getStyledSprite, onSpriteLoaded } from '../engine/sprites';
import { ToolOptions } from '../store/useEditorStore';

interface AssetDrawerProps {
  mode: MapMode;
  themeId: MapThemeId;
  tool: ToolId;
  toolOpts: ToolOptions;
  assets: Record<string, StoredAsset>;
  onSelectSymbol: (symbolId: string) => void;
  onSelectCustomAsset: (assetId: string) => void;
  onImportFiles: (files: FileList | File[], kind: 'prop' | 'underlay') => void;
  onCutoutAsset: (assetId: string) => void;
  onDeleteAsset: (assetId: string) => void;
}

const SymbolThumb: React.FC<{ item: CatalogItem; themeId: MapThemeId; tick: number }> = ({
  item,
  themeId,
  tick
}) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const cv = ref.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const W = 82, H = 56;
    cv.width = W * dpr;
    cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const theme = THEMES[themeId];
    ctx.fillStyle = theme.paperBg;
    ctx.fillRect(0, 0, W, H);

    const sp = getSpriteImage(item.id);
    if (sp) {
      const styled = getStyledSprite(item.id, sp, themeId);
      const scale = Math.min((W - 10) / sp.naturalWidth, (H - 8) / sp.naturalHeight);
      const dw = sp.naturalWidth * scale;
      const dh = sp.naturalHeight * scale;
      ctx.drawImage(styled, (W - dw) / 2, (H - dh) / 2, dw, dh);
      return;
    }

    const scale = Math.min((W - 14) / item.w, (H - 12) / item.h, 1);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(scale, scale);
    drawSprite(ctx, item.id, item.w, item.h, { theme, badge: item.defaultBadge });
    ctx.restore();
  }, [item, themeId, tick]);

  return <canvas ref={ref} className="asset-thumb-cv" />;
};

export const AssetDrawer: React.FC<AssetDrawerProps> = ({
  mode,
  themeId,
  tool,
  toolOpts,
  assets,
  onSelectSymbol,
  onSelectCustomAsset,
  onImportFiles,
  onCutoutAsset,
  onDeleteAsset
}) => {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('全部');
  const [dragOver, setDragOver] = useState(false);
  const [spriteTick, setSpriteTick] = useState(0);
  const propInputRef = useRef<HTMLInputElement>(null);
  const bgInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return onSpriteLoaded(() => setSpriteTick((t) => t + 1));
  }, []);

  const items = useMemo(() => getCatalogForMode(mode), [mode]);
  const categories = useMemo(() => {
    const set = new Set<string>(['全部']);
    for (const it of items) set.add(it.category);
    set.add('自定义');
    return Array.from(set);
  }, [items]);

  useEffect(() => {
    if (!categories.includes(category)) setCategory('全部');
  }, [categories, category]);

  const filteredBuiltins = useMemo(() => {
    if (category === '自定义') return [];
    const q = query.trim().toLowerCase();
    return items.filter((it) => {
      if (category !== '全部' && it.category !== category) return false;
      if (q && !it.name.toLowerCase().includes(q) && !it.id.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, category, query]);

  const customProps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return Object.values(assets).filter((a) => {
      if (a.kind !== 'prop') return false;
      if (category !== '全部' && category !== '自定义') return false;
      if (q && !a.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [assets, category, query]);

  return (
    <aside
      className={`asset-drawer ${dragOver ? 'drop-over' : ''}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        if (e.dataTransfer.files?.length) {
          onImportFiles(e.dataTransfer.files, 'prop');
        }
      }}
    >
      <div className="drawer-head">
        <div className="search-box">
          <Search size={13} />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={`搜索${mode === 'indoor' ? '家具 / 祭坛 / 书桌' : '教堂 / 码头 / 庄园'}…`}
          />
        </div>
        <div className="drawer-actions">
          <button
            className="btn ghost xs"
            onClick={() => propInputRef.current?.click()}
            title="导入自定义 PNG/WebP 透明贴图"
          >
            <ImagePlus size={12} /> 传素材
          </button>
          <button
            className="btn ghost xs"
            onClick={() => bgInputRef.current?.click()}
            title="导入模组原图作为底图进行标注或遮盖剧透"
          >
            <Upload size={12} /> 导模组图
          </button>
        </div>
        <input
          ref={propInputRef}
          type="file"
          accept="image/*"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.length) onImportFiles(e.target.files, 'prop');
            e.target.value = '';
          }}
        />
        <input
          ref={bgInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.length) onImportFiles(e.target.files, 'underlay');
            e.target.value = '';
          }}
        />
      </div>

      <div className="cat-pills">
        {categories.map((c) => (
          <button
            key={c}
            className={`cat-pill ${category === c ? 'active' : ''}`}
            onClick={() => setCategory(c)}
          >
            {c}
          </button>
        ))}
      </div>

      <div className="asset-grid">
        {filteredBuiltins.map((item) => {
          const active = tool === 'object' && !toolOpts.customAssetId && toolOpts.symbolId === item.id;
          return (
            <button
              key={item.id}
              className={`asset-card ${active ? 'active' : ''}`}
              onClick={() => onSelectSymbol(item.id)}
              title={`点击后在画布摆放「${item.name}」`}
            >
              <SymbolThumb item={item} themeId={themeId} tick={spriteTick} />
              <span className="asset-name">{item.name}</span>
            </button>
          );
        })}

        {customProps.map((a) => {
          const active = tool === 'object' && toolOpts.customAssetId === a.id;
          return (
            <div key={a.id} className={`asset-card custom ${active ? 'active' : ''}`}>
              <button className="asset-card-main" onClick={() => onSelectCustomAsset(a.id)}>
                <img src={a.dataUrl} alt={a.name} className="asset-thumb-img" />
                <span className="asset-name">{a.name}</span>
              </button>
              <button
                className="asset-wand"
                title="一键自动去底色（将纯色背景抠成透明）"
                onClick={() => onCutoutAsset(a.id)}
              >
                <Wand2 size={11} />
              </button>
              <button
                className="asset-del"
                title="删除此自定义素材"
                onClick={() => onDeleteAsset(a.id)}
              >
                <Trash2 size={11} />
              </button>
            </div>
          );
        })}

        {filteredBuiltins.length === 0 && customProps.length === 0 && (
          <div className="empty-hint">
            未找到匹配素材，可直接拖入 PNG 图片。
          </div>
        )}
      </div>
    </aside>
  );
};
