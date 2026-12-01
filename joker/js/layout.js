(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const CARD_W = 68;
  const CARD_H = 96;
  const JOKER_W = 74;
  const JOKER_H = 100;
  const CONS_W = 56;
  const CONS_H = 68;

  const LANDSCAPE = {
    mode: 'landscape',
    W: 960,
    H: 540,
    SIDEBAR: { x: 0, y: 0, w: 224, h: 540 },
    JOKER_BAR: { x: 234, y: 6, w: 500, h: 128 },
    TOP_CONTROLS: {
      speed: { x: 744, y: 10, w: 78, h: 28 },
      audio: { x: 828, y: 10, w: 58, h: 28 },
      menu:  { x: 892, y: 10, w: 56, h: 28 }
    },
    CONSUMABLE_BAR: { x: 744, y: 42, w: 204, h: 92 },
    PLAYED_STAGE: { x: 244, y: 174, w: 696, h: 126 },
    HAND_AREA: { x: 244, y: 340, w: 586, h: 118 },
    DECK_RECT: { x: 856, y: 350, w: CARD_W, h: CARD_H },
    SHOP_PANEL: { x: 234, y: 144, w: 714, h: 384 },
    CASHOUT_PANEL: { x: 332, y: 164, w: 520, h: 332 },
    END_PANEL: { x: 312, y: 162, w: 560, h: 310 },
    HAND_TABLE_MODAL: { x: 160, y: 36, w: 640, h: 468 },
    PAUSE_MODAL: { x: 260, y: 24, w: 440, h: 492 },
    RUN_SETUP_MODAL: { x: 100, y: 34, w: 760, h: 472 },
    COLLECTION_MODAL: { x: 70, y: 28, w: 820, h: 484 },
    DECK_OVERLAY_MODAL: { x: 198, y: 108, w: 564, h: 324 }
  };

  const PORTRAIT = {
    mode: 'portrait',
    W: 540,
    H: 960,
    SIDEBAR: { x: 0, y: 0, w: 540, h: 155 },
    JOKER_BAR: { x: 8, y: 180, w: 524, h: 118 },
    TOP_CONTROLS: {
      speed: { x: 354, y: 6, w: 56, h: 28 },
      audio: { x: 414, y: 6, w: 56, h: 28 },
      menu:  { x: 474, y: 6, w: 58, h: 28 }
    },
    CONSUMABLE_BAR: { x: 8, y: 302, w: 374, h: 82 },
    PLAYED_STAGE: { x: 8, y: 390, w: 524, h: 146 },
    HAND_AREA: { x: 8, y: 586, w: 524, h: 162 },
    DECK_RECT: { x: 390, y: 302, w: 142, h: 82 },
    SHOP_PANEL: { x: 8, y: 390, w: 524, h: 554 },
    CASHOUT_PANEL: { x: 16, y: 416, w: 508, h: 356 },
    END_PANEL: { x: 16, y: 404, w: 508, h: 344 },
    HAND_TABLE_MODAL: { x: 14, y: 66, w: 512, h: 828 },
    PAUSE_MODAL: { x: 24, y: 104, w: 492, h: 652 },
    RUN_SETUP_MODAL: { x: 12, y: 32, w: 516, h: 896 },
    COLLECTION_MODAL: { x: 12, y: 28, w: 516, h: 904 },
    DECK_OVERLAY_MODAL: { x: 14, y: 44, w: 512, h: 872 }
  };

  let cur = LANDSCAPE;

  const PALETTE = {
    bgDeep: '#090d14',
    panelBg: '#19202b',
    panelBgAlt: '#222b38',
    panelInset: '#121822',
    bevelLight: '#4b5a72',
    bevelDark: '#0c1119',
    outline: '#090c12',
    paper: '#faf5eb',
    paperSelected: '#fff7d6',
    paperEdge: '#d4cab8',
    paperShadow: 'rgba(6, 10, 18, 0.5)',
    textMain: '#f8fafc',
    textSub: '#cbd5e1',
    textMuted: '#8b9ab0',
    gold: '#ffd166',
    goldDark: '#d99b26',
    chips: '#38bdf8',
    chipsBg: '#1d5bbf',
    chipsHi: '#7dd3fc',
    mult: '#fb7185',
    multBg: '#c92a42',
    multHi: '#fda4af',
    xmultBg: '#b91c1c',
    xmultHi: '#ff4d6d',
    green: '#4ade80',
    greenBg: '#15803d',
    amber: '#f59e0b',
    amberBg: '#c26d0a',
    purple: '#a855f7',
    purpleBg: '#6d28d9',
    danger: '#ef4444',
    dangerBg: '#b91c1c',
    suitsFour: {
      H: '#e63946',
      D: '#f97316',
      S: '#1e293b',
      C: '#0f9f6e'
    },
    suitsClassic: {
      H: '#dc2626',
      D: '#dc2626',
      S: '#1e293b',
      C: '#1e293b'
    }
  };

  function isPortrait() {
    return cur.mode === 'portrait';
  }

  function getOrientation() {
    return cur.mode;
  }

  function syncExportedMetrics() {
    const L = PJ.LAYOUT;
    if (!L) return;
    L.W = cur.W;
    L.H = cur.H;
    L.SIDEBAR = cur.SIDEBAR;
    L.JOKER_BAR = cur.JOKER_BAR;
    L.CONSUMABLE_BAR = cur.CONSUMABLE_BAR;
    L.TOP_CONTROLS = cur.TOP_CONTROLS;
    L.PLAYED_STAGE = cur.PLAYED_STAGE;
    L.HAND_AREA = cur.HAND_AREA;
    L.DECK_RECT = cur.DECK_RECT;
    L.SHOP_PANEL = cur.SHOP_PANEL;
    L.CASHOUT_PANEL = cur.CASHOUT_PANEL;
    L.END_PANEL = cur.END_PANEL;
    L.HAND_TABLE_MODAL = cur.HAND_TABLE_MODAL;
    L.PAUSE_MODAL = cur.PAUSE_MODAL;
    L.RUN_SETUP_MODAL = cur.RUN_SETUP_MODAL;
    L.COLLECTION_MODAL = cur.COLLECTION_MODAL;
    L.DECK_OVERLAY_MODAL = cur.DECK_OVERLAY_MODAL;
  }

  function setOrientation(mode) {
    const next = mode === 'portrait' ? PORTRAIT : LANDSCAPE;
    if (cur === next) return false;
    cur = next;
    syncExportedMetrics();
    return true;
  }

  function jokerSlotPos(index, totalCount) {
    const n = Math.max(5, totalCount || 5);
    const JB = cur.JOKER_BAR;
    const y = isPortrait() ? JB.y + 16 : JB.y + 22;
    let x;
    if (n <= 5) {
      const step = isPortrait() ? 100 : 92;
      const totalW = JOKER_W + step * 4;
      const startX = isPortrait() ? JB.x + Math.round((JB.w - totalW) / 2) : JB.x + 29;
      x = startX + index * step;
    } else {
      const pad = isPortrait() ? 10 : 14;
      const innerW = JB.w - pad * 2;
      const step = (innerW - JOKER_W) / (n - 1);
      x = Math.round(JB.x + pad + index * step);
    }
    return {
      x,
      y,
      w: JOKER_W,
      h: JOKER_H,
      cx: x + JOKER_W / 2,
      cy: y + JOKER_H / 2
    };
  }

  function jokerActionBarRect(index, totalCount) {
    const JB = cur.JOKER_BAR;
    const slot = jokerSlotPos(index, totalCount);
    const w = isPortrait() ? 160 : 152;
    const h = isPortrait() ? 36 : 34;
    const x = Math.max(JB.x + 4, Math.min(JB.x + JB.w - w - 4, Math.round(slot.cx - w / 2)));
    const y = JB.y + JB.h + 2;
    return { x, y, w, h, pointerX: slot.cx };
  }

  function consumableSlotPos(index, maxSlots) {
    const CB = cur.CONSUMABLE_BAR;
    const n = Math.max(2, maxSlots || 2);
    const y = isPortrait() ? CB.y + 12 : CB.y + 19;
    let x;
    if (isPortrait()) {
      if (n <= 5) {
        const step = n <= 2 ? 78 : n === 3 ? 74 : n === 4 ? 72 : 68;
        const totalW = CONS_W + step * (n - 1);
        const startX = CB.x + Math.round((CB.w - totalW) / 2);
        x = startX + index * step;
      } else {
        const innerW = CB.w - 16;
        const step = (innerW - CONS_W) / (n - 1);
        x = Math.round(CB.x + 8 + index * step);
      }
    } else if (n <= 3) {
      const step = n <= 2 ? 74 : 62;
      const totalW = CONS_W + step * (n - 1);
      const startX = CB.x + Math.round((CB.w - totalW) / 2);
      x = startX + index * step;
    } else {
      const innerW = CB.w - 16;
      const step = (innerW - CONS_W) / (n - 1);
      x = Math.round(CB.x + 8 + index * step);
    }
    return {
      x,
      y,
      w: CONS_W,
      h: CONS_H,
      cx: x + CONS_W / 2,
      cy: y + CONS_H / 2
    };
  }

  function consumableActionBarRect(index, maxSlots) {
    const CB = cur.CONSUMABLE_BAR;
    const slot = consumableSlotPos(index, maxSlots);
    const w = isPortrait() ? 156 : 148;
    const h = isPortrait() ? 36 : 34;
    const x = Math.max(CB.x, Math.min(cur.W - w - 8, Math.round(slot.cx - w / 2)));
    const y = CB.y + CB.h + 2;
    return { x, y, w, h, pointerX: slot.cx };
  }

  function handCardLayout(index, total, selected, opts) {
    const HA = cur.HAND_AREA;
    const n = Math.max(1, total);
    const maxStep = 72;
    const step = n > 1 ? Math.min(maxStep, (HA.w - 16 - CARD_W) / (n - 1)) : 0;
    const totalW = CARD_W + step * (n - 1);
    const startX = HA.x + (HA.w - totalW) / 2;
    const norm = n > 1 ? (index / (n - 1)) * 2 - 1 : 0;
    const arcY = Math.round(norm * norm * (selected ? 4 : 8));
    const tx = Math.round(startX + index * step);
    const baseY = isPortrait()
      ? ((opts && opts.packCompact) ? (selected ? 718 : 744) : (selected ? 598 : 626))
      : (selected ? 326 : 352);
    const ty = baseY + arcY;
    const rot = selected ? norm * 0.025 : norm * 0.055;
    return {
      tx,
      ty,
      rot,
      cx: tx + CARD_W / 2,
      cy: ty + CARD_H / 2
    };
  }

  function playedCardLayout(index, total) {
    const PS = cur.PLAYED_STAGE;
    const n = Math.max(1, total);
    const step = isPortrait() ? 80 : 84;
    const totalW = CARD_W + step * (n - 1);
    const startX = PS.x + (PS.w - totalW) / 2;
    const tx = Math.round(startX + index * step);
    const ty = PS.y + (isPortrait() ? 24 : 15);
    return {
      tx,
      ty,
      rot: 0,
      cx: tx + CARD_W / 2,
      cy: ty + CARD_H / 2
    };
  }

  function deckPos() {
    const DR = cur.DECK_RECT;
    return {
      x: DR.x,
      y: DR.y,
      w: DR.w,
      h: DR.h,
      cx: DR.x + DR.w / 2,
      cy: DR.y + DR.h / 2
    };
  }

  function sidebarRects() {
    if (isPortrait()) {
      return {
        topBar:    { x: 8,   y: 6,   w: 210, h: 28 },
        handBtn:   { x: 224, y: 6,   w: 56,  h: 28 },
        deckBtn:   { x: 284, y: 6,   w: 66,  h: 28 },
        blindBox:  { x: 8,   y: 38,  w: 260, h: 70 },
        progress:  { x: 14,  y: 88,  w: 248, h: 14 },
        scoreBox:  { x: 274, y: 38,  w: 258, h: 70 },
        chipsBox:  { x: 282, y: 64,  w: 108, h: 38, cx: 336, cy: 83 },
        multBox:   { x: 416, y: 64,  w: 108, h: 38, cx: 470, cy: 83 },
        handsBox:  { x: 8,   y: 112, w: 126, h: 40, cx: 71,  cy: 132 },
        discardBox:{ x: 140, y: 112, w: 126, h: 40, cx: 203, cy: 132 },
        moneyBox:  { x: 272, y: 112, w: 260, h: 40, cx: 402, cy: 132 },
        infoBox:   { x: 8,   y: 157, w: 524, h: 20 }
      };
    }
    return {
      blindBox:  { x: 12, y: 38, w: 200, h: 112 },
      progress:  { x: 20, y: 124, w: 184, h: 16 },
      scoreBox:  { x: 12, y: 158, w: 200, h: 126 },
      chipsBox:  { x: 20, y: 194, w: 80, h: 46, cx: 60, cy: 217 },
      multBox:   { x: 124, y: 194, w: 80, h: 46, cx: 164, cy: 217 },
      handsBox:  { x: 12, y: 292, w: 96, h: 64, cx: 60, cy: 324 },
      discardBox:{ x: 116, y: 292, w: 96, h: 64, cx: 164, cy: 324 },
      moneyBox:  { x: 12, y: 364, w: 200, h: 52, cx: 112, cy: 390 },
      infoBox:   { x: 12, y: 424, w: 200, h: 58 },
      handBtn:   { x: 12, y: 490, w: 200, h: 38 }
    };
  }

  function playButtons() {
    if (isPortrait()) {
      return {
        sortRank: { x: 12,  y: 760, w: 166, h: 44 },
        sortSuit: { x: 187, y: 760, w: 166, h: 44 },
        clearSel: { x: 362, y: 760, w: 166, h: 44 },
        play:     { x: 12,  y: 816, w: 252, h: 68 },
        discard:  { x: 276, y: 816, w: 252, h: 68 }
      };
    }
    return {
      play:    { x: 282, y: 482, w: 146, h: 44 },
      sortRank:{ x: 440, y: 485, w: 92, h: 38 },
      sortSuit:{ x: 540, y: 485, w: 92, h: 38 },
      discard: { x: 644, y: 482, w: 146, h: 44 }
    };
  }

  function blindCardRect(index) {
    if (isPortrait()) {
      const x = 12;
      const w = 516;
      const h = 148;
      const y = 428 + index * 160;
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }
    const w = 216;
    const h = 320;
    const step = 236;
    const x = 248 + index * step;
    const y = 186;
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  }

  // 2-Row Balatro Shop geometry (Landscape: horizontal row; Portrait: 2x2 top grid)
  function shopItemRect(index, total) {
    const SP = cur.SHOP_PANEL;
    const n = Math.max(2, total || 2);
    if (isPortrait()) {
      const cols = 2;
      const gapX = 10;
      const gapY = 8;
      const innerX = SP.x + 10;
      const innerW = SP.w - 20;
      const w = Math.floor((innerW - gapX) / cols);
      const twoRows = n > 2;
      const h = twoRows ? 132 : 152;
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = innerX + col * (w + gapX);
      const y = SP.y + 44 + row * (h + gapY);
      return {
        x,
        y,
        w,
        h,
        cx: x + w / 2,
        cy: y + h / 2,
        cardX: x + 8,
        cardY: y + 8,
        cardCx: x + 8 + 31,
        cardCy: y + 8 + 42
      };
    }
    const gap = 12;
    const innerX = SP.x + 12;
    const innerW = SP.w - 24;
    const w = Math.floor((innerW - gap * (n - 1)) / n);
    const h = 152;
    const x = innerX + index * (w + gap);
    const y = SP.y + 44;
    return {
      x,
      y,
      w,
      h,
      cx: x + w / 2,
      cy: y + h / 2,
      cardX: x + 10,
      cardY: y + 10,
      cardCx: x + 10 + JOKER_W / 2,
      cardCy: y + 10 + JOKER_H / 2
    };
  }

  function shopControlsRects() {
    const SP = cur.SHOP_PANEL;
    if (isPortrait()) {
      return {
        reroll:    { x: SP.x + 10,  y: SP.y + 476, w: 174, h: 48 },
        nextRound: { x: SP.x + 194, y: SP.y + 476, w: 320, h: 48 },
        tagsStrip: { x: SP.x + 10,  y: SP.y + 528, w: 504, h: 20 }
      };
    }
    const x = SP.x + 12;
    const y = SP.y + 206;
    return {
      reroll:    { x, y, w: 158, h: 48 },
      nextRound: { x, y: y + 58, w: 158, h: 58 },
      tagsStrip: { x, y: y + 124, w: 158, h: 36 }
    };
  }

  function shopVoucherRect() {
    const SP = cur.SHOP_PANEL;
    if (isPortrait()) {
      const x = SP.x + 10;
      const y = SP.y + 324;
      const w = 162;
      const h = 144;
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }
    const x = SP.x + 182;
    const y = SP.y + 206;
    const w = 156;
    const h = 164;
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  }

  function shopPackRect(index) {
    const SP = cur.SHOP_PANEL;
    if (isPortrait()) {
      const w = 162;
      const h = 144;
      const gap = 9;
      const x = SP.x + 10 + (index + 1) * (w + gap);
      const y = SP.y + 324;
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }
    const w = 170;
    const h = 164;
    const gap = 12;
    const x = SP.x + 350 + index * (w + gap);
    const y = SP.y + 206;
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  }

  // Backward-compatible aliases
  function shopJokerRect(index) {
    return shopItemRect(index, 2);
  }
  function shopPlanetRect() {
    return shopPackRect(0);
  }

  // Pack Opening option cards
  function packOptionRect(index, total) {
    const n = Math.max(1, total || 3);
    if (isPortrait()) {
      if (n <= 3) {
        const w = 160;
        const h = 156;
        const gap = 12;
        const totalW = w * n + gap * (n - 1);
        const startX = Math.round((cur.W - totalW) / 2);
        const x = startX + index * (w + gap);
        const y = 432;
        return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
      }
      // 4-5 choices: 3 on top row + remaining centered on second row
      const w = 160;
      const h = 122;
      const gapX = 12;
      const gapY = 8;
      const row = index < 3 ? 0 : 1;
      const col = row === 0 ? index : index - 3;
      const rowCount = row === 0 ? 3 : n - 3;
      const rowW = w * rowCount + gapX * (rowCount - 1);
      const startX = Math.round((cur.W - rowW) / 2);
      const x = startX + col * (w + gapX);
      const y = 424 + row * (h + gapY);
      return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
    }
    const w = n >= 5 ? 124 : 140;
    const h = 158;
    const gap = n >= 5 ? 12 : 20;
    const totalW = w * n + gap * (n - 1);
    const startX = cur.SIDEBAR.w + Math.round((cur.W - cur.SIDEBAR.w - totalW) / 2);
    const x = startX + index * (w + gap);
    const y = 174;
    return {
      x,
      y,
      w,
      h,
      cx: x + w / 2,
      cy: y + h / 2
    };
  }

  function titleButtons(hasSave) {
    if (isPortrait()) {
      if (hasSave) {
        return {
          resume: { x: 60, y: 540, w: 420, h: 68 },
          newRun: { x: 60, y: 656, w: 420, h: 58 }
        };
      }
      return {
        start: { x: 60, y: 576, w: 420, h: 68 }
      };
    }
    if (hasSave) {
      return {
        resume: { x: Math.round(cur.W / 2 - 210), y: 374, w: 236, h: 60 },
        newRun: { x: Math.round(cur.W / 2 + 42),  y: 374, w: 168, h: 60 }
      };
    }
    return {
      start: { x: Math.round(cur.W / 2 - 110), y: 382, w: 220, h: 54 }
    };
  }

  function tableCenter() {
    if (isPortrait()) {
      return {
        x: cur.W / 2,
        y: cur.PLAYED_STAGE.y + cur.PLAYED_STAGE.h / 2
      };
    }
    return {
      x: cur.SIDEBAR.w + (cur.W - cur.SIDEBAR.w) / 2,
      y: 268
    };
  }

  function moneyAnchor() {
    const r = sidebarRects().moneyBox;
    return { x: r.cx, y: r.cy };
  }

  function chipsBoxAnchor() {
    const r = sidebarRects().chipsBox;
    return { x: r.cx, y: r.cy };
  }

  function multBoxAnchor() {
    const r = sidebarRects().multBox;
    return { x: r.cx, y: r.cy };
  }

  PJ.PALETTE = PALETTE;
  PJ.LAYOUT = {
    W: cur.W,
    H: cur.H,
    CARD_W,
    CARD_H,
    JOKER_W,
    JOKER_H,
    CONS_W,
    CONS_H,
    SIDEBAR: cur.SIDEBAR,
    JOKER_BAR: cur.JOKER_BAR,
    CONSUMABLE_BAR: cur.CONSUMABLE_BAR,
    TOP_CONTROLS: cur.TOP_CONTROLS,
    PLAYED_STAGE: cur.PLAYED_STAGE,
    HAND_AREA: cur.HAND_AREA,
    DECK_RECT: cur.DECK_RECT,
    SHOP_PANEL: cur.SHOP_PANEL,
    CASHOUT_PANEL: cur.CASHOUT_PANEL,
    END_PANEL: cur.END_PANEL,
    HAND_TABLE_MODAL: cur.HAND_TABLE_MODAL,
    PAUSE_MODAL: cur.PAUSE_MODAL,
    RUN_SETUP_MODAL: cur.RUN_SETUP_MODAL,
    COLLECTION_MODAL: cur.COLLECTION_MODAL,
    DECK_OVERLAY_MODAL: cur.DECK_OVERLAY_MODAL,
    isPortrait,
    getOrientation,
    setOrientation,
    jokerSlotPos,
    jokerActionBarRect,
    consumableSlotPos,
    consumableActionBarRect,
    handCardLayout,
    playedCardLayout,
    deckPos,
    sidebarRects,
    playButtons,
    blindCardRect,
    shopItemRect,
    shopControlsRects,
    shopVoucherRect,
    shopPackRect,
    shopJokerRect,
    shopPlanetRect,
    packOptionRect,
    titleButtons,
    tableCenter,
    moneyAnchor,
    chipsBoxAnchor,
    multBoxAnchor
  };
})();
