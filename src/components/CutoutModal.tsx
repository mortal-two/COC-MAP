import React, { useEffect, useState } from 'react';
import { RotateCcw, Sparkles, X } from 'lucide-react';
import { StoredAsset } from '../model/types';
import { CutoutImageResult, removeSolidBackground } from '../engine/cutout';

interface CutoutModalProps {
  asset: StoredAsset;
  onClose: () => void;
  onApply: (updated: StoredAsset) => void;
}

type PreviewBg = 'checker' | 'grass' | 'wood';

export const CutoutModal: React.FC<CutoutModalProps> = ({ asset, onClose, onApply }) => {
  const sourceUrl = asset.originalDataUrl || asset.dataUrl;
  const sourceW = asset.originalWidth || asset.width;
  const sourceH = asset.originalHeight || asset.height;

  const [tolerance, setTolerance] = useState(36);
  const [removeInnerHoles, setRemoveInnerHoles] = useState(false);
  const [crop, setCrop] = useState(true);
  const [previewBg, setPreviewBg] = useState<PreviewBg>('grass');
  const [result, setResult] = useState<CutoutImageResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setBusy(true);
    setError('');
    const timer = window.setTimeout(() => {
      removeSolidBackground(sourceUrl, {
        tolerance,
        removeInnerHoles,
        softEdge: true,
        crop
      })
        .then((res) => {
          if (!cancelled) {
            setResult(res);
            setBusy(false);
          }
        })
        .catch((err) => {
          if (!cancelled) {
            setError((err as Error).message || '抠图处理失败');
            setBusy(false);
          }
        });
    }, 60);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sourceUrl, tolerance, removeInnerHoles, crop]);

  const handleApply = () => {
    if (!result) return;
    onApply({
      ...asset,
      dataUrl: result.dataUrl,
      width: result.width,
      height: result.height,
      originalDataUrl: sourceUrl,
      originalWidth: sourceW,
      originalHeight: sourceH
    });
    onClose();
  };

  const handleRestore = () => {
    if (!asset.originalDataUrl) return;
    onApply({
      ...asset,
      dataUrl: asset.originalDataUrl,
      width: sourceW,
      height: sourceH,
      originalDataUrl: undefined,
      originalWidth: undefined,
      originalHeight: undefined
    });
    onClose();
  };

  const bgCss = result
    ? `rgb(${result.detectedBg[0]}, ${result.detectedBg[1]}, ${result.detectedBg[2]})`
    : 'transparent';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card cutout-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>
            <Sparkles size={15} style={{ verticalAlign: -2, marginRight: 6 }} />
            一键自动去底色 · {asset.name}
          </h2>
          <button className="btn icon" onClick={onClose} title="关闭">
            <X size={16} />
          </button>
        </div>

        <div className="modal-body">
          <div className="cutout-compare">
            <div className="cutout-pane">
              <div className="cutout-pane-head">
                <span>原图</span>
                <span className="muted-sm">
                  {sourceW} × {sourceH}
                </span>
              </div>
              <div className="cutout-stage checker">
                <img src={sourceUrl} alt="原图" />
              </div>
            </div>

            <div className="cutout-pane">
              <div className="cutout-pane-head">
                <span>抠图效果 {busy ? '（计算中…）' : ''}</span>
                <div className="cutout-bg-tabs">
                  <button
                    className={`cat-pill ${previewBg === 'checker' ? 'active' : ''}`}
                    onClick={() => setPreviewBg('checker')}
                  >
                    透明格
                  </button>
                  <button
                    className={`cat-pill ${previewBg === 'grass' ? 'active' : ''}`}
                    onClick={() => setPreviewBg('grass')}
                  >
                    草地
                  </button>
                  <button
                    className={`cat-pill ${previewBg === 'wood' ? 'active' : ''}`}
                    onClick={() => setPreviewBg('wood')}
                  >
                    木地板
                  </button>
                </div>
              </div>
              <div className={`cutout-stage ${previewBg}`}>
                {result && <img src={result.dataUrl} alt="抠图结果" />}
              </div>
            </div>
          </div>

          {error && <div className="alert error">{error}</div>}

          {result && (
            <div className="cutout-meta">
              <span className="cutout-swatch" style={{ background: bgCss }} />
              <span>
                已自动识别边缘底色，清除背景约 <b>{Math.round(result.removedRatio * 100)}%</b>（输出{' '}
                {result.width} × {result.height}）
              </span>
            </div>
          )}

          <div className="sync-box">
            <div className="field-row" style={{ alignItems: 'center', marginBottom: 8 }}>
              <label style={{ marginBottom: 0, minWidth: 88 }}>去底容差：{tolerance}</label>
              <input
                type="range"
                min={10}
                max={90}
                step={1}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
                style={{ flex: 1 }}
              />
            </div>

            <label className="chk-row">
              <input
                type="checkbox"
                checked={removeInnerHoles}
                onChange={(e) => setRemoveInnerHoles(e.target.checked)}
              />
              <span>同时抠除内部封闭空洞（适合椅背镂空、铁栅栏、车窗等图形）</span>
            </label>

            <label className="chk-row">
              <input
                type="checkbox"
                checked={crop}
                onChange={(e) => setCrop(e.target.checked)}
              />
              <span>自动裁切四周多余透明空白（摆放缩放更贴手）</span>
            </label>
          </div>
        </div>

        <div className="modal-foot">
          {asset.originalDataUrl && (
            <button className="btn ghost" onClick={handleRestore} style={{ marginRight: 'auto' }}>
              <RotateCcw size={13} /> 还原原图
            </button>
          )}
          <button className="btn ghost" onClick={onClose}>
            取消
          </button>
          <button className="btn primary" onClick={handleApply} disabled={busy || !result}>
            <Sparkles size={14} /> 应用抠透明
          </button>
        </div>
      </div>
    </div>
  );
};
