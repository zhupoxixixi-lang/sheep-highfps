# shared/ — 共享 UI 层

大厅和三款游戏共用的设计 Token、通用组件样式（`ui.css`）和少量交互工具（`ui.js`）。
可运行的完整示例见 [`shared/demo.html`](./demo.html)（本地访问 `http://localhost:8765/shared/demo.html`），里面每个组件都有，改样式前后都可以拿它对照。

设计依据：审查报告 B2（Token）、B3（字体排版）、B4（组件规范）、B5（圆角几何 · 平涂 · 一级柔影）、V5–V8。

---

## 1. 页面如何引入

```html
<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="utf-8">
  <!-- 不要再写 maximum-scale=1 / user-scalable=no（V8），防双击缩放靠 CSS touch-action -->
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="color-scheme" content="light dark">
  <title>牧场三消</title>
  <!-- 可选：尽早应用用户保存的主题，避免闪烁 -->
  <script>try{var t=localStorage.getItem('arcade.theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t}catch(e){}</script>
  <link rel="stylesheet" href="../shared/ui.css">   <!-- 1. 先引共享层 -->
  <link rel="stylesheet" href="styles.css">          <!-- 2. 再引游戏自己的布局 -->
</head>
<body data-game="sheep">                              <!-- sheep | dino | dragon，决定强调色 -->
  …
  <!-- 3. ui.js 放在游戏自己的 defer 脚本之前 -->
  <script type="module" src="../shared/ui.js"></script>
  <script defer src="src/config.js"></script>
  …
  <script defer src="src/main.js"></script>
</body>
</html>
```

要点：

- **`data-game` 必须写在 `<body>` 上**。派生 Token（`--c-accent-soft`、`--c-accent-hover`）声明在 `body` 上，放在别处会拿不到游戏的强调色。大厅不写 `data-game`，强调色是墨蓝。
- **主题**：缺省跟随系统；`<html data-theme="light|dark">` 可强制浅色或深色。四个页面共用 `localStorage['arcade.theme']`，由 `ui.js` 的 `setThemePreference()` 写入。
- **`ui.js` 是 ES module**，执行后挂到 `globalThis.ArcadeUI`。module 脚本和 `defer` 脚本按文档顺序执行，所以把它放在游戏脚本**之前**，`main.js` 里就能直接用 `ArcadeUI.xxx`。不需要改游戏的 `defer + globalThis` 写法，也不影响 `tests/*.mjs`（测试不加载 `ui.js`）。
- ES module 不能通过 `file://` 加载，必须用 http 访问（本地用 `python -m http.server`，线上用 GitHub Pages）。大厅在 `file://` 下会显示提示条。
- **降级约定**：游戏脚本里统一写 `const UI = globalThis.ArcadeUI;`，凡是用到它的地方都要有 `UI` 为空时的分支，至少保证设置按钮能打开抽屉：
  ```js
  if (UI) {
    UI.initDrawer({ dialog: '#settings', trigger: '#btn-settings', onOpen, onClose });
  } else {
    const dlg = document.getElementById('settings');
    document.getElementById('btn-settings').addEventListener('click', () => dlg.showModal());
    dlg.addEventListener('click', (e) => { if (e.target.closest('[data-ui-close]')) dlg.close(); });
    // 依赖 UI 的设置项（例如外观）直接 hidden 掉；ui- 组件上的 hidden 属性一定生效
  }
  ```
- 共享层的后代选择器都包在 `:where()` 里，组件类本身也只有一层 class。所以游戏 `styles.css` 里写同等权重的选择器就能覆盖，不需要 `!important`。

---

## 2. Token（CSS 变量）

