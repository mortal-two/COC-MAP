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
            <b>第 1 步 · 搭结构与地形</b>
            <p>
              <b>室内图：</b>「房间（<code>R</code>）」支持<b>矩形 / 圆形·椭圆 / L 形多边形</b>，自动围墙且公共墙自动去重；「画墙（<code>W</code>）」支持直线折墙与<b>弧形弯墙</b>（拖墙体中点蓝点也可随时弯曲）；双击顶栏楼层标签可重命名楼层。<br />
              <b>大地图：</b>「地形（<code>Z</code>）」画池塘/森林/街区，「道路（<code>P</code>）」画石板道/小径/土路/铁路/溪流，「景观笔刷（<code>B</code>）」按住一划成片撒树林岩石。
            </p>
          </div>
          <div className="guide-step">
            <b>第 2 步 · 摆手绘素材、精细排版与去底色</b>
            <p>
              内置 <b>62 套</b> 1920s 手绘水彩素材（含欧美城镇建筑、室内家具与仪式/调查道具）；拖入自定义图片可点卡片 <b>🪄 一键自动去底色</b>。选中房间/物体可填写名称、设置 <b>🔒 隐藏密室</b>，支持拉框多选、<b>打组（<code>Ctrl+G</code>）</b>、<b>锁定防误拖（<code>Ctrl+L</code>）</b>与智能对齐参考线。
            </p>
          </div>
          <div className="guide-step">
            <b>第 3 步 · 双版本导出或一键直推 COC 小工具</b>
            <p>
              点右上角<b>「直推小工具」</b>，支持<b>多楼层一键批量推送</b>、<b>大地图地标反向同步地点树</b>，并自动迁移房间/建筑/具名物品范围——在小工具中拖动棋子会自动吸附定位、多枚棋子绝不重叠并在信息卡片显示当前位置（按住 <code>Alt</code> 可跳过吸附）。也可在「文件 / 视图」中导出双版本 PNG 或全楼层 <code>.zip</code>。
            </p>
          </div>
          <div className="guide-keys">
            <span><code>滚轮</code> 缩放</span>
            <span><code>空格 + 拖</code> 平移画布</span>
            <span><code>右键 / Esc</code> 结束绘制</span>
            <span><code>Ctrl+G / Shift+G</code> 打组 / 拆组</span>
            <span><code>Ctrl+L</code> 锁定防误拖</span>
            <span><code>Alt + 拖</code> 跳过对齐吸附</span>
            <span><code>Ctrl+Z / Y</code> 撤销重做</span>
            <span><code>Ctrl+D / Del</code> 复制 / 删除</span>
          </div>
        </div>
        <div className="modal-foot">
          <button className="btn primary" onClick={onClose}>明白了，开始画图</button>
        </div>
      </div>
    </div>
  );
};
