/**
 * shared/ui.js — 大厅与三款游戏共用的 UI 小工具（ES module，无依赖）。
 *
 * 引入：<script type="module" src="../shared/ui.js"></script>
 *   - ES module 用法：import { initDrawer, shouldIgnoreHotkey } from '../shared/ui.js';
 *   - 经典 defer 脚本用法：模块执行后会挂到 globalThis.ArcadeUI 上。
 *     把这行 <script type="module"> 放在游戏自己的 <script defer> 之前，
 *     按 HTML 规范二者按文档顺序执行，游戏的 main.js 里就能直接用 ArcadeUI。
 *
 * 本文件不做任何每帧工作；所有监听都是事件驱动。
 */

const STORAGE_THEME = 'arcade.theme';
const STORAGE_DEVMODE = 'arcade.devmode';

function storageGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (_) {
    return null;
  }
}

function storageSet(key, value) {
  try {
    if (value === null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch (_) {
    /* 隐私模式等情况下忽略 */
  }
}

function resolveEl(target) {
  if (!target) return null;
  if (typeof target === 'string') return document.querySelector(target);
  return target;
}

/* ------------------------------------------------------------------ */
/* 1. 快捷键防误吞（报告 L9）                                           */
/* ------------------------------------------------------------------ */

const TEXT_INPUT_TYPES = new Set([
  'text', 'search', 'number', 'email', 'password', 'url', 'tel',
  'date', 'time', 'datetime-local', 'month', 'week',
]);
const NAV_KEYS = new Set([
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'Home', 'End', 'PageUp', 'PageDown',
]);

/**
 * 事件目标是否正在“接收输入”，游戏快捷键应当让路。
 * - 文本类 input、textarea、contenteditable：所有按键都让路；
 * - select、range：只让路方向键 / Home / End / PageUp / PageDown（它们会改值）；
 * - checkbox、radio、button 等：不让路（游戏应 preventDefault，避免空格去切换勾选）。
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function isTypingTarget(e) {
  const el = e && e.target;
  if (!el || el.nodeType !== 1) return false;
  if (el.isContentEditable) return true;
  const tag = el.tagName;
  if (tag === 'TEXTAREA') return true;
  if (tag === 'SELECT') return NAV_KEYS.has(e.key);
  if (tag === 'INPUT') {
    const type = (el.getAttribute('type') || 'text').toLowerCase();
    if (TEXT_INPUT_TYPES.has(type)) return true;
    if (type === 'range') return NAV_KEYS.has(e.key);
  }
  return false;
}

/**
 * 游戏 keydown 处理器开头调用：返回 true 时直接 return，不处理该按键。
 * 在 isTypingTarget 之外，还会在以下情况让路：
 * 输入法组合中、带 Ctrl / Meta / Alt 修饰键、页面上有打开的模态 <dialog>（设置抽屉、弹窗）。
 * @param {KeyboardEvent} e
 * @returns {boolean}
 */
export function shouldIgnoreHotkey(e) {
  if (!e) return false;
  if (e.isComposing || e.keyCode === 229) return true;
  if (e.ctrlKey || e.metaKey || e.altKey) return true;
  if (document.querySelector('dialog[open]')) return true;
  return isTypingTarget(e);
}

/**
 * 让设置控件改完值后交还焦点，避免之后的空格 / 方向键被控件吃掉。
 * - select / checkbox / radio / range：在 change 后 blur；
 * - button：鼠标或触摸点击后 blur（键盘触发的点击保留焦点，方便 Tab 导航）。
 * 打开中的 <dialog> 里的控件不处理（抽屉打开时快捷键本来就让路，保留焦点利于键盘操作）。
 * 可重复调用；同一个 root 只绑定一次。
 * @param {ParentNode|string} [root=document]
 */
export function blurOnChange(root = document) {
  const el = resolveEl(root);
  if (!el || el.__uiBlurBound) return;
  el.__uiBlurBound = true;

  el.addEventListener('change', (e) => {
    const t = e.target;
    if (!t || !t.matches) return;
    if (t.closest('dialog[open]')) return;
    if (t.matches('select, input[type="checkbox"], input[type="radio"], input[type="range"]')) {
      t.blur();
    }
  });

  el.addEventListener('click', (e) => {
    if (e.detail === 0) return; // 键盘触发
    const btn = e.target && e.target.closest && e.target.closest('button, [role="button"], [role="tab"]');
    if (!btn || btn.closest('dialog[open]')) return;
    btn.blur();
  });
}

/* ------------------------------------------------------------------ */
/* 2. 设置抽屉 / 模态弹窗（报告 V7）                                      */
/* ------------------------------------------------------------------ */

/**
 * 绑定一个 <dialog>（.ui-drawer 或 .ui-modal）的开关逻辑。
 * - trigger 点击打开（会同步 aria-expanded）；
 * - dialog 内任意 [data-ui-close] 元素点击关闭；
 * - 点遮罩关闭（closeOnBackdrop，默认 true）；
 * - Esc 关闭（浏览器原生）；
 * - 关闭后焦点回到打开前的元素（通常就是齿轮按钮）。
 *
 * @param {object} opts
 * @param {HTMLDialogElement|string} opts.dialog   dialog 元素或选择器
 * @param {Element|string|Array}     [opts.trigger] 打开按钮（可传数组）
 * @param {boolean} [opts.closeOnBackdrop=true]
 * @param {() => void} [opts.onOpen]   打开后回调（例如暂停游戏）
 * @param {() => void} [opts.onClose]  关闭后回调（例如恢复游戏）
 * @returns {{ open(): void, close(): void, toggle(): void, isOpen(): boolean, el: HTMLDialogElement }}
 */
export function initDrawer(opts) {
  const options = opts || {};
  const dialog = resolveEl(options.dialog);
  if (!dialog) throw new Error('[ArcadeUI] initDrawer: 找不到 dialog 元素');
  const triggers = (Array.isArray(options.trigger) ? options.trigger : [options.trigger])
    .map(resolveEl)
    .filter(Boolean);
  const closeOnBackdrop = options.closeOnBackdrop !== false;
  let returnFocusEl = null;

  function setExpanded(v) {
    triggers.forEach((t) => t.setAttribute('aria-expanded', v ? 'true' : 'false'));
  }

  function open() {
    if (dialog.open) return;
    const active = document.activeElement;
    returnFocusEl = active && active !== document.body ? active : triggers[0] || null;
    dialog.showModal();
    setExpanded(true);
    if (typeof options.onOpen === 'function') options.onOpen();
  }

  function close() {
    if (dialog.open) dialog.close();
  }

  function toggle() {
    if (dialog.open) close();
    else open();
  }

  dialog.addEventListener('close', () => {
    setExpanded(false);
    const target = returnFocusEl;
    returnFocusEl = null;
    if (target && target.isConnected && typeof target.focus === 'function') {
      target.focus({ preventScroll: true });
    }
    if (typeof options.onClose === 'function') options.onClose();
  });

  dialog.addEventListener('click', (e) => {
    const closer = e.target.closest && e.target.closest('[data-ui-close]');
    if (closer && dialog.contains(closer)) {
      close();
      return;
    }
    // 点击落在 dialog 自身（而不是其子元素）且在盒子外 → 视为点遮罩
    if (closeOnBackdrop && e.target === dialog) {
      const r = dialog.getBoundingClientRect();
      const outside = e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      if (outside) close();
    }
  });

  if (!closeOnBackdrop) {
    // 不允许点遮罩关闭的弹窗，也尽量拦住 Esc。注意：浏览器的防滥用规则下
    // （例如打开后用户没有任何交互、或连按两次 Esc），Esc 仍可能关闭，onClose 照常触发。
    dialog.addEventListener('cancel', (e) => e.preventDefault());
  }

  triggers.forEach((t) => {
    t.setAttribute('aria-haspopup', 'dialog');
    t.setAttribute('aria-expanded', 'false');
    if (dialog.id) t.setAttribute('aria-controls', dialog.id);
    t.addEventListener('click', (e) => {
      e.preventDefault();
      toggle();
    });
  });

  return { open, close, toggle, isOpen: () => dialog.open, el: dialog };
}

/** 与 initDrawer 相同，用于 <dialog class="ui-modal"> 结算 / 提示弹窗，语义更清楚。 */
export const initDialog = initDrawer;

/* ------------------------------------------------------------------ */
/* 3. 开发者模式（报告 V6：遥测默认隐藏，localStorage arcade.devmode）      */
/* ------------------------------------------------------------------ */

const devListeners = new Set();

function applyDevMode(on) {
  document.documentElement.dataset.devmode = on ? 'on' : 'off';
}

/** 当前是否处于开发者模式。 */
export function isDevMode() {
  return document.documentElement.dataset.devmode === 'on';
}

/**
 * 读取 / 绑定开发者模式开关。开启时 <html data-devmode="on">，
 * .ui-telemetry 与 .ui-dev-only 才会显示。
 * @param {object} [opts]
 * @param {HTMLInputElement|string} [opts.toggle] 抽屉里的“开发者模式”checkbox
 * @param {(on: boolean) => void} [opts.onChange]  切换后回调（含初始化时调用一次）
 * @returns {{ get(): boolean, set(on: boolean): void }}
 */
export function initDevMode(opts) {
  const options = opts || {};
  const toggle = resolveEl(options.toggle);
  const set = (on) => {
    const v = !!on;
    applyDevMode(v);
    storageSet(STORAGE_DEVMODE, v ? '1' : null);
    if (toggle) toggle.checked = v;
    devListeners.forEach((cb) => cb(v));
  };
  if (typeof options.onChange === 'function') devListeners.add(options.onChange);
  if (toggle) toggle.addEventListener('change', () => set(toggle.checked));
  set(storageGet(STORAGE_DEVMODE) === '1');
  return { get: isDevMode, set };
}

/* ------------------------------------------------------------------ */
/* 4. 主题（浅 / 深 / 跟随系统）与 Token 读取                               */
/* ------------------------------------------------------------------ */

const themeListeners = new Set();
const darkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

function emitTheme() {
  const dark = isDarkTheme();
  themeListeners.forEach((cb) => cb(dark));
}

/** 当前生效的是否为深色（考虑 data-theme 覆盖与系统设置）。 */
export function isDarkTheme() {
  const forced = document.documentElement.dataset.theme;
  if (forced === 'dark') return true;
  if (forced === 'light') return false;
  return !!(darkMq && darkMq.matches);
}

/** 读取用户主题偏好：'auto' | 'light' | 'dark'。 */
export function getThemePreference() {
  const v = storageGet(STORAGE_THEME);
  return v === 'light' || v === 'dark' ? v : 'auto';
}

/**
 * 设置主题偏好并持久化（四个页面共用 localStorage arcade.theme）。
 * @param {'auto'|'light'|'dark'} pref
 */
export function setThemePreference(pref) {
  const root = document.documentElement;
  if (pref === 'light' || pref === 'dark') {
    root.dataset.theme = pref;
    storageSet(STORAGE_THEME, pref);
  } else {
    delete root.dataset.theme;
    storageSet(STORAGE_THEME, null);
  }
  emitTheme();
}

/**
 * 订阅主题变化（系统切换或 setThemePreference）。画布配色请在这里重新读取并缓存，
 * 不要在 render() 里读 CSS 变量。
 * @param {(dark: boolean) => void} cb
 * @returns {() => void} 取消订阅
 */
export function onThemeChange(cb) {
  themeListeners.add(cb);
  return () => themeListeners.delete(cb);
}

/**
 * 一次性读取若干 CSS 变量（在初始化和 onThemeChange 回调里用，不要每帧调用）。
 * @param {string[]} names 例如 ['--c-bg', '--c-text', '--c-accent']
 * @param {Element} [el=document.body]
 * @returns {Record<string, string>}
 */
export function readTokens(names, el) {
  const cs = getComputedStyle(el || document.body);
  const out = {};
  names.forEach((n) => {
    out[n] = cs.getPropertyValue(n).trim();
  });
  return out;
}

if (darkMq) {
  const onSystemChange = () => {
    if (!document.documentElement.dataset.theme) emitTheme();
  };
  if (darkMq.addEventListener) darkMq.addEventListener('change', onSystemChange);
  else if (darkMq.addListener) darkMq.addListener(onSystemChange);
}

/* ------------------------------------------------------------------ */
/* 5. Toast                                                            */
/* ------------------------------------------------------------------ */

let toastRegion = null;
let toastTimer = 0;
let toastHideTimer = 0;
const SUPPORTS_POPOVER = typeof HTMLElement !== 'undefined'
  && typeof HTMLElement.prototype.showPopover === 'function';

/** 把 toast 区域放到最上层：优先用 popover（顶层），否则挂进最上面那个打开的 <dialog>。 */
function raiseToastRegion() {
  if (SUPPORTS_POPOVER) {
    // 每次都重新 showPopover，保证排在之后打开的模态抽屉 / 弹窗之上
    if (toastRegion.matches(':popover-open')) toastRegion.hidePopover();
    toastRegion.showPopover();
    return;
  }
  const dialogs = document.querySelectorAll('dialog[open]');
  const host = dialogs.length ? dialogs[dialogs.length - 1] : document.body;
  if (toastRegion.parentNode !== host) host.appendChild(toastRegion);
}

/**
 * 底部单行提示，默认 3 秒后淡出；新提示会替换旧提示。
 * 抽屉或弹窗打开时也显示在它们上面（S7）。
 * @param {string} text
 * @param {{ duration?: number }} [opts]
 */
export function showToast(text, opts) {
  const duration = (opts && opts.duration) || 3000;
  if (!toastRegion) {
    toastRegion = document.createElement('div');
    toastRegion.className = 'ui-toast-region';
    toastRegion.setAttribute('role', 'status');
    toastRegion.setAttribute('aria-live', 'polite');
    if (SUPPORTS_POPOVER) toastRegion.popover = 'manual';
    const node = document.createElement('div');
    node.className = 'ui-toast';
    toastRegion.appendChild(node);
    document.body.appendChild(toastRegion);
  }
  clearTimeout(toastTimer);
  clearTimeout(toastHideTimer);
  raiseToastRegion();
  const node = toastRegion.firstElementChild;
  node.textContent = text;
  // 强制回流后立即加可见类，保证过渡生效；不用 rAF，避免后台标签页里可见类晚于移除定时器
  node.classList.remove('is-visible');
  void node.offsetWidth;
  node.classList.add('is-visible');
  toastTimer = setTimeout(() => {
    node.classList.remove('is-visible');
    // 淡出结束后再关掉 popover，避免它一直占着顶层
    if (SUPPORTS_POPOVER) {
      toastHideTimer = setTimeout(() => {
        if (toastRegion.matches(':popover-open')) toastRegion.hidePopover();
      }, 400);
    }
  }, duration);
}

/* ------------------------------------------------------------------ */
/* 6. 可选的公共小工具（S13：供三款游戏逐步替换各自的重复实现）              */
/* ------------------------------------------------------------------ */

/** localStorage 读取，异常（隐私模式、禁用存储）时返回 null。 */
export { storageGet, storageSet };

/**
 * 在遥测 canvas 上画帧耗时折线（只在开发者模式、按 120ms 节流时调用）。
 * @param {CanvasRenderingContext2D} ctx  遥测小 canvas 的 2D 上下文
 * @param {number[]} frameTimes           最近若干帧耗时（ms）
 * @param {{ accent?: string, grid?: string, maxMs?: number, budgetMs?: number }} [opts]
 *        accent / grid 请传 readTokens 缓存的颜色（如 --c-accent、--c-text-3）
 */
export function drawSparkline(ctx, frameTimes, opts) {
  const o = opts || {};
  const accent = o.accent || '#2d5b8c';
  const grid = o.grid || '#6b717b';
  const maxMs = o.maxMs || 24;
  const budgetMs = o.budgetMs || 16.67;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  ctx.clearRect(0, 0, w, h);
  if (!frameTimes || !frameTimes.length) return;

  const yOf = (ms) => h - (Math.min(maxMs, ms) / maxMs) * (h - 4) - 2;
  const yBudget = yOf(budgetMs);
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = grid;
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 2]);
  ctx.beginPath();
  ctx.moveTo(0, yBudget);
  ctx.lineTo(w, yBudget);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;

  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  const step = w / Math.max(1, frameTimes.length - 1);
  for (let i = 0; i < frameTimes.length; i++) {
    const x = i * step;
    const y = yOf(frameTimes[i]);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
}

/**
 * iOS / Safari 音频解锁（报告 L10 的统一写法）：在真实手势（touchend / pointerup / click / keydown）
 * 中 resume AudioContext，确认 state === 'running' 后才移除监听。
 * @param {() => (AudioContext|null)} getContext  返回（必要时创建）AudioContext 的函数
 * @param {EventTarget} [target=window]
 * @returns {() => void} 手动移除监听
 */
export function installAudioUnlock(getContext, target) {
  const t = target || window;
  const events = ['touchend', 'pointerup', 'click', 'keydown'];
  const remove = () => events.forEach((ev) => t.removeEventListener(ev, handler, true));
  function handler() {
    const ctx = getContext();
    if (!ctx) {
      remove();
      return;
    }
    const done = () => {
      if (ctx.state === 'running') remove();
    };
    if (ctx.state === 'running') done();
    else ctx.resume().then(done, () => {});
  }
  events.forEach((ev) => t.addEventListener(ev, handler, true));
  return remove;
}

/* ------------------------------------------------------------------ */
/* 初始化：应用已保存的主题偏好；挂到全局给经典脚本使用                      */
/* ------------------------------------------------------------------ */

(function applyStoredTheme() {
  const pref = getThemePreference();
  if (pref !== 'auto') document.documentElement.dataset.theme = pref;
})();

const ArcadeUI = Object.freeze({
  isTypingTarget,
  shouldIgnoreHotkey,
  blurOnChange,
  initDrawer,
  initDialog,
  initDevMode,
  isDevMode,
  isDarkTheme,
  getThemePreference,
  setThemePreference,
  onThemeChange,
  readTokens,
  showToast,
  storageGet,
  storageSet,
  drawSparkline,
  installAudioUnlock,
});

globalThis.ArcadeUI = ArcadeUI;

export default ArcadeUI;
