# 240Hz 高刷经典游戏厅

单仓库多游戏集合，直接开启 GitHub Pages（`main` / `(root)`）即可从统一大厅进入全部 3 款原生高刷小游戏，完整适配桌面高刷屏与 iOS 竖屏一屏体验。

## 包含游戏
- **[召唤神龙 · 国风高刷版](./dragon/index.html)**：AI 生成工笔水彩黄金神龙/海蛟龙/锦鲤原画 + 10 阶国风荷塘精灵、水波光斑/进化光柱/龙珠特效、随等级逐阶扩张的荷塘疆域（`1080 → 4800m`）+ 迷你地图 + 势场 AI 代打。
- **[羊了个羊 · 牧场高刷版](./sheep/index.html)**：半格交错 10 层 DAG 遮挡 + 双侧盲牌堆、逆向拓扑 100% 必有解算法、整卡离屏缓存、X-Ray 透视与启发式 AI 代打。
- **[Chrome 小恐龙 · 满帧魔改版](./dino/index.html)**：纯 Delta-Time 物理引擎修复原版 144Hz 加速度耦合与截断抖动，内置双阶段碰撞盒可视化、昼夜星月循环与原版缺陷对比开关。

## 目录结构
```text
GitHub/
├── index.html          # 多游戏大厅入口
├── hub.css             # 游戏厅响应式亮/暗色主题样式
├── assets/
│   ├── dragon/         # 召唤神龙 AI 原画 PNG、工笔水彩 SVG 与无缝水纹贴图
│   └── hub/            # 游戏厅 16:9 封面主视觉
├── dragon/             # 召唤神龙源码
├── sheep/              # 羊了个羊源码
├── dino/               # Chrome 小恐龙源码
└── tests/              # 3 款游戏统一自动化测试脚本
```

## 本地验证
```powershell
node .\tests\verify_dragon.mjs
node .\tests\verify_sheep.mjs
node .\tests\verify_physics.mjs
```