| 类别 | 变量 |
|---|---|
| 中性色 | `--c-bg` `--c-surface` `--c-surface-2` `--c-border` `--c-text` `--c-text-2` `--c-text-3` |
| 语义色 | `--c-danger` `--c-warn` `--c-success` |
| 强调色 | `--c-accent` `--c-on-accent`（随 `data-game` 和深浅色变化）；派生：`--c-accent-soft`（14% 底色）、`--c-accent-hover` |
| 浮层 | `--c-scrim`（遮罩）、`--c-cooldown`（技能冷却遮罩） |
| 圆角 | `--r-sm` 6 · `--r-md` 10 · `--r-lg` 16 · `--r-pill` |
| 间距 | `--s-1` 4 · `--s-2` 8 · `--s-3` 12 · `--s-4` 16 · `--s-5` 24 · `--s-6` 32 |
| 阴影 | `--shadow-1`（一级柔影，卡片、选中项）；`--shadow-2`（只给抽屉、弹窗、toast） |
| 字体 | `--font-sans`（系统字体栈）、`--font-num`（等宽数字） |
| 字号 | `--fs-xs` 12 · `--fs-hint` 13 · `--fs-sm` 14 · `--fs-md` 16 · `--fs-lg` 20 · `--fs-title` 22 · `--fs-xl` 28 |
| 字重 | `--fw-regular` 400 · `--fw-medium` 600 · `--fw-bold` 700（**不要用 800**） |
| 控件 | `--control-h` 40（触屏 44）· `--control-h-lg` 44 · `--dur` 140ms · `--ease` |
| 布局 | `--shell-max`：`.ui-shell` 的最大宽度，默认 760px，游戏可在自己的 CSS 里覆盖 |

强调色取值：

| 页面 | 浅色 | 深色 |
|---|---|---|
| 大厅 | `#2d5b8c` / 白字 | `#8fb4e0` / `#0d1b2c` |
| sheep | `#357a31` / 白字 | `#7cc977` / `#0e1a0d` |
| dino | `#a85a22` / 白字 | `#f0a066` / `#2a1405` |
| dragon | `#17766e` / 白字 | `#5fd0c3` / `#06201d` |

**画布配色**：不要在 `render()` 里读 CSS 变量。初始化时调用一次 `ArcadeUI.readTokens([...])` 并缓存，再在 `ArcadeUI.onThemeChange()` 回调里重新读取（见第 5 节）。也可以在 `config.js` 里写同值常量 `THEME.light / THEME.dark`。

排版（B3）：H1 用 `.ui-topbar__title`（20/700，手机 17）；区块标题 16/600；正文 14/400；说明 12/400，颜色用 `--c-text-2`。可见文字不小于 12px，包括画布内文字。

---

## 3. 类名清单

### 骨架
| 类名 | 说明 |
|---|---|
| `.ui-shell` | 页面列容器：居中，最大宽度 `--shell-max`，含安全区内边距，`min-height:100dvh` |
| `.ui-topbar` | 顶栏：`[← 大厅] 标题 …… [按钮们]` |
| `.ui-topbar__back` | 返回大厅链接，和 `.ui-btn .ui-btn--ghost` 一起用 |
| `.ui-topbar__back-text` | “大厅”二字，≤360px 时隐藏，只留箭头 |
| `.ui-topbar__title` | `<h1>`，不超过 8 个字，过长时省略号 |
| `.ui-topbar__actions` | 右侧图标按钮组（音效、重开、齿轮） |
| `.ui-stage` | 画布舞台：`position:relative`、圆角、边框、`overflow:hidden`。直接子元素 `<canvas>` 默认 `width:100%`，可覆盖 |
| `.ui-actions` | 底部操作区（按钮横排、居中、可换行） |

### 按钮
| 类名 | 说明 |
|---|---|
| `.ui-btn` | 基础按钮，默认样式等同 secondary（surface-2 底 + 1px 边框），高 `--control-h` |
| `.ui-btn--primary` | 强调色底 |
| `.ui-btn--secondary` | 显式次按钮（和默认相同） |
| `.ui-btn--ghost` | 透明底，hover 显示 surface-2 |
| `.ui-btn--icon` | 正方形图标按钮（里面放 `svg.ui-icon`，**必须写 `aria-label`**） |
| `.ui-btn--lg` | 高 44 |
| `.ui-btn--block` | 宽度 100% |
| `[aria-pressed="true"]` | 开关类按钮（例如音效）的开启状态，图标变成强调色 |
| `:disabled` / `[aria-disabled="true"]` | 透明度 0.4 |

