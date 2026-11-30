# 小游戏厅

单仓库多游戏集合。开启 GitHub Pages（`main` / `(root)`）后，从统一大厅就能进入全部 4 款小游戏。纯静态 HTML/CSS/原生 JS，手机和电脑都能玩；适配高刷屏，游戏默认 60 FPS 稳帧。大厅可切换外观（跟随系统 / 浅色 / 深色）。

## 包含游戏
- **[牧场三消](./sheep/index.html)**：点开最上层的牌，凑齐三张同款就消除，卡槽满了就输。有入门关和两种挑战关（经典随机 8 层、保证可解 7 层）。
  技术细节：半格交错的 DAG 遮挡、双侧盲牌堆、逆向构造的必有解发牌算法、整卡离屏缓存、X-Ray 透视与启发式 AI 提示。
- **[沙丘快跑](./dino/index.html)**：单键跑酷，跳过障碍、低头躲开飞行物，跑得越远分越高，带昼夜变换。
  技术细节：纯 deltaTime 物理（梯形积分），不同刷新率下速度一致；双阶段碰撞盒，可视化开关；可切换到旧式逐帧实现做对比。
- **[荷塘进化](./dragon/index.html)**：吃掉比你小的生物不断进化，避开更大的天敌，长到第 10 阶；荷塘随等级扩大。
  技术细节：同阶合成进化、冲刺 / 护盾 / 磁吸技能、迷你地图、势场 AI 代打，荷塘疆域 `1080 → 4800`。
- **[像素小丑牌](./joker/index.html)**：肉鸽扑克牌型构筑，搭配 56 张特色像素小丑牌、18 张塔罗、10 张幻灵、12 颗星球、5 类补充卡包、10 张优惠券与跳过标签，挑战 8 个底注与无尽模式。
  技术细节：持久化牌组与完整 7 阶段重触发算分管线（含蓝图/头脑风暴复制、增强/版本/蜡封、3 种隐藏牌型）、960×540 统一像素网格与离屏精灵预烘培、低分动态迷幻旋涡牌桌、多档变速（x1–x8）与 WCAG 防闪烁限流。

## 目录结构
```text
sheep-highfps/
├── index.html          # 大厅入口（封面为内联 SVG）
├── hub.css             # 大厅专用样式
├── shared/             # 共享 UI 层：ui.css（Token + 组件）、ui.js、demo.html，用法见 shared/README.md
├── assets/
│   └── dragon/         # 荷塘进化的原创扁平 SVG 精灵（tier01–10、荷叶、荷花）
├── sheep/              # 牧场三消源码
├── dino/               # 沙丘快跑源码
├── dragon/             # 荷塘进化源码
├── joker/              # 像素小丑牌源码与像素特效素材
└── tests/              # 自动化测试脚本
```

## 本地运行
请通过 http 访问，不要直接双击 `index.html`：ES module（`shared/ui.js`）不能通过 `file://` 加载，游戏的设置面板等功能会失效，大厅也会显示提示条。用本地服务器打开：
```powershell
python -m http.server 8765
# 浏览器访问 http://localhost:8765
```

## 本地验证
```powershell
node .\tests\verify_dragon.mjs
node .\tests\verify_sheep.mjs
node .\tests\verify_physics.mjs
node .\joker\tests\test.js
node .\joker\tests\building.test.js
node .\joker\tests\visual_integrity.test.js
```
