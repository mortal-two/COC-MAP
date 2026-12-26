import React from 'react';
import { X } from 'lucide-react';

interface HelpModalProps {
  onClose: () => void;
}

export const HelpModal: React.FC<HelpModalProps> = ({ onClose }) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <h2>3 步快速上手 COC-MAP</h2>
          <button className="btn icon" onClick={onClose}>
            <X size={16} />
          </button>
        </div>
        <div className="modal-body">
          <div className="guide-step">
            <b>第 1 步 · 搭结构</b>
            <p>
              <b>室内图：</b>点左侧「房间」拖拽出矩形（自动围四面墙），再点「门窗」靠近墙边就会自动吸附开洞。<br />
              <b>大地图：</b>点左侧「地形」圈出海域/森林/街区，再点「道路」画街道、铁路或虚线路线（双击/右键完成）。
            </p>
          </div>
          <div className="guide-step">
            <b>第 2 步 · 摆手绘物品与标注</b>
            <p>
              在左侧素材库点一下任意手绘家具或地标，再点击画布即可连续摆放；右键或按 <code>Esc</code> 切回「选择」模式。点击任意物体可拖动、缩放、旋转，右侧只显示它的属性。
            </p>
          </div>
          <div className="guide-step">
            <b>第 3 步 · 导出或一键直推 COC 小工具</b>
            <p>
              画完点右上角<b>「直推小工具」</b>，可直接推送到 KP 端的指定地点，并自动把上锁门、暗门、灯光和线索转成小工具里的互动图钉；也可在「文件 / 视图」里导出 2× 高清 PNG。
            </p>
          </div>
          <div className="guide-keys">
            <span><code>滚轮</code> 缩放</span>
            <span><code>空格 + 拖</code> 平移画布</span>
            <span><code>右键 / Esc</code> 结束当前绘制</span>
            <span><code>Delete</code> 删除选中</span>
            <span><code>Ctrl+Z / Y</code> 撤销重做</span>
            <span><code>Ctrl+D</code> 复制选中</span>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn primary" onClick={onClose}>明白了，开始画图</button>
        </div>
      </div>
    </div>
  );
};