### 分段选择器（替代关卡 / 模式 tabs）
| 类名 | 说明 |
|---|---|
| `.ui-segmented` | 容器，加 `role="tablist"`；在 flex 列中居中、不拉伸 |
| `.ui-segmented--block` | 通栏，各项等分 |
| `.ui-segmented__item` | 每一项，`<button role="tab">`；选中态用 `aria-selected="true"`（或 `aria-pressed="true"` / `.is-active`）。高 34，触屏（`pointer: coarse`）下 44 |

### 道具 / 技能按钮
| 类名 | 说明 |
|---|---|
| `.ui-toolbar` | 道具栏容器 |
| `.ui-tool` | 道具按钮：图标 24 + 标签 12/600 纵排，最小 64×56 |
| `.ui-tool__icon` | 图标（emoji、字符或 24px `<svg>`） |
| `.ui-tool__label` | 标签文字 |
| `.ui-tool__count` | 右上角次数徽标，**只写数字**；内容为空时自动隐藏 |
| `.ui-tool.is-cooling` + `--cd` | 冷却遮罩：`el.style.setProperty('--cd', 剩余比例 0~1)`，冷却结束时移除 `.is-cooling`。按现有 120ms 节流更新，不要每帧更新 |
| `.ui-tool[aria-pressed="true"]` / `.is-active` | 开启状态（例如 AI 领航） |

### 状态与提示
| 类名 | 说明 |
|---|---|
| `.ui-badge` | 小型状态徽标，12/600 pill；变体 `--accent` `--danger` `--success` `--warn` |
| `.ui-stats` / `.ui-stat` / `.ui-stat__label` / `.ui-stat__value` | HUD 数值：上方 12px 标签，下方 16px 等宽数值 |
| `.ui-hint` | 单行提示条（13px，超出省略），不要放整段长文 |
| `.ui-toast` | 由 `showToast()` 自动创建，无需手写；用 popover 放在顶层，抽屉 / 弹窗打开时也不会被遮住（不支持 popover 的浏览器挂进最上层的 dialog） |
| `.ui-num` | 等宽数字（tabular-nums） |
| `.ui-kbd` | 键位样式（`<kbd class="ui-kbd">R</kbd>`） |

### 可见性工具
| 类名 | 说明 |
|---|---|
| `.ui-kbd-only` | 只在“可悬停 + 精确指针”设备显示（快捷键提示） |
| `.ui-touch-only` | 只在触屏（`pointer: coarse`）设备显示（触控按钮） |
| `.ui-dev-only` | 只在开发者模式（`<html data-devmode="on">`）显示，用于抽屉里的开发者选项 |
| `.ui-visually-hidden` | 视觉隐藏、读屏可读 |
| `[hidden]` | 任何带 `ui-` 类名的元素加 `hidden` 属性都会隐藏（`display:none !important`），不用再在游戏 CSS 里补 |
| `.ui-icon` | 线性 SVG 图标，20×20，`stroke: currentColor` |

### 性能遥测（V6）
| 类名 | 说明 |
|---|---|
| `.ui-telemetry` | 放在 `.ui-stage` 里，绝对定位在右上角的小 chip；**非开发者模式下 `display:none`** |
| `.ui-telemetry--left` | 改放左上角（例如右上角已有 HI 分数时） |
| `.ui-telemetry__item` | 单个指标（FPS、帧耗时） |
| `.ui-telemetry canvas` | 可选的 sparkline，56×14 |

隐藏时游戏应跳过 `drawSparkline` 等绘制：用 `ArcadeUI.isDevMode()` 判断，或者在 `initDevMode({ onChange })` 里缓存一个布尔值。DOM 更新继续按 120ms 节流。

