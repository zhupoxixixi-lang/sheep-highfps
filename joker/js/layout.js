(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const W = 960;
  const H = 540;
  const CARD_W = 68;
  const CARD_H = 96;
  const JOKER_W = 74;
  const JOKER_H = 100;
  const CONS_W = 56;
  const CONS_H = 68;

  const SIDEBAR = { x: 0, y: 0, w: 224, h: H };
  const JOKER_BAR = { x: 234, y: 6, w: 500, h: 128 };
  const TOP_CONTROLS = {
    speed: { x: 744, y: 10, w: 78, h: 28 },
    audio: { x: 828, y: 10, w: 58, h: 28 },
    menu:  { x: 892, y: 10, w: 56, h: 28 }
  };
  const CONSUMABLE_BAR = { x: 744, y: 42, w: 204, h: 92 };

  const PLAYED_STAGE = { x: 244, y: 174, w: 696, h: 126 };
  const HAND_AREA = { x: 244, y: 340, w: 586, h: 118 };
  const DECK_RECT = { x: 856, y: 350, w: CARD_W, h: CARD_H };
  const SHOP_PANEL = { x: 234, y: 144, w: 714, h: 384 };
  const CASHOUT_PANEL = { x: 332, y: 164, w: 520, h: 332 };
  const END_PANEL = { x: 312, y: 162, w: 560, h: 310 };
  const HAND_TABLE_MODAL = { x: 160, y: 36, w: 640, h: 468 };
  const PAUSE_MODAL = { x: 260, y: 24, w: 440, h: 492 };
  const RUN_SETUP_MODAL = { x: 100, y: 34, w: 760, h: 472 };
  const COLLECTION_MODAL = { x: 70, y: 28, w: 820, h: 484 };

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

  function jokerSlotPos(index, totalCount) {
    const n = Math.max(5, totalCount || 5);
    const y = JOKER_BAR.y + 22;
    let x;
    if (n <= 5) {
      const startX = JOKER_BAR.x + 29;
      x = startX + index * 92;
    } else {
      const innerW = JOKER_BAR.w - 28;
      const step = (innerW - JOKER_W) / (n - 1);
      x = Math.round(JOKER_BAR.x + 14 + index * step);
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
    const slot = jokerSlotPos(index, totalCount);
    const w = 152;
    const h = 34;
    const x = Math.max(JOKER_BAR.x + 4, Math.min(JOKER_BAR.x + JOKER_BAR.w - w - 4, Math.round(slot.cx - w / 2)));
    const y = JOKER_BAR.y + JOKER_BAR.h + 2;
    return { x, y, w, h, pointerX: slot.cx };
  }

  function consumableSlotPos(index, maxSlots) {
    const n = Math.max(2, maxSlots || 2);
    const y = CONSUMABLE_BAR.y + 19;
    let x;
    if (n <= 3) {
      const step = n <= 2 ? 74 : 62;
      const totalW = CONS_W + step * (n - 1);
      const startX = CONSUMABLE_BAR.x + Math.round((CONSUMABLE_BAR.w - totalW) / 2);
      x = startX + index * step;
    } else {
      const innerW = CONSUMABLE_BAR.w - 16;
      const step = (innerW - CONS_W) / (n - 1);
      x = Math.round(CONSUMABLE_BAR.x + 8 + index * step);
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
    const slot = consumableSlotPos(index, maxSlots);
    const w = 148;
    const h = 34;
    const x = Math.max(CONSUMABLE_BAR.x, Math.min(W - w - 8, Math.round(slot.cx - w / 2)));
    const y = CONSUMABLE_BAR.y + CONSUMABLE_BAR.h + 2;
    return { x, y, w, h, pointerX: slot.cx };
  }

  function handCardLayout(index, total, selected) {
    const n = Math.max(1, total);
    const maxStep = 72;
    const step = n > 1 ? Math.min(maxStep, (HAND_AREA.w - 16 - CARD_W) / (n - 1)) : 0;
    const totalW = CARD_W + step * (n - 1);
    const startX = HAND_AREA.x + (HAND_AREA.w - totalW) / 2;
    const norm = n > 1 ? (index / (n - 1)) * 2 - 1 : 0;
    const arcY = Math.round(norm * norm * (selected ? 4 : 8));
    const tx = Math.round(startX + index * step);
    const ty = (selected ? 326 : 352) + arcY;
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
    const n = Math.max(1, total);
    const step = 84;
    const totalW = CARD_W + step * (n - 1);
    const startX = PLAYED_STAGE.x + (PLAYED_STAGE.w - totalW) / 2;
    const tx = Math.round(startX + index * step);
    const ty = PLAYED_STAGE.y + 15;
    return {
      tx,
      ty,
      rot: 0,
      cx: tx + CARD_W / 2,
      cy: ty + CARD_H / 2
    };
  }

  function deckPos() {
    return {
      x: DECK_RECT.x,
      y: DECK_RECT.y,
      w: DECK_RECT.w,
      h: DECK_RECT.h,
      cx: DECK_RECT.x + DECK_RECT.w / 2,
      cy: DECK_RECT.y + DECK_RECT.h / 2
    };
  }

  function sidebarRects() {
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
    return {
      play:    { x: 282, y: 482, w: 146, h: 44 },
      sortRank:{ x: 440, y: 485, w: 92, h: 38 },
      sortSuit:{ x: 540, y: 485, w: 92, h: 38 },
      discard: { x: 644, y: 482, w: 146, h: 44 }
    };
  }

  function blindCardRect(index) {
    const w = 216;
    const h = 320;
    const step = 236;
    const x = 248 + index * step;
    const y = 186;
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  }

  // 2-Row Balatro Shop geometry
  function shopItemRect(index, total) {
    const n = Math.max(2, total || 2);
    const gap = 12;
    const innerX = SHOP_PANEL.x + 12;
    const innerW = SHOP_PANEL.w - 24;
    const w = Math.floor((innerW - gap * (n - 1)) / n);
    const h = 152;
    const x = innerX + index * (w + gap);
    const y = SHOP_PANEL.y + 44;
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
    const x = SHOP_PANEL.x + 12;
    const y = SHOP_PANEL.y + 206;
    return {
      reroll:    { x, y, w: 158, h: 48 },
      nextRound: { x, y: y + 58, w: 158, h: 58 },
      tagsStrip: { x, y: y + 124, w: 158, h: 36 }
    };
  }

  function shopVoucherRect() {
    const x = SHOP_PANEL.x + 182;
    const y = SHOP_PANEL.y + 206;
    const w = 156;
    const h = 164;
    return { x, y, w, h, cx: x + w / 2, cy: y + h / 2 };
  }

  function shopPackRect(index) {
    const w = 170;
    const h = 164;
    const gap = 12;
    const x = SHOP_PANEL.x + 350 + index * (w + gap);
    const y = SHOP_PANEL.y + 206;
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
    const w = n >= 5 ? 124 : 140;
    const h = 158;
    const gap = n >= 5 ? 12 : 20;
    const totalW = w * n + gap * (n - 1);
    const startX = SIDEBAR.w + Math.round((W - SIDEBAR.w - totalW) / 2);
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
    if (hasSave) {
      return {
        resume: { x: Math.round(W / 2 - 210), y: 374, w: 236, h: 60 },
        newRun: { x: Math.round(W / 2 + 42),  y: 374, w: 168, h: 60 }
      };
    }
    return {
      start: { x: Math.round(W / 2 - 110), y: 382, w: 220, h: 54 }
    };
  }

  function tableCenter() {
    return {
      x: SIDEBAR.w + (W - SIDEBAR.w) / 2,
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
    W,
    H,
    CARD_W,
    CARD_H,
    JOKER_W,
    JOKER_H,
    CONS_W,
    CONS_H,
    SIDEBAR,
    JOKER_BAR,
    CONSUMABLE_BAR,
    TOP_CONTROLS,
    PLAYED_STAGE,
    HAND_AREA,
    DECK_RECT,
    SHOP_PANEL,
    CASHOUT_PANEL,
    END_PANEL,
    HAND_TABLE_MODAL,
    PAUSE_MODAL,
    RUN_SETUP_MODAL,
    COLLECTION_MODAL,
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