### 设置抽屉（V7）
| 类名 | 说明 |
|---|---|
| `dialog.ui-drawer` | 桌面：右侧 360px 侧栏；≤640px：底部抽屉（`max-height: 80dvh`）；遮罩用 `::backdrop` |
| `.ui-drawer__header` / `.ui-drawer__title` | 标题栏，右侧放带 `data-ui-close` 的关闭按钮 |
| `.ui-drawer__body` | 可滚动内容区 |
| `.ui-drawer__footer` | 可选的底部按钮区 |
| `.ui-group` / `.ui-group__title` | 分组（游戏 / 练习 / 开发者），组标题 12/600 |
| `.ui-field` | 一个设置项，用 `<label>`：左侧文字，右侧控件，最小高 48 |
| `.ui-field--stack` | 控件放在文字下方（滑块） |
| `.ui-field__text` / `.ui-field__label` / `.ui-field__hint` | 标题（≤10 字）+ 至多 1 行说明，**不要把长句写进 label** |
| `.ui-field__value` | 行内数值（例如滑块当前值） |
| `input.ui-switch` | checkbox 开关，加 `role="switch"` |
| `select.ui-select` / `input.ui-input` / `input.ui-range` | 下拉框 / 数字输入 / 滑块 |
| `.ui-prose` | 抽屉里的“技术说明”小字长文，放进 `<details>` |

### 结算 / 提示弹窗
| 类名 | 说明 |
|---|---|
| `dialog.ui-modal` | 顶层模态弹窗（配合 `initDialog`）：宽 ≤400，圆角 16，内边距 24 |
| `.ui-overlay > .ui-modal` | 舞台内弹层：`.ui-overlay` 绝对定位盖住 `.ui-stage`，用 `hidden` 属性开关 |
| `.ui-modal__title` | 22/700 |
| `.ui-modal__text` | 14px，`overflow-wrap:anywhere`，不会溢出卡片 |
| `.ui-modal__stats` | 可放几个 `.ui-stat` |
| `.ui-modal__actions` | 按钮区，里面的 `.ui-btn` 自动高 44、等分 |

如果结算界面继续画在画布里，也按同一套参数画：卡片圆角 16、内边距 24、标题 22/700、正文 14、按钮高 44，主按钮用 accent，次按钮用 surface-2，文字先测宽再换行。

---

## 4. HTML 骨架示例（顶栏 + 舞台 + 底部操作区 + 设置抽屉）

```html
<body data-game="dragon">
  <main class="ui-shell">
    <header class="ui-topbar">
      <a class="ui-btn ui-btn--ghost ui-topbar__back" href="../index.html">
        <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
        <span class="ui-topbar__back-text">大厅</span>
      </a>
      <h1 class="ui-topbar__title">荷塘进化</h1>
      <div class="ui-topbar__actions">
        <button class="ui-btn ui-btn--ghost ui-btn--icon" type="button" id="btn-sound" aria-pressed="true" aria-label="音效">
          <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z"/><path d="M16.5 8.5a5 5 0 0 1 0 7"/></svg>
        </button>
        <button class="ui-btn ui-btn--ghost ui-btn--icon" type="button" id="btn-restart" aria-label="新开一局">
          <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 12a8 8 0 1 1-2.34-5.66"/><path d="M20 4v5h-5"/></svg>
        </button>
        <button class="ui-btn ui-btn--ghost ui-btn--icon" type="button" id="btn-settings" aria-label="设置">
          <!-- 齿轮图标：完整 path 见 shared/demo.html -->
          <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/></svg>
        </button>
      </div>
    </header>

    <div class="ui-segmented" role="tablist" aria-label="难度">
      <button class="ui-segmented__item" role="tab" aria-selected="false" data-mode="chill">新手</button>
      <button class="ui-segmented__item" role="tab" aria-selected="true"  data-mode="fair">标准</button>
      <button class="ui-segmented__item" role="tab" aria-selected="false" data-mode="classic">经典</button>
    </div>

    <section class="ui-stage">
      <div class="ui-telemetry" aria-hidden="true">
        <span class="ui-telemetry__item" id="hud-fps">-- FPS</span>
        <span class="ui-telemetry__item" id="hud-ft">-- ms</span>
      </div>
      <canvas id="game-canvas" width="680" height="720"></canvas>
    </section>

    <p class="ui-hint" id="hint">吃掉比你小的生物，避开红圈天敌。</p>

    <div class="ui-toolbar">
      <button class="ui-tool" type="button" id="skill-dash">
        <span class="ui-tool__icon" aria-hidden="true">»</span>
        <span class="ui-tool__label">冲刺</span>
        <span class="ui-tool__count">2</span>
      </button>
      <!-- … -->
    </div>

    <p class="ui-hint ui-kbd-only"><kbd class="ui-kbd">WASD</kbd> 移动 · <kbd class="ui-kbd">空格</kbd> 冲刺</p>
  </main>

  <dialog class="ui-drawer" id="settings" aria-labelledby="settings-title">
    <header class="ui-drawer__header">
      <h2 class="ui-drawer__title" id="settings-title">设置</h2>
      <button class="ui-btn ui-btn--ghost ui-btn--icon" type="button" data-ui-close aria-label="关闭">
        <svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>
      </button>
    </header>
    <div class="ui-drawer__body">
      <section class="ui-group">
        <h3 class="ui-group__title">游戏</h3>
        <label class="ui-field">
          <span class="ui-field__text"><span class="ui-field__label">触屏摇杆</span></span>
          <input class="ui-switch" type="checkbox" role="switch" id="opt-joystick" checked>
        </label>
      </section>
      <section class="ui-group">
        <h3 class="ui-group__title">练习</h3>
        <label class="ui-field">
          <span class="ui-field__text">
            <span class="ui-field__label">无限技能</span>
            <span class="ui-field__hint">练习局不计成绩</span>
          </span>
          <input class="ui-switch" type="checkbox" role="switch" id="opt-infinite">
        </label>
      </section>
      <section class="ui-group">
        <h3 class="ui-group__title">开发者</h3>
        <label class="ui-field">
          <span class="ui-field__text"><span class="ui-field__label">开发者模式</span><span class="ui-field__hint">显示帧率等调试信息</span></span>
          <input class="ui-switch" type="checkbox" role="switch" id="opt-devmode">
        </label>
        <label class="ui-field ui-dev-only">
          <span class="ui-field__text"><span class="ui-field__label">帧率上限</span></span>
          <select class="ui-select" id="opt-fps-cap"><option value="60">60</option><option value="0">不限</option></select>
        </label>
        <details class="ui-dev-only">
          <summary>技术说明</summary>
          <div class="ui-prose"><p>……</p></div>
        </details>
      </section>
    </div>
  </dialog>
</body>
```

---

## 5. ui.js API

所有函数既可以 `import { … } from '../shared/ui.js'`，也可以用 `ArcadeUI.xxx`。

| 函数 | 说明 |
|---|---|
| `initDrawer({ dialog, trigger?, closeOnBackdrop = true, onOpen?, onClose? })` | 绑定一个 `<dialog>`。`dialog` 和 `trigger` 可以传元素或选择器，`trigger` 也可以传数组。返回 `{ open(), close(), toggle(), isOpen(), el }`。行为：点 trigger 切换开关并同步 `aria-expanded`；dialog 内任意 `[data-ui-close]` 关闭；点遮罩关闭；Esc 关闭（原生）；关闭后焦点回到打开前的元素（通常是齿轮按钮）。`onOpen` / `onClose` 用于暂停 / 恢复游戏，**任何方式关闭都会触发 `onClose`** |
| `initDialog(opts)` | 与 `initDrawer` 完全相同，用于 `dialog.ui-modal` 结算弹窗。传 `closeOnBackdrop: false` 时点遮罩不关，也会尽量拦住 Esc（浏览器防滥用规则下 Esc 仍可能关闭，所以要在 `onClose` 里兜底） |
| `shouldIgnoreHotkey(e)` | **游戏 keydown 处理器第一行调用**，返回 true 就直接 return。以下情况返回 true：`isTypingTarget(e)` 为真；输入法组合中；按着 Ctrl / Meta / Alt；页面上有打开的 `<dialog>`（抽屉或弹窗） |
| `isTypingTarget(e)` | 文本类 input、textarea、contenteditable → 所有键都返回 true；select、range → 只有方向键 / Home / End / PageUp / PageDown 返回 true；checkbox、radio、button → false |
| `blurOnChange(root = document)` | 修复 L9：select / checkbox / radio / range 在 `change` 后 blur；button 被鼠标或触摸点击后 blur（键盘触发的保留焦点）。打开中的 dialog 内的控件不处理（抽屉打开时快捷键本来就让路，保留焦点方便键盘操作）。同一个 root 重复调用只绑定一次 |
| `initDevMode({ toggle?, onChange? })` | 读取 `localStorage['arcade.devmode']`，设置 `<html data-devmode="on|off">`，绑定抽屉里的 checkbox。`onChange(on)` 在初始化时也会调用一次。返回 `{ get(), set(on) }` |
| `isDevMode()` | 当前是否为开发者模式 |
| `isDarkTheme()` | 当前生效的是否为深色（考虑 `data-theme` 和系统设置） |
| `onThemeChange(cb)` | 系统深浅色切换或调用 `setThemePreference` 时触发 `cb(dark)`；返回取消订阅函数。画布配色在这里重新读取并缓存 |
| `getThemePreference()` / `setThemePreference('auto' \| 'light' \| 'dark')` | 读写用户主题偏好（四个页面共用） |
| `readTokens(names, el = document.body)` | 一次读取若干 CSS 变量，返回 `{ '--c-bg': '#f6f5f2', … }`。只在初始化和主题变化时调用 |
| `showToast(text, { duration = 3000 }?)` | 底部单行提示，新提示替换旧提示（例如“卡槽容量将在下一局生效”）；抽屉打开时也显示在抽屉之上 |
| `storageGet(key)` / `storageSet(key, value)` | localStorage 读写，异常时返回 null / 静默忽略；`value` 传 `null` 表示删除 |
| `drawSparkline(ctx, frameTimes, { accent, grid, maxMs = 24, budgetMs = 16.67 }?)` | 在遥测小 canvas 上画帧耗时折线，带 16.67ms 虚线。颜色传 `readTokens` 缓存的值。只在开发者模式、120ms 节流时调用 |
| `installAudioUnlock(getContext, target = window)` | L10 统一写法：在 touchend / pointerup / click / keydown 里 resume AudioContext，确认 `state === 'running'` 后才移除监听。返回移除函数 |

> `storageGet` / `storageSet` / `drawSparkline` / `installAudioUnlock` 是给三款游戏逐步替换各自重复实现准备的（复审 S13），目前游戏代码还没切过来。

### 典型接法（经典 defer 脚本，例如 `main.js`）

```js
const UI = globalThis.ArcadeUI;

// 设置抽屉：打开时暂停，关闭时恢复
const drawer = UI.initDrawer({
  dialog: '#settings',
  trigger: '#btn-settings',
  onOpen: () => engine.setPaused(true),
  onClose: () => engine.setPaused(false),
});

// 开发者模式：控制遥测和 sparkline
let devMode = false;
UI.initDevMode({ toggle: '#opt-devmode', onChange: (on) => { devMode = on; } });

// L9：设置控件改完后交还焦点
UI.blurOnChange(document);

// 快捷键
window.addEventListener('keydown', (e) => {
  if (UI.shouldIgnoreHotkey(e)) return;
  if (e.code === 'Space') {
    e.preventDefault();          // 必须拦默认行为，否则焦点在按钮上时空格会“点击”按钮
    if (e.repeat) return;
    jump();
  }
});

// 画布主题色：初始化读一次，主题变化时再读，render() 里只用缓存
let theme = UI.readTokens(['--c-bg', '--c-text', '--c-accent']);
UI.onThemeChange(() => { theme = UI.readTokens(['--c-bg', '--c-text', '--c-accent']); });
```

注意：

- 游戏处理过的按键都要 `e.preventDefault()`。抽屉关闭后焦点会回到齿轮按钮，不拦默认行为的话，空格或回车会再次“点击”齿轮。
- 结算弹窗打开时 `shouldIgnoreHotkey` 也返回 true。如果希望弹窗里按 R / Enter 能重开，在弹窗按钮上加 `autofocus`，或者单独处理这几个键。
- `ui.js` 不注册任何每帧回调。冷却遮罩、遥测数字等 DOM 更新继续沿用游戏现有的 120ms 节流。
