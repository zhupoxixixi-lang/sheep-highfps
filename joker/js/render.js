(function () {
  const PJ = (globalThis.PJ = globalThis.PJ || {});

  const FONT_STACK = '"Microsoft YaHei","微软雅黑","PingFang SC","Hiragino Sans GB","Noto Sans SC",sans-serif';

  function formatNum(n) {
    if (n === null || n === undefined) return '0';
    const num = Number(n);
    if (!Number.isFinite(num)) return String(n);
    if (Math.abs(num) >= 10000000) {
      return (num / 1000000).toFixed(1) + 'M';
    }
    if (Number.isInteger(num)) {
      return num.toLocaleString('en-US');
    }
    return num.toFixed(1);
  }

  function createRenderer() {
    const L = PJ.LAYOUT;
    const P = PJ.PALETTE;
    const W = L.W;
    const H = L.H;
    let ctx = null;
    if (PJ.FX) PJ.FX.load();

    const ui = {
      hits: [],
      mx: -1,
      my: -1,
      mouseDown: false,
      cursor: 'default'
    };

    function text(str, x, y, opts) {
      const o = opts || {};
      const size = o.size || 14;
      const color = o.color || P.textMain;
      const align = o.align || 'left';
      const baseline = o.baseline || 'top';
      ctx.font = (o.bold ? 'bold ' : '') + size + 'px ' + FONT_STACK;
      ctx.textBaseline = baseline;
      ctx.textAlign = align;
      const ix = Math.round(x);
      const iy = Math.round(y);
      if (o.shadow !== false) {
        ctx.fillStyle = o.shadowColor || '#070a10';
        const sOff = o.shadowOffset || 1;
        ctx.fillText(str, ix + sOff, iy + sOff);
      }
      ctx.fillStyle = color;
      ctx.fillText(str, ix, iy);
    }

    function fitFontSize(str, maxWidth, baseSize, minSize, bold) {
      let sz = baseSize;
      while (sz > minSize) {
        ctx.font = (bold ? 'bold ' : '') + sz + 'px ' + FONT_STACK;
        if (ctx.measureText(str).width <= maxWidth) break;
        sz--;
      }
      return sz;
    }

    function wrapText(str, maxWidth, size, bold) {
      ctx.font = (bold ? 'bold ' : '') + size + 'px ' + FONT_STACK;
      const out = [];
      const rawLines = String(str || '').split('\n');
      for (let li = 0; li < rawLines.length; li++) {
        const line = rawLines[li];
        let cur = '';
        for (let i = 0; i < line.length; i++) {
          const next = cur + line[i];
          if (cur.length > 0 && ctx.measureText(next).width > maxWidth) {
            out.push(cur);
            cur = line[i];
          } else {
            cur = next;
          }
        }
        if (cur) out.push(cur);
      }
      return out;
    }

    // 3D Pixel Bevel Panel with crisp 2px cut-corners & subtle drop shadow
    function drawPanel(x, y, w, h, opts) {
      const o = opts || {};
      const ix = Math.round(x);
      const iy = Math.round(y);
      const iw = Math.round(w);
      const ih = Math.round(h);
      const bg = o.bg || P.panelBg;
      const border = o.border || P.bevelLight;
      const hi = o.hi || 'rgba(255, 255, 255, 0.12)';
      const lo = o.lo || 'rgba(0, 0, 0, 0.34)';

      if (o.shadow !== false) {
        ctx.fillStyle = 'rgba(4, 7, 14, 0.5)';
        ctx.fillRect(ix + 2, iy + 4, iw, ih);
      }

      // Main fill with 1px pixel cut corners
      ctx.fillStyle = bg;
      ctx.fillRect(ix + 1, iy, iw - 2, ih);
      ctx.fillRect(ix, iy + 1, iw, ih - 2);

      // Inner bevel highlights
      if (o.bevel !== false && iw > 8 && ih > 8) {
        ctx.fillStyle = hi;
        ctx.fillRect(ix + 2, iy + 2, iw - 4, 2);
        ctx.fillRect(ix + 2, iy + 2, 2, ih - 4);
        ctx.fillStyle = lo;
        ctx.fillRect(ix + 2, iy + ih - 4, iw - 4, 2);
        ctx.fillRect(ix + iw - 4, iy + 2, 2, ih - 4);
      }

      // Outer border
      if (border) {
        const bw = o.borderWidth || 2;
        ctx.fillStyle = border;
        ctx.fillRect(ix + 1, iy, iw - 2, bw);
        ctx.fillRect(ix + 1, iy + ih - bw, iw - 2, bw);
        ctx.fillRect(ix, iy + 1, bw, ih - 2);
        ctx.fillRect(ix + iw - bw, iy + 1, bw, ih - 2);
      }
    }

    function drawBox(x, y, w, h, bg, border) {
      drawPanel(x, y, w, h, { bg, border, bevel: false, shadow: false, borderWidth: 1 });
    }

    function isHoveredRect(x, y, w, h) {
      return ui.mx >= x && ui.mx < x + w && ui.my >= y && ui.my < y + h;
    }

    function addHit(x, y, w, h, onClick, enabled, tooltip) {
      ui.hits.push({
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(w),
        h: Math.round(h),
        onClick,
        enabled: enabled !== false,
        tooltip: tooltip || null
      });
    }

    function button(x, y, w, h, label, opts, game) {
      const o = opts || {};
      const enabled = o.enabled !== false;
      const modalOpen = game && (game.showMenu || game.showHandTable || game.showDeckOverlay);
      const allowHover = o.inModal || !modalOpen;
      const hov = enabled && allowHover && isHoveredRect(x, y, w, h);
      const keyPulsed = !!(game && o.pulseKey && game.keyPulse && game.keyPulse[o.pulseKey] > 0);
      const pressed = enabled && ((hov && ui.mouseDown) || keyPulsed);
      const active = !!o.active;

      const bg = !enabled
        ? '#262c37'
        : pressed
        ? o.pressBg || o.bg || '#2b3442'
        : hov
        ? o.hoverBg || o.bg || '#475569'
        : active
        ? o.activeBg || '#2563eb'
        : o.bg || '#334155';

      const border = !enabled
        ? '#3f4756'
        : hov || active || pressed
        ? o.hoverBorder || P.gold
        : o.border || '#0d1320';

      const fg = !enabled ? '#64748b' : o.color || P.textMain;
      const dy = pressed ? 2 : hov ? -1 : 0;

      // Ground shadow
      ctx.fillStyle = 'rgba(4, 7, 14, 0.65)';
      ctx.fillRect(Math.round(x) + 1, Math.round(y) + 3, Math.round(w), Math.round(h));

      drawPanel(x, y + dy, w, h, {
        bg,
        border,
        shadow: false,
        hi: enabled ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.04)',
        lo: 'rgba(0,0,0,0.38)'
      });

      const sz = o.size || 14;
      const textY = y + dy + Math.round(h / 2);
      text(label, x + w / 2, textY, {
        size: sz,
        color: fg,
        align: 'center',
        baseline: 'middle',
        bold: o.bold !== false
      });

      if (o.hotkey && enabled) {
        text(o.hotkey, x + w - 9, y + dy + 6, {
          size: 10,
          color: 'rgba(248, 250, 252, 0.58)',
          align: 'right',
          shadow: false
        });
      }

      addHit(x, y, w, h, o.onClick, enabled, o.tooltip);
    }

    function drawTopControls(game) {
      const TC = L.TOP_CONTROLS;
      const speedLabel = '速度 x' + game.speed;
      button(TC.speed.x, TC.speed.y, TC.speed.w, TC.speed.h, speedLabel, {
        bg: game.speed > 1 ? '#c26d0a' : '#2a3444',
        hoverBg: '#ea8c14',
        size: 12,
        pulseKey: 'speed',
        onClick: () => game.api.cycleSpeed(),
        tooltip: {
          title: '游戏加速 (快捷键 F)',
          lines: ['点击循环切换 x1 / x2 / x4 / x8', '计分动画期间按 Space 立即跳过']
        }
      }, game);

      const muted = PJ.AUDIO.isMuted();
      button(TC.audio.x, TC.audio.y, TC.audio.w, TC.audio.h, muted ? '静音' : '音效', {
        bg: muted ? '#3f4756' : '#1d5bbf',
        hoverBg: muted ? '#566074' : '#2563eb',
        size: 12,
        pulseKey: 'audio',
        onClick: () => PJ.AUDIO.toggleMute(),
        tooltip: {
          title: '音效开关 (快捷键 M)',
          lines: [muted ? '当前已静音，点击开启' : '当前开启复古像素音效']
        }
      }, game);

      if (game.state !== 'title') {
        button(TC.menu.x, TC.menu.y, TC.menu.w, TC.menu.h, '菜单', {
          bg: game.showMenu ? P.gold : '#2a3444',
          hoverBg: game.showMenu ? '#fde68a' : '#404e64',
          color: game.showMenu ? '#0f172a' : P.textMain,
          size: 12,
          pulseKey: 'menu',
          onClick: () => game.api.toggleMenu(),
          tooltip: {
            title: '游戏菜单与视觉设置 (Esc)',
            lines: ['暂停 · 重开 · 动效/CRT/花色设置']
          }
        }, game);
      }
    }

    function drawSidebar(game) {
      const R = L.sidebarRects();
      const info = game.api.getBlindInfo(game.blindIdx);
      const bumps = game.vfx ? game.vfx.bumps : {};
      const reduced = !!(game.settings && game.settings.reducedMotion);

      // Sidebar main dock (framed on all edges so 16:10 / ultrawide viewports look intentional)
      ctx.fillStyle = '#121822';
      ctx.fillRect(0, 0, L.SIDEBAR.w, H);
      ctx.fillStyle = '#1c2432';
      ctx.fillRect(2, 2, L.SIDEBAR.w - 5, H - 4);
      // Outer metallic trim border
      ctx.fillStyle = '#3b4a62';
      ctx.fillRect(0, 0, L.SIDEBAR.w - 1, 2);
      ctx.fillRect(0, H - 2, L.SIDEBAR.w - 1, 2);
      ctx.fillRect(0, 0, 2, H);
      ctx.fillRect(L.SIDEBAR.w - 3, 0, 2, H);
      ctx.fillStyle = '#070a10';
      ctx.fillRect(L.SIDEBAR.w - 1, 0, 1, H);

      // Ante header + 3-blind progress dots
      const anteText = 'Ante ' + game.ante + (game.endless ? ' (无尽)' : ' / 8');
      text(anteText, 14, 12, { size: 15, color: P.gold, bold: true });
      for (let b = 0; b < 3; b++) {
        const dx = 162 + b * 16;
        const dy = 16;
        const col = b < game.blindIdx ? P.green : b === game.blindIdx ? (b === 2 ? P.danger : P.gold) : '#334155';
        ctx.fillStyle = '#090c12';
        ctx.fillRect(dx - 1, dy - 1, 10, 10);
        ctx.fillStyle = col;
        ctx.fillRect(dx, dy, 8, 8);
      }

      // Blind info box + progress bar
      drawPanel(R.blindBox.x, R.blindBox.y, R.blindBox.w, R.blindBox.h, {
        bg: info.boss ? '#26141d' : P.panelBgAlt,
        border: info.boss ? '#e63946' : '#475569'
      });
      PJ.ART.drawBlindToken(ctx, info.kind, R.blindBox.x + 10, R.blindBox.y + 10, 2);
      const blindTitleSize = fitFontSize(info.name, 136, 15, 11, true);
      text(info.name, R.blindBox.x + 48, R.blindBox.y + 10, {
        size: blindTitleSize,
        color: info.boss ? '#ff758f' : '#93c5fd',
        bold: true
      });
      text('奖励 $' + info.reward, R.blindBox.x + 48, R.blindBox.y + 30, {
        size: 12,
        color: P.gold
      });

      const targetStr = formatNum(game.targetScore);
      const scoreStr = formatNum(game.displayRoundScore);
      text('目标', R.blindBox.x + 12, R.blindBox.y + 49, { size: 12, color: P.textSub });
      text(targetStr, R.blindBox.x + R.blindBox.w - 12, R.blindBox.y + 47, {
        size: fitFontSize(targetStr, 130, 15, 11, true),
        color: P.textMain,
        align: 'right',
        bold: true
      });

      text('得分', R.blindBox.x + 12, R.blindBox.y + 68, { size: 12, color: P.textSub });
      const reached = game.displayRoundScore >= game.targetScore && game.targetScore > 0;
      text(scoreStr, R.blindBox.x + R.blindBox.w - 12, R.blindBox.y + 65, {
        size: fitFontSize(scoreStr, 130, 17, 12, true),
        color: reached ? P.green : P.gold,
        align: 'right',
        bold: true
      });

      // Target progress bar
      const pb = R.progress;
      const pct = game.targetScore > 0 ? Math.min(1, game.displayRoundScore / game.targetScore) : 0;
      drawBox(pb.x, pb.y, pb.w, pb.h, '#0c1119', '#334155');
      const fillW = Math.round((pb.w - 4) * pct);
      if (fillW > 0) {
        const barCol = pct >= 1 ? '#22c55e' : pct >= 0.72 ? '#f59e0b' : '#38bdf8';
        const barHi = pct >= 1 ? '#86efac' : pct >= 0.72 ? '#fde68a' : '#bae6fd';
        ctx.fillStyle = barCol;
        ctx.fillRect(pb.x + 2, pb.y + 2, fillW, pb.h - 4);
        ctx.fillStyle = barHi;
        ctx.fillRect(pb.x + 2, pb.y + 2, fillW, 3);
      }
      const pctLabel = Math.min(999, Math.floor((game.targetScore > 0 ? game.displayRoundScore / game.targetScore : 0) * 100)) + '%';
      text(pctLabel, pb.x + pb.w / 2, pb.y + pb.h / 2, {
        size: 10,
        color: '#ffffff',
        align: 'center',
        baseline: 'middle',
        bold: true
      });

      // Scoring Instrument Panel (Hand Type + Chips x Mult)
      const onFire = !!(game.vfx && game.vfx.onFire);
      drawPanel(R.scoreBox.x, R.scoreBox.y, R.scoreBox.w, R.scoreBox.h, {
        bg: onFire ? '#2b1815' : P.panelBgAlt,
        border: onFire ? '#f97316' : '#475569'
      });

      // Draw sidebar-layer FX (on-fire flames & coin-spin) behind chips/mult numerals
      if (PJ.FX) PJ.FX.draw(ctx, game, 'sidebar');

      const handTitle = game.displayHandLevel > 0
        ? game.displayHandName + ' Lv.' + game.displayHandLevel
        : game.displayHandName;
      text(handTitle, R.scoreBox.x + R.scoreBox.w / 2, R.scoreBox.y + 10, {
        size: fitFontSize(handTitle, 184, 15, 11, true),
        color: game.displayHandLevel > 0 ? P.gold : P.textMuted,
        align: 'center',
        bold: true
      });

      // Chips Box with spring bump
      const chScale = 1 + (bumps.chips || 0) * 0.16;
      const chStr = formatNum(game.displayChips);
      ctx.save();
      ctx.translate(R.chipsBox.cx, R.chipsBox.cy);
      ctx.scale(chScale, chScale);
      drawPanel(-R.chipsBox.w / 2, -R.chipsBox.h / 2, R.chipsBox.w, R.chipsBox.h, {
        bg: P.chipsBg,
        border: P.chipsHi,
        shadow: false
      });
      text(chStr, 0, 1, {
        size: fitFontSize(chStr, R.chipsBox.w - 10, 20, 11, true),
        color: '#ffffff',
        align: 'center',
        baseline: 'middle',
        bold: true
      });
      ctx.restore();

      text('×', R.scoreBox.x + R.scoreBox.w / 2, R.chipsBox.cy, {
        size: 18,
        color: onFire ? P.gold : P.textMain,
        align: 'center',
        baseline: 'middle',
        bold: true
      });

      // Mult Box with spring bump
      const muScale = 1 + (bumps.mult || 0) * 0.16;
      const muStr = Number.isInteger(game.displayMult)
        ? formatNum(game.displayMult)
        : game.displayMult.toFixed(1);
      ctx.save();
      ctx.translate(R.multBox.cx, R.multBox.cy);
      ctx.scale(muScale, muScale);
      drawPanel(-R.multBox.w / 2, -R.multBox.h / 2, R.multBox.w, R.multBox.h, {
        bg: P.multBg,
        border: P.multHi,
        shadow: false
      });
      text(muStr, 0, 1, {
        size: fitFontSize(muStr, R.multBox.w - 10, 20, 11, true),
        color: '#ffffff',
        align: 'center',
        baseline: 'middle',
        bold: true
      });
      ctx.restore();

      // Score formula or pop total
      if (game.displayTotal !== null) {
        const tScale = 1 + (bumps.total || 0) * 0.22;
        const totStr = '= ' + formatNum(game.displayTotal);
        ctx.save();
        ctx.translate(R.scoreBox.x + R.scoreBox.w / 2, R.scoreBox.y + 104);
        ctx.scale(tScale, tScale);
        text(totStr, 0, 0, {
          size: fitFontSize(totStr, 176, 18, 12, true),
          color: onFire ? '#fde047' : P.gold,
          align: 'center',
          baseline: 'middle',
          bold: true
        });
        ctx.restore();
      } else {
        text('筹码  ×  倍率', R.scoreBox.x + R.scoreBox.w / 2, R.scoreBox.y + 104, {
          size: 12,
          color: P.textMuted,
          align: 'center',
          baseline: 'middle'
        });
      }

      // Hands & Discards counters
      const lowHands = game.state === 'play' && game.handsLeft === 1;
      const pulseRed = lowHands && !reduced && Math.sin(game.realTime * 6) > 0;
      const hScale = 1 + (bumps.hands || 0) * 0.12;
      ctx.save();
      ctx.translate(R.handsBox.cx, R.handsBox.cy);
      ctx.scale(hScale, hScale);
      drawPanel(-R.handsBox.w / 2, -R.handsBox.h / 2, R.handsBox.w, R.handsBox.h, {
        bg: lowHands ? '#351923' : '#18283e',
        border: pulseRed ? '#ff4d6d' : lowHands ? '#ef4444' : '#38bdf8'
      });
      text('剩余出牌', 0, -18, { size: 11, color: lowHands ? '#fda4af' : '#93c5fd', align: 'center' });
      text(String(game.handsLeft), 0, 8, {
        size: 24,
        color: lowHands ? '#ff4d6d' : '#7dd3fc',
        align: 'center',
        baseline: 'middle',
        bold: true
      });
      ctx.restore();

      const dScale = 1 + (bumps.discards || 0) * 0.12;
      ctx.save();
      ctx.translate(R.discardBox.cx, R.discardBox.cy);
      ctx.scale(dScale, dScale);
      drawPanel(-R.discardBox.w / 2, -R.discardBox.h / 2, R.discardBox.w, R.discardBox.h, {
        bg: '#341a24',
        border: '#fb7185'
      });
      text('剩余弃牌', 0, -18, { size: 11, color: '#fecdd3', align: 'center' });
      text(String(game.discardsLeft), 0, 8, {
        size: 24,
        color: '#fda4af',
        align: 'center',
        baseline: 'middle',
        bold: true
      });
      ctx.restore();

      // Money Panel + 5 interest coin pips
      const mScale = 1 + (bumps.money || 0) * 0.1;
      ctx.save();
      ctx.translate(R.moneyBox.cx, R.moneyBox.cy);
      ctx.scale(mScale, mScale);
      drawPanel(-R.moneyBox.w / 2, -R.moneyBox.h / 2, R.moneyBox.w, R.moneyBox.h, {
        bg: '#23242e',
        border: '#f59e0b'
      });
      text('$' + formatNum(game.money), 0, -16, {
        size: 20,
        color: P.gold,
        align: 'center',
        bold: true
      });
      // 5 interest pips (1 pip per $5, max $25)
      const interestCount = Math.min(5, Math.floor(game.money / 5));
      text('利息', -52, 9, { size: 10, color: P.textMuted, align: 'left' });
      for (let ip = 0; ip < 5; ip++) {
        const px = -14 + ip * 16;
        const py = 11;
        ctx.fillStyle = '#090c12';
        ctx.fillRect(px - 1, py - 1, 10, 8);
        ctx.fillStyle = ip < interestCount ? '#ffd166' : '#334155';
        ctx.fillRect(px, py, 8, 6);
        if (ip < interestCount) {
          ctx.fillStyle = '#fef9c3';
          ctx.fillRect(px + 1, py + 1, 3, 2);
        }
      }
      ctx.restore();

      // Boss Effect Warning / Run Stats
      if (info.boss) {
        drawPanel(R.infoBox.x, R.infoBox.y, R.infoBox.w, R.infoBox.h, {
          bg: '#2b121b',
          border: '#e63946'
        });
        text('Boss 效果', R.infoBox.x + 10, R.infoBox.y + 6, {
          size: 11,
          color: '#ff758f',
          bold: true
        });
        const bossLines = wrapText(info.boss.desc, R.infoBox.w - 20, 12, false);
        for (let i = 0; i < Math.min(2, bossLines.length); i++) {
          text(bossLines[i], R.infoBox.x + 10, R.infoBox.y + 23 + i * 15, {
            size: 12,
            color: P.textMain
          });
        }
      } else {
        drawPanel(R.infoBox.x, R.infoBox.y, R.infoBox.w, R.infoBox.h, {
          bg: P.panelInset,
          border: '#334155'
        });
        text('单手最高分', R.infoBox.x + 10, R.infoBox.y + 10, { size: 11, color: P.textMuted });
        text(formatNum(game.bestHand), R.infoBox.x + R.infoBox.w - 10, R.infoBox.y + 8, {
          size: 14,
          color: P.green,
          align: 'right',
          bold: true
        });
        text('本局已出牌', R.infoBox.x + 10, R.infoBox.y + 34, { size: 11, color: P.textMuted });
        text(String(game.handsPlayedTotal) + ' 手', R.infoBox.x + R.infoBox.w - 10, R.infoBox.y + 33, {
          size: 13,
          color: P.textSub,
          align: 'right',
          bold: true
        });
      }

      // Hand Table Button
      button(R.handBtn.x, R.handBtn.y, R.handBtn.w, R.handBtn.h, '牌型一览表', {
        bg: '#2c374b',
        hoverBg: '#3e4e68',
        size: 14,
        onClick: () => {
          game.showDeckOverlay = false;
          game.showHandTable = !game.showHandTable;
          PJ.AUDIO.select(true);
        }
      }, game);
    }

    function drawJokerBar(game) {
      const D = PJ.DATA;
      const JB = L.JOKER_BAR;
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const modalOpen = game.showMenu || game.showHandTable || game.showDeckOverlay;

      drawPanel(JB.x, JB.y, JB.w, JB.h, {
        bg: 'rgba(15, 22, 34, 0.78)',
        border: '#3b4a62'
      });
      text('小丑栏  ' + game.jokers.length + ' / 5', JB.x + 12, JB.y + 4, {
        size: 11,
        color: P.textSub,
        bold: true
      });
      if (game.jokers.length > 0 && game.phase !== 'busy') {
        text('点击小丑调整顺序或卖出', JB.x + JB.w - 12, JB.y + 4, {
          size: 10,
          color: P.textMuted,
          align: 'right'
        });
      }

      // Draw empty recessed slots first
      for (let i = 0; i < 5; i++) {
        const slot = L.jokerSlotPos(i);
        drawPanel(slot.x, slot.y, slot.w, slot.h, {
          bg: 'rgba(9, 13, 22, 0.62)',
          border: '#263245',
          shadow: false,
          bevel: false
        });
        if (i >= game.jokers.length) {
          text(String(i + 1), slot.cx, slot.cy, {
            size: 14,
            color: 'rgba(148, 163, 184, 0.22)',
            align: 'center',
            baseline: 'middle',
            shadow: false
          });
        }
      }

      // Draw owned jokers with spring transforms & smooth reorder interpolation
      for (let i = 0; i < game.jokers.length; i++) {
        const jk = game.jokers[i];
        const def = D.JOKER_MAP[jk.id];
        const rar = D.RARITY_INFO[def.rarity];
        const sellVal = Math.max(1, Math.floor(def.cost / 2));
        const slot = L.jokerSlotPos(i);
        const drawX = jk.x !== undefined ? jk.x : slot.x;
        const sel = game.selectedJokerIdx === i;
        const hov = !modalOpen && game.phase !== 'busy' && isHoveredRect(drawX, slot.y, slot.w, slot.h);
        const sx = jk.shake > 0 && !reduced ? Math.round((Math.random() - 0.5) * 6) : 0;
        const sy = jk.shake > 0 && !reduced ? Math.round((Math.random() - 0.5) * 6) : 0;
        const sc = (jk.scale || 1) * (hov ? 1.04 : 1);

        ctx.save();
        ctx.translate(drawX + slot.w / 2 + sx, slot.y + slot.h / 2 + sy + (sel ? -4 : hov ? -2 : 0));
        if (jk.rot) ctx.rotate(jk.rot);
        ctx.scale(sc, sc);
        PJ.ART.drawJokerCard(ctx, jk.id, -slot.w / 2, -slot.h / 2, slot.w, slot.h, {
          selected: sel,
          hovered: hov,
          flash: jk.flash,
          time: game.realTime,
          reducedMotion: reduced,
          fontStack: FONT_STACK
        });
        ctx.restore();

        addHit(
          drawX,
          slot.y,
          slot.w,
          slot.h,
          () => game.api.selectOwnedJoker(i),
          game.phase !== 'busy',
          sel
            ? null
            : {
                title: def.name + '  [' + rar.name + ']',
                lines: [def.desc, '售价: $' + sellVal + ' (点击选中换位或卖出)']
              }
        );
      }
    }

    function drawJokerActionBar(game) {
      const D = PJ.DATA;
      if (game.state === 'title') return;
      if (game.selectedJokerIdx < 0 || game.selectedJokerIdx >= game.jokers.length || game.phase === 'busy') return;

      const def = D.JOKER_MAP[game.jokers[game.selectedJokerIdx].id];
      const sellVal = Math.max(1, Math.floor(def.cost / 2));
      const bar = L.jokerActionBarRect(game.selectedJokerIdx);

      // Prominent floating shadow so bar clearly pops above Shop/Table panels
      ctx.fillStyle = 'rgba(3, 6, 12, 0.72)';
      ctx.fillRect(bar.x + 3, bar.y + 5, bar.w, bar.h);

      // Pointer triangle up to selected joker
      ctx.fillStyle = P.gold;
      ctx.beginPath();
      ctx.moveTo(bar.pointerX, bar.y - 6);
      ctx.lineTo(bar.pointerX - 6, bar.y);
      ctx.lineTo(bar.pointerX + 6, bar.y);
      ctx.closePath();
      ctx.fill();

      drawPanel(bar.x, bar.y, bar.w, bar.h, {
        bg: '#161f2e',
        border: P.gold,
        shadow: false
      });
      // Catch background clicks on the action bar container
      addHit(bar.x, bar.y, bar.w, bar.h, () => {}, true);

      button(bar.x + 6, bar.y + 4, 34, 26, '◀', {
        bg: '#2c374b',
        hoverBg: '#3e4e68',
        size: 13,
        enabled: game.selectedJokerIdx > 0,
        onClick: () => game.api.moveOwnedJoker(-1)
      }, game);

      button(bar.x + 44, bar.y + 4, 34, 26, '▶', {
        bg: '#2c374b',
        hoverBg: '#3e4e68',
        size: 13,
        enabled: game.selectedJokerIdx < game.jokers.length - 1,
        onClick: () => game.api.moveOwnedJoker(1)
      }, game);

      button(bar.x + 82, bar.y + 4, 64, 26, '卖 $' + sellVal, {
        bg: '#b91c1c',
        hoverBg: '#dc2626',
        size: 12,
        onClick: () => game.api.sellOwnedJoker()
      }, game);
    }

    function drawTitle(game) {
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const t = game.realTime;

      // Subtle decorative casino felt border around viewport
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 20, W - 40, H - 40);

      // Optional return-to-arcade-hub button when embedded in 小游戏厅
      if (typeof window !== 'undefined' && window.PJ_HUB_URL) {
        button(32, 28, 86, 30, '‹ 大厅', {
          bg: '#243044',
          hoverBg: '#364763',
          size: 13,
          onClick: () => {
            window.location.href = window.PJ_HUB_URL;
          },
          tooltip: { title: '返回小游戏厅', lines: ['回到大厅选择其他小游戏'] }
        }, game);
      }

      // 5 iconic Jokers fanned in an atmospheric floating arc
      const showcase = ['greedy', 'half', 'joker', 'photo', 'cavendish'];
      for (let i = 0; i < showcase.length; i++) {
        const norm = (i - 2) / 2; // -1..1
        const cx = W / 2 + norm * 230;
        const bob = reduced ? 0 : Math.sin(t * 1.8 + i * 1.1) * 6;
        const cy = 128 + Math.abs(norm) * 20 + bob;
        const rot = norm * 0.16 + (reduced ? 0 : Math.sin(t * 1.2 + i) * 0.025);
        const sc = i === 2 ? 1.16 : 1.0;

        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.scale(sc, sc);
        PJ.ART.drawJokerCard(ctx, showcase[i], -L.JOKER_W / 2, -L.JOKER_H / 2, L.JOKER_W, L.JOKER_H, {
          time: t,
          reducedMotion: reduced,
          fontStack: FONT_STACK
        });
        ctx.restore();
      }

      // Main Pixel Title Emblem
      const titleY = 236;
      text('像素小丑牌', W / 2 + 4, titleY + 4, {
        size: 46,
        color: '#4c1125',
        align: 'center',
        bold: true,
        shadow: false
      });
      text('像素小丑牌', W / 2, titleY, {
        size: 46,
        color: P.gold,
        align: 'center',
        bold: true,
        shadowColor: '#090c12',
        shadowOffset: 3
      });

      // Subtitle Neon Badge
      drawPanel(W / 2 - 92, 294, 184, 28, {
        bg: 'rgba(18, 26, 40, 0.88)',
        border: '#38bdf8',
        shadow: false
      });
      text('PIXEL JOKER', W / 2, 308, {
        size: 14,
        color: '#7dd3fc',
        align: 'center',
        baseline: 'middle',
        bold: true
      });

      text('凑齐牌型  ·  组合小丑倍率  ·  挑战 8 个底注', W / 2, 338, {
        size: 15,
        color: '#e2e8f0',
        align: 'center'
      });

      // Primary Start CTA Button
      button(W / 2 - 110, 382, 220, 54, '开始游戏', {
        bg: '#1d5bbf',
        hoverBg: '#2563eb',
        border: P.gold,
        size: 20,
        bold: true,
        hotkey: 'Enter',
        onClick: () => {
          PJ.AUDIO.unlock();
          game.api.startNewRun();
        }
      }, game);

      // Footer keybind hint
      text('快捷键：Enter 开始/出牌  ·  1-8 选牌  ·  D 弃牌  ·  F 变速  ·  M 静音  ·  Esc 菜单', W / 2, 476, {
        size: 12,
        color: P.textMuted,
        align: 'center'
      });
    }

    function drawBlindSelect(game) {
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const tc = L.tableCenter();

      text('选择盲注 — Ante ' + game.ante + (game.endless ? ' (无尽模式)' : ' / 8'), tc.x, 148, {
        size: 20,
        color: P.gold,
        align: 'center',
        bold: true
      });

      for (let i = 0; i < 3; i++) {
        const info = game.api.getBlindInfo(i);
        const rect = L.blindCardRect(i);
        const isCurrent = i === game.blindIdx;
        const isPassed = i < game.blindIdx;
        const isBoss = i === 2;
        const floatY = isCurrent ? -8 + (reduced ? 0 : Math.round(Math.sin(game.realTime * 3) * 2)) : 0;
        const by = rect.y + floatY;

        drawPanel(rect.x, by, rect.w, rect.h, {
          bg: isCurrent ? (isBoss ? '#2c1420' : '#222d3f') : '#151b26',
          border: isCurrent ? (isBoss ? '#ff4d6d' : P.gold) : isPassed ? '#2c3648' : '#3d4a5f'
        });

        // Header banner ribbon
        const bannerBg = isPassed ? '#262e3d' : isBoss ? '#991b1b' : i === 1 ? '#b45309' : '#1d4ed8';
        ctx.fillStyle = bannerBg;
        ctx.fillRect(rect.x + 4, by + 4, rect.w - 8, 34);
        const nameSize = fitFontSize(info.name, rect.w - 20, 15, 12, true);
        text(info.name, rect.cx, by + 21, {
          size: nameSize,
          color: isPassed ? '#94a3b8' : '#ffffff',
          align: 'center',
          baseline: 'middle',
          bold: true
        });

        // Large Blind / Boss Token Emblem (3x pixel scale -> 42x42)
        ctx.save();
        if (isPassed) ctx.globalAlpha = 0.45;
        PJ.ART.drawBlindToken(ctx, info.kind, rect.cx - 21, by + 54, 3);
        ctx.restore();

        // Target Score Box
        drawPanel(rect.x + 18, by + 114, rect.w - 36, 56, {
          bg: 'rgba(9, 13, 22, 0.65)',
          border: isPassed ? '#263042' : '#38465c',
          shadow: false,
          bevel: false
        });
        text('目标分数', rect.cx, by + 122, {
          size: 11,
          color: isPassed ? '#64748b' : P.textMuted,
          align: 'center'
        });
        const tStr = formatNum(info.target);
        text(tStr, rect.cx, by + 148, {
          size: fitFontSize(tStr, rect.w - 48, 22, 14, true),
          color: isPassed ? '#64748b' : P.gold,
          align: 'center',
          baseline: 'middle',
          bold: true
        });

        // Reward
        text('通关奖励  $' + info.reward, rect.cx, by + 182, {
          size: 14,
          color: isPassed ? '#64748b' : P.green,
          align: 'center',
          bold: true
        });

        // Boss rule description
        if (info.boss) {
          const lines = wrapText(info.boss.desc, rect.w - 30, 12, false);
          for (let li = 0; li < Math.min(2, lines.length); li++) {
            text(lines[li], rect.cx, by + 206 + li * 16, {
              size: 12,
              color: isPassed ? '#64748b' : '#fda4af',
              align: 'center'
            });
          }
        } else {
          text(i === 0 ? '热身底注 · 标准规则' : '进阶底注 · 目标提升 1.5×', rect.cx, by + 212, {
            size: 11,
            color: isPassed ? '#475569' : P.textMuted,
            align: 'center'
          });
        }

        if (isCurrent) {
          button(rect.x + 28, by + 252, rect.w - 56, 40, isBoss ? '挑战 Boss' : '开始挑战', {
            bg: isBoss ? '#c92a42' : '#1d5bbf',
            hoverBg: isBoss ? '#ef4444' : '#2563eb',
            border: P.gold,
            size: 15,
            bold: true,
            onClick: () => game.api.startBlind(i)
          }, game);
        } else if (isPassed) {
          // Retro tilted DEFEATED stamp
          ctx.save();
          ctx.translate(rect.cx, by + 266);
          ctx.rotate(-0.12);
          drawPanel(-50, -16, 100, 32, { bg: '#261419', border: '#4ade80', shadow: false });
          text('已击败', 0, 1, {
            size: 14,
            color: '#4ade80',
            align: 'center',
            baseline: 'middle',
            bold: true
          });
          ctx.restore();
        } else {
          text('待解锁', rect.cx, by + 266, {
            size: 13,
            color: '#64748b',
            align: 'center',
            baseline: 'middle'
          });
        }
      }
    }

    function drawCardTransformed(card, opts) {
      const cw = L.CARD_W;
      const ch = L.CARD_H;
      const flip = card.flipT !== undefined ? card.flipT : 1;
      const flipScaleX = flip < 1 ? Math.max(0.08, Math.abs(Math.cos((1 - flip) * Math.PI))) : 1;
      const sc = (card.scale || 1) * (opts.hovered ? 1.06 : 1);
      const drawX = opts.x !== undefined ? opts.x : card.x;
      const drawY = opts.y !== undefined ? opts.y : card.y;

      ctx.save();
      ctx.translate(drawX + cw / 2, drawY + ch / 2);
      if (opts.rot) ctx.rotate(opts.rot);
      ctx.scale(sc * flipScaleX, sc);
      if (flip < 0.5) {
        PJ.ART.drawCardBack(ctx, -cw / 2, -ch / 2, cw, ch);
      } else {
        PJ.ART.drawPlayingCard(ctx, card, -cw / 2, -ch / 2, cw, ch, {
          ...opts,
          fontStack: FONT_STACK
        });
      }
      ctx.restore();
    }

    function drawDeckStack(game) {
      const dp = L.deckPos();
      const modalOpen = game.showMenu || game.showHandTable || game.showDeckOverlay;
      const hov = !modalOpen && isHoveredRect(dp.x - 4, dp.y - 12, dp.w + 8, dp.h + 44);
      const layers = game.deck.length === 0 ? 0 : Math.min(6, Math.max(1, Math.ceil(game.deck.length / 9)));

      if (layers === 0) {
        drawPanel(dp.x, dp.y, dp.w, dp.h, {
          bg: 'rgba(10, 15, 24, 0.5)',
          border: '#334155',
          shadow: false
        });
        text('空', dp.cx, dp.cy, { size: 16, color: '#64748b', align: 'center', baseline: 'middle' });
      } else {
        for (let i = 0; i < layers; i++) {
          const lift = i * 2 + (hov && i === layers - 1 ? 3 : 0);
          PJ.ART.drawCardBack(ctx, dp.x, dp.y - lift, dp.w, dp.h);
        }
        if (hov) {
          ctx.strokeStyle = P.gold;
          ctx.lineWidth = 2;
          ctx.strokeRect(dp.x - 1, dp.y - (layers - 1) * 2 - 4, dp.w + 2, dp.h + 2);
        }
      }

      drawPanel(dp.x - 4, dp.y + dp.h + 6, dp.w + 8, 24, {
        bg: hov ? '#26344a' : '#161e2b',
        border: hov ? P.gold : '#475569',
        shadow: false
      });
      text(game.deck.length + '/52 牌库', dp.cx, dp.y + dp.h + 18, {
        size: 11,
        color: hov ? P.gold : P.textMain,
        align: 'center',
        baseline: 'middle',
        bold: true
      });

      addHit(
        dp.x - 4,
        dp.y - 12,
        dp.w + 8,
        dp.h + 42,
        () => game.api.toggleDeckOverlay(),
        true,
        {
          title: '剩余牌库 (' + game.deck.length + '/52)',
          lines: ['点击查看剩余花色与点数分布']
        }
      );
    }

    function drawPlay(game) {
      const boss = game.api.activeBoss();
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const hc = !!(game.settings && game.settings.highContrastSuits);
      const modalOpen = game.showMenu || game.showHandTable || game.showDeckOverlay;
      const PS = L.PLAYED_STAGE;

      // Subtle stitched scoring stage arena
      ctx.save();
      ctx.fillStyle = 'rgba(8, 16, 20, 0.24)';
      ctx.fillRect(PS.x, PS.y, PS.w, PS.h);
      ctx.strokeStyle = game.vfx && game.vfx.onFire ? 'rgba(249, 115, 22, 0.55)' : 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(PS.x + 1, PS.y + 1, PS.w - 2, PS.h - 2);
      ctx.restore();

      // Cards-under FX (flanking on-fire pillars behind played cards)
      if (PJ.FX) PJ.FX.draw(ctx, game, 'cards-under');

      // Played cards in scoring zone
      for (let i = 0; i < game.playedCards.length; i++) {
        const c = game.playedCards[i];
        const sx = c.shake > 0 && !reduced ? Math.round((Math.random() - 0.5) * 6) : 0;
        const sy = c.shake > 0 && !reduced ? Math.round((Math.random() - 0.5) * 6) : 0;
        drawCardTransformed(c, {
          x: c.x + sx,
          y: c.y + sy,
          rot: c.rot || 0,
          debuffed: PJ.POKER.isCardDebuffed(c, boss),
          flash: c.flash,
          highContrast: hc
        });
      }

      // Mid-table dynamic status banner
      const statusY = 312;
      if (game.phase === 'busy' && game.pendingOutcome) {
        drawPanel(PS.x + PS.w / 2 - 96, statusY - 12, 192, 24, {
          bg: 'rgba(15, 23, 42, 0.85)',
          border: '#64748b',
          shadow: false
        });
        text('按 Space 跳过计分动画', PS.x + PS.w / 2, statusY, {
          size: 12,
          color: P.textSub,
          align: 'center',
          baseline: 'middle'
        });
      } else if (boss && boss.exactFive) {
        const ok = game.selectedIds.size === 5;
        drawPanel(PS.x + PS.w / 2 - 140, statusY - 12, 280, 24, {
          bg: ok ? 'rgba(21, 128, 61, 0.85)' : 'rgba(153, 27, 27, 0.85)',
          border: ok ? P.green : '#ff758f',
          shadow: false
        });
        text('通灵 Boss：必须正好选中 5 张 (' + game.selectedIds.size + '/5)', PS.x + PS.w / 2, statusY, {
          size: 12,
          color: '#ffffff',
          align: 'center',
          baseline: 'middle',
          bold: true
        });
      } else if (game.selectedIds.size > 0) {
        text('已选 ' + game.selectedIds.size + ' 张 · 高亮金点为计分牌 · Enter 出牌 / D 弃牌 / 右键取消', PS.x + PS.w / 2, statusY, {
          size: 12,
          color: P.gold,
          align: 'center',
          baseline: 'middle'
        });
      } else if (game.hand.length > 0) {
        text('左键或数字键 1-8 选牌 (最多 5 张) · 右键取消 · 点击牌库查看余牌', PS.x + PS.w / 2, statusY, {
          size: 12,
          color: '#bae6fd',
          align: 'center',
          baseline: 'middle'
        });
      }

      // Topmost unique hover check for overlapping hand cards (scan right-to-left)
      let hoveredHandIdx = -1;
      if (!modalOpen && game.phase === 'select') {
        for (let i = game.hand.length - 1; i >= 0; i--) {
          const c = game.hand[i];
          if (isHoveredRect(c.x, c.y - 6, L.CARD_W, L.CARD_H + 10)) {
            hoveredHandIdx = i;
            break;
          }
        }
      }

      // Draw non-hovered hand cards first, then hovered card on top so it never gets clipped
      const drawSingleHandCard = (i) => {
        const c = game.hand[i];
        const sel = game.selectedIds.has(c.id);
        const debuffed = PJ.POKER.isCardDebuffed(c, boss);
        const hov = i === hoveredHandIdx;
        const scoringHint = sel && game.previewScoringIds.has(c.id);
        const drawY = c.y - (hov ? 8 : 0);

        drawCardTransformed(c, {
          x: c.x,
          y: drawY,
          rot: hov ? 0 : c.rot || 0,
          selected: sel,
          hovered: hov,
          debuffed,
          scoringHint,
          flash: c.flash,
          highContrast: hc
        });

        const tip = debuffed
          ? { title: PJ.DATA.rankLabel(c.rank) + PJ.DATA.SUIT_SYMBOLS[c.suit] + ' (已被削弱)', lines: ['Boss 效果使其不计筹码且不触发花色小丑'] }
          : null;
        addHit(c.x, drawY, L.CARD_W, L.CARD_H, () => game.api.toggleCard(c.id), game.phase === 'select', tip);
      };

      for (let i = 0; i < game.hand.length; i++) {
        if (i !== hoveredHandIdx) drawSingleHandCard(i);
      }
      if (hoveredHandIdx >= 0) {
        drawSingleHandCard(hoveredHandIdx);
      }

      // 3D Stacked Deck on bottom right
      drawDeckStack(game);

      // Action buttons under hand
      const B = L.playButtons();
      const canPlay = game.api.canPlaySelected();
      const canDiscard = game.api.canDiscardSelected();
      const busy = game.phase === 'busy';

      button(B.play.x, B.play.y, B.play.w, B.play.h, '出牌', {
        bg: '#1d5bbf',
        hoverBg: '#2563eb',
        enabled: canPlay,
        size: 16,
        bold: true,
        hotkey: 'Enter',
        pulseKey: 'play',
        onClick: () => game.api.playSelected(),
        tooltip:
          boss && boss.exactFive && game.selectedIds.size !== 5
            ? { title: '通灵 Boss 限制', lines: ['必须正好选中 5 张牌才能出牌'] }
            : null
      }, game);

      button(B.sortRank.x, B.sortRank.y, B.sortRank.w, B.sortRank.h, '按点数', {
        bg: '#2c374b',
        hoverBg: '#3e4e68',
        active: game.sortMode === 'rank',
        activeBg: '#334e70',
        enabled: !busy,
        size: 13,
        onClick: () => {
          game.api.sortHand('rank');
          PJ.AUDIO.select(true);
        }
      }, game);

      button(B.sortSuit.x, B.sortSuit.y, B.sortSuit.w, B.sortSuit.h, '按花色', {
        bg: '#2c374b',
        hoverBg: '#3e4e68',
        active: game.sortMode === 'suit',
        activeBg: '#334e70',
        enabled: !busy,
        size: 13,
        onClick: () => {
          game.api.sortHand('suit');
          PJ.AUDIO.select(true);
        }
      }, game);

      button(B.discard.x, B.discard.y, B.discard.w, B.discard.h, '弃牌', {
        bg: '#b91c1c',
        hoverBg: '#dc2626',
        enabled: canDiscard,
        size: 16,
        bold: true,
        hotkey: 'D',
        pulseKey: 'discard',
        onClick: () => game.api.discardSelected()
      }, game);
    }

    function drawCashout(game) {
      const info = game.cashoutInfo;
      if (!info) return;
      const CP = L.CASHOUT_PANEL;
      const cx = CP.x + CP.w / 2;
      const t = game.cashoutRevealT;

      drawPanel(CP.x, CP.y, CP.w, CP.h, {
        bg: 'rgba(18, 24, 36, 0.96)',
        border: P.gold
      });

      // Header with defeated blind emblem
      PJ.ART.drawBlindToken(ctx, info.blindKind || 'small', CP.x + 28, CP.y + 18, 2);
      text('过关结算 — ' + info.blindName, cx + 10, CP.y + 24, {
        size: 20,
        color: P.green,
        align: 'center',
        bold: true
      });

      const drawRow = (y, label, count, unitColor, amount, threshold) => {
        if (t < threshold) return;
        const a = Math.min(1, (t - threshold) / 0.14);
        ctx.save();
        ctx.globalAlpha = a;
        const slideX = Math.round((1 - a) * 14);
        text(label, CP.x + 36 - slideX, y, { size: 15, color: P.textSub });

        // Gold/Blue coin dots visualization
        const dots = Math.min(8, count);
        for (let d = 0; d < dots; d++) {
          ctx.fillStyle = unitColor;
          ctx.fillRect(CP.x + 286 + d * 12, y + 4, 8, 8);
        }

        text('$' + amount, CP.x + CP.w - 36 + slideX, y, {
          size: 16,
          color: P.gold,
          align: 'right',
          bold: true
        });
        ctx.restore();
      };

      drawRow(CP.y + 84, '盲注基础奖金', info.reward, P.gold, info.reward, 0.06);
      drawRow(CP.y + 124, '剩余出牌 (' + game.handsLeft + ' × $1)', info.handsBonus, P.chips, info.handsBonus, 0.22);
      drawRow(CP.y + 164, '储蓄利息 (每 $5 得 $1)', info.interest, P.gold, info.interest, 0.38);

      if (t >= 0.5) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(CP.x + 32, CP.y + 204, CP.w - 64, 2);
        const pop = Math.min(1, (t - 0.5) / 0.16);
        ctx.save();
        ctx.globalAlpha = pop;
        text('本关合计获得', CP.x + 36, CP.y + 220, { size: 17, color: '#ffffff', bold: true });
        text('$' + info.total, CP.x + CP.w - 36, CP.y + 216, {
          size: 24,
          color: '#fde047',
          align: 'right',
          bold: true
        });
        ctx.restore();
      }

      button(cx - 110, CP.y + 266, 220, 46, '领取 $' + info.total, {
        bg: '#15803d',
        hoverBg: '#16a34a',
        border: P.gold,
        size: 17,
        bold: true,
        hotkey: 'Enter',
        onClick: () => game.api.claimCashout()
      }, game);
    }

    function drawShop(game) {
      const D = PJ.DATA;
      const SP = L.SHOP_PANEL;
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const modalOpen = game.showMenu || game.showHandTable || game.showDeckOverlay;
      const rerollPop = game.shopRerollT > 0 ? 1 - (game.shopRerollT / 0.24) * 0.14 : 1;

      drawPanel(SP.x, SP.y, SP.w, SP.h, {
        bg: 'rgba(15, 22, 36, 0.94)',
        border: '#475569'
      });

      // Retro Neon Shop Sign
      const flicker = reduced ? 1 : 0.88 + 0.12 * Math.sin(game.realTime * 6);
      drawPanel(SP.x + 18, SP.y + 12, 186, 36, {
        bg: '#231338',
        border: P.gold,
        shadow: false
      });
      ctx.save();
      ctx.globalAlpha = flicker;
      text('★  商店 SHOP  ★', SP.x + 111, SP.y + 30, {
        size: 16,
        color: P.gold,
        align: 'center',
        baseline: 'middle',
        bold: true
      });
      ctx.restore();

      text('持有资金  $' + formatNum(game.money), SP.x + SP.w - 22, SP.y + 30, {
        size: 16,
        color: P.green,
        align: 'right',
        baseline: 'middle',
        bold: true
      });

      // Two Shop Jokers
      for (let i = 0; i < game.shopJokers.length; i++) {
        const item = game.shopJokers[i];
        const def = D.JOKER_MAP[item.id];
        const rar = D.RARITY_INFO[def.rarity];
        const sr = L.shopJokerRect(i);

        drawPanel(sr.x, sr.y, sr.w, sr.h, {
          bg: item.sold ? '#141923' : '#20293a',
          border: item.sold ? '#2a3342' : rar.color
        });

        if (item.sold) {
          text('已售出', sr.cx, sr.cy, { size: 16, color: '#64748b', align: 'center', baseline: 'middle', bold: true });
        } else {
          const hovCard = !modalOpen && isHoveredRect(sr.x, sr.y, sr.w, sr.h - 46);
          ctx.save();
          ctx.translate(sr.cardCx, sr.cardCy + (hovCard ? -3 : 0));
          ctx.scale(rerollPop * (hovCard ? 1.04 : 1), rerollPop * (hovCard ? 1.04 : 1));
          PJ.ART.drawJokerCard(ctx, item.id, -L.JOKER_W / 2, -L.JOKER_H / 2, L.JOKER_W, L.JOKER_H, {
            hovered: hovCard,
            time: game.realTime,
            reducedMotion: reduced,
            fontStack: FONT_STACK
          });
          ctx.restore();

          text(def.name, sr.cx, sr.y + 118, { size: 14, color: P.textMain, align: 'center', bold: true });
          text(rar.name + '小丑', sr.cx, sr.y + 136, { size: 11, color: rar.color, align: 'center', bold: true });

          // Direct wrapped 2-line skill description (no hover needed!)
          const descLines = wrapText(def.desc, sr.w - 22, 12, false);
          for (let li = 0; li < Math.min(2, descLines.length); li++) {
            text(descLines[li], sr.cx, sr.y + 154 + li * 16, {
              size: 12,
              color: P.textSub,
              align: 'center'
            });
          }

          const fullSlots = game.jokers.length >= 5;
          const canBuy = game.money >= item.cost && !fullSlots;
          const btnLabel = fullSlots ? '小丑槽已满' : '购买 $' + item.cost;
          button(sr.x + 22, sr.y + 198, sr.w - 44, 34, btnLabel, {
            bg: '#1d5bbf',
            hoverBg: '#2563eb',
            enabled: canBuy,
            size: 13,
            onClick: () => game.api.buyShopJoker(i),
            tooltip: { title: def.name + ' [' + rar.name + ']', lines: [def.desc] }
          }, game);

          addHit(sr.x, sr.y, sr.w, 192, () => {}, true, {
            title: def.name + ' [' + rar.name + ']',
            lines: [def.desc, '价格: $' + item.cost]
          });
        }
      }

      // Planet Card Booth
      const pl = game.shopPlanet;
      if (pl) {
        const pr = L.shopPlanetRect();
        drawPanel(pr.x, pr.y, pr.w, pr.h, {
          bg: pl.sold ? '#141923' : '#18263d',
          border: pl.sold ? '#2a3342' : '#38bdf8'
        });

        if (pl.sold) {
          text('已售出', pr.cx, pr.cy, { size: 16, color: '#64748b', align: 'center', baseline: 'middle', bold: true });
        } else {
          const hovPl = !modalOpen && isHoveredRect(pr.x, pr.y, pr.w, pr.h - 46);
          const handDef = D.HANDS[pl.handId];
          const curLv = game.levels[pl.handId] || 1;

          ctx.save();
          ctx.translate(pr.cardCx, pr.cardCy + (hovPl ? -3 : 0));
          ctx.scale(rerollPop * (hovPl ? 1.04 : 1), rerollPop * (hovPl ? 1.04 : 1));
          PJ.ART.drawPlanetCard(ctx, pl.handId, -L.JOKER_W / 2, -L.JOKER_H / 2, L.JOKER_W, L.JOKER_H, {
            hovered: hovPl,
            time: game.realTime,
            reducedMotion: reduced,
            fontStack: FONT_STACK
          });
          ctx.restore();

          text(pl.name, pr.cx, pr.y + 118, { size: 14, color: '#7dd3fc', align: 'center', bold: true });
          text(handDef.name + '  Lv.' + curLv + ' → Lv.' + (curLv + 1), pr.cx, pr.y + 137, {
            size: 12,
            color: P.gold,
            align: 'center',
            bold: true
          });
          text('+' + handDef.upChips + ' 筹码 / +' + handDef.upMult + ' 倍率', pr.cx, pr.y + 158, {
            size: 12,
            color: P.textSub,
            align: 'center'
          });

          button(pr.x + 22, pr.y + 198, pr.w - 44, 34, '购买 $' + pl.cost, {
            bg: '#0e7490',
            hoverBg: '#0891b2',
            enabled: game.money >= pl.cost,
            size: 13,
            onClick: () => game.api.buyShopPlanet(),
            tooltip: { title: '星球牌: ' + pl.name, lines: [pl.desc] }
          }, game);

          addHit(pr.x, pr.y, pr.w, 192, () => {}, true, {
            title: '星球牌: ' + pl.name,
            lines: [pl.desc, '价格: $' + pl.cost]
          });
        }
      }

      // Bottom Shop Action Bar
      button(SP.x + 18, SP.y + 318, 210, 44, '刷新商店  $' + game.rerollCost, {
        bg: '#c26d0a',
        hoverBg: '#ea8c14',
        enabled: game.money >= game.rerollCost,
        size: 15,
        bold: true,
        onClick: () => game.api.rerollShop()
      }, game);

      text('提示：点击顶部小丑可调换顺序或卖出', SP.x + SP.w / 2, SP.y + 340, {
        size: 11,
        color: P.textMuted,
        align: 'center',
        baseline: 'middle'
      });

      button(SP.x + SP.w - 230, SP.y + 318, 212, 44, '下一回合  ▶', {
        bg: '#15803d',
        hoverBg: '#16a34a',
        border: P.gold,
        size: 16,
        bold: true,
        onClick: () => game.api.leaveShop()
      }, game);
    }

    function drawEndModal(game, isWin) {
      const EP = L.END_PANEL;
      const cx = EP.x + EP.w / 2;

      drawPanel(EP.x, EP.y, EP.w, EP.h, {
        bg: 'rgba(16, 22, 34, 0.96)',
        border: isWin ? P.gold : '#ef4444'
      });

      text(isWin ? '★ 恭喜通关! ★' : '游戏结束', cx, EP.y + 26, {
        size: 28,
        color: isWin ? P.gold : '#ff758f',
        align: 'center',
        bold: true
      });

      drawPanel(EP.x + 48, EP.y + 82, EP.w - 96, 120, {
        bg: '#111824',
        border: '#334155',
        shadow: false
      });

      const stats = [
        ['到达底注', 'Ante ' + game.ante + (game.endless ? ' (无尽)' : '')],
        ['单手最高分', formatNum(game.bestHand)],
        ['本局总出牌', game.handsPlayedTotal + ' 手']
      ];
      for (let i = 0; i < stats.length; i++) {
        const y = EP.y + 100 + i * 32;
        text(stats[i][0], EP.x + 74, y, { size: 15, color: P.textSub });
        text(stats[i][1], EP.x + EP.w - 74, y, {
          size: 16,
          color: i === 1 ? P.green : P.gold,
          align: 'right',
          bold: true
        });
      }

      if (isWin) {
        button(EP.x + 34, EP.y + 234, 152, 44, '无尽模式', {
          bg: '#6d28d9',
          hoverBg: '#7c3aed',
          border: P.gold,
          size: 15,
          onClick: () => game.api.enterEndless()
        }, game);
        button(EP.x + 204, EP.y + 234, 152, 44, '再来一局', {
          bg: '#1d5bbf',
          hoverBg: '#2563eb',
          size: 15,
          onClick: () => game.api.startNewRun()
        }, game);
        button(EP.x + 374, EP.y + 234, 152, 44, '返回标题', {
          bg: '#3f4756',
          hoverBg: '#566074',
          size: 15,
          onClick: () => game.api.returnToTitle()
        }, game);
      } else {
        button(EP.x + 74, EP.y + 234, 186, 44, '再来一局', {
          bg: '#1d5bbf',
          hoverBg: '#2563eb',
          border: P.gold,
          size: 16,
          onClick: () => game.api.startNewRun()
        }, game);
        button(EP.x + 300, EP.y + 234, 186, 44, '返回标题', {
          bg: '#3f4756',
          hoverBg: '#566074',
          size: 16,
          onClick: () => game.api.returnToTitle()
        }, game);
      }
    }

    function drawDeckOverlay(game) {
      const D = PJ.DATA;
      const hc = !!(game.settings && game.settings.highContrastSuits);
      const suitCols = PJ.ART.suitColors(hc);
      const mw = 540;
      const mh = 274;
      const mx = Math.round((W - mw) / 2);
      const my = Math.round((H - mh) / 2);

      ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
      ctx.fillRect(0, 0, W, H);
      addHit(0, 0, W, H, () => { game.showDeckOverlay = false; }, true);

      drawPanel(mx, my, mw, mh, { bg: '#151d2b', border: P.gold });
      addHit(mx, my, mw, mh, () => {}, true);

      text('剩余牌库一览  (' + game.deck.length + ' / 52)', mx + mw / 2, my + 16, {
        size: 18,
        color: P.gold,
        align: 'center',
        bold: true
      });

      // Build lookup set of remaining suit+rank in deck
      const counts = {};
      for (let i = 0; i < game.deck.length; i++) {
        const c = game.deck[i];
        const k = c.suit + '_' + c.rank;
        counts[k] = (counts[k] || 0) + 1;
      }

      const ranks = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
      for (let s = 0; s < D.SUITS.length; s++) {
        const suit = D.SUITS[s];
        const ry = my + 56 + s * 40;
        const suitRemain = game.deck.filter((c) => c.suit === suit).length;
        // High-contrast light slate for dark suits on the dark deck overlay
        const darkBgSuitCol = suit === 'S' || (!hc && suit === 'C') ? '#cbd5e1' : suitCols[suit];

        PJ.ART.drawSprite(ctx, 'suit_s_' + suit, PJ.ART.SUIT_SMALL[suit], darkBgSuitCol, mx + 22, ry + 6, 2);
        text(D.SUIT_NAMES[suit] + ' ' + suitRemain, mx + 44, ry + 6, {
          size: 13,
          color: P.textMain,
          bold: true
        });

        for (let r = 0; r < ranks.length; r++) {
          const rank = ranks[r];
          const avail = (counts[suit + '_' + rank] || 0) > 0;
          const cx = mx + 114 + r * 31;
          drawBox(cx, ry, 27, 26, avail ? '#243147' : '#111622', avail ? darkBgSuitCol : '#263042');
          text(D.rankLabel(rank), cx + 13.5, ry + 13, {
            size: 12,
            color: avail ? '#f8fafc' : '#475569',
            align: 'center',
            baseline: 'middle',
            bold: avail,
            shadow: false
          });
        }
      }

      button(mx + mw / 2 - 70, my + mh - 44, 140, 32, '关闭', {
        bg: '#b91c1c',
        hoverBg: '#dc2626',
        size: 13,
        inModal: true,
        onClick: () => { game.showDeckOverlay = false; }
      }, game);
    }

    function drawPauseMenuModal(game) {
      const PM = L.PAUSE_MODAL;
      const cx = PM.x + PM.w / 2;

      ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
      ctx.fillRect(0, 0, W, H);
      addHit(0, 0, W, H, () => { game.showMenu = false; }, true);

      drawPanel(PM.x, PM.y, PM.w, PM.h, { bg: '#161e2c', border: P.gold });
      addHit(PM.x, PM.y, PM.w, PM.h, () => {}, true);

      text('游戏菜单', cx, PM.y + 18, { size: 22, color: P.gold, align: 'center', bold: true });
      const info = game.api.getBlindInfo(game.blindIdx);
      text('Ante ' + game.ante + (game.endless ? ' (无尽)' : '/8') + '  ·  ' + info.name, cx, PM.y + 50, {
        size: 13,
        color: P.textSub,
        align: 'center'
      });

      button(cx - 110, PM.y + 80, 220, 40, '继续游戏', {
        bg: '#15803d',
        hoverBg: '#16a34a',
        size: 15,
        inModal: true,
        onClick: () => {
          game.showMenu = false;
          PJ.AUDIO.select(false);
        }
      }, game);

      button(cx - 110, PM.y + 130, 220, 40, '重新开始本局', {
        bg: '#1d5bbf',
        hoverBg: '#2563eb',
        size: 15,
        inModal: true,
        onClick: () => {
          PJ.AUDIO.select(true);
          game.api.startNewRun();
        }
      }, game);

      button(cx - 110, PM.y + 180, 220, 40, '返回标题界面', {
        bg: '#b91c1c',
        hoverBg: '#dc2626',
        size: 15,
        inModal: true,
        onClick: () => game.api.returnToTitle()
      }, game);

      // Visual & Accessibility Settings Section
      ctx.fillStyle = '#334155';
      ctx.fillRect(PM.x + 28, PM.y + 236, PM.w - 56, 2);
      text('视觉与动效设置', cx, PM.y + 248, { size: 13, color: P.gold, align: 'center', bold: true });

      const rows = [
        {
          label: '动效与震动强度',
          val: game.settings.reducedMotion ? '减弱' : '标准',
          active: !game.settings.reducedMotion,
          onClick: () => game.api.toggleSetting('reducedMotion')
        },
        {
          label: '复古 CRT 扫描线',
          val: game.settings.crt ? '开启' : '关闭',
          active: game.settings.crt,
          onClick: () => game.api.toggleSetting('crt')
        },
        {
          label: '扑克花色配色',
          val: game.settings.highContrastSuits ? '高对比四色' : '经典红黑',
          active: game.settings.highContrastSuits,
          onClick: () => game.api.toggleSetting('highContrastSuits')
        }
      ];

      for (let i = 0; i < rows.length; i++) {
        const ry = PM.y + 276 + i * 40;
        text(rows[i].label, PM.x + 36, ry + 8, { size: 13, color: P.textMain });
        button(PM.x + PM.w - 138, ry, 104, 30, rows[i].val, {
          bg: rows[i].active ? '#1d5bbf' : '#334155',
          hoverBg: rows[i].active ? '#2563eb' : '#475569',
          size: 12,
          inModal: true,
          onClick: rows[i].onClick
        }, game);
      }
    }

    function drawHandTableModal(game) {
      const D = PJ.DATA;
      const HM = L.HAND_TABLE_MODAL;
      const cx = HM.x + HM.w / 2;

      ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
      ctx.fillRect(0, 0, W, H);
      addHit(0, 0, W, H, () => { game.showHandTable = false; }, true);

      drawPanel(HM.x, HM.y, HM.w, HM.h, { bg: '#151d2b', border: P.gold });
      addHit(HM.x, HM.y, HM.w, HM.h, () => {}, true);

      text('牌型一览表', cx, HM.y + 16, { size: 20, color: P.gold, align: 'center', bold: true });

      const hdrY = HM.y + 54;
      text('牌型', HM.x + 30, hdrY, { size: 12, color: P.textMuted, bold: true });
      text('当前等级', HM.x + 178, hdrY, { size: 12, color: P.textMuted, bold: true });
      text('基础 筹码 × 倍率', HM.x + 286, hdrY, { size: 12, color: P.textMuted, bold: true });
      text('星球升级加成', HM.x + 456, hdrY, { size: 12, color: P.textMuted, bold: true });

      for (let i = 0; i < D.HAND_ORDER.length; i++) {
        const id = D.HAND_ORDER[i];
        const def = D.HANDS[id];
        const lv = game.levels[id] || 1;
        const ch = def.chips + (lv - 1) * def.upChips;
        const mu = def.mult + (lv - 1) * def.upMult;
        const y = HM.y + 82 + i * 34;
        const isSelectedType = game.displayHandName === def.name;

        ctx.fillStyle = isSelectedType
          ? 'rgba(255, 209, 102, 0.16)'
          : i % 2 === 0
          ? 'rgba(255, 255, 255, 0.04)'
          : 'transparent';
        ctx.fillRect(HM.x + 20, y - 4, HM.w - 40, 30);

        text(def.name, HM.x + 30, y + 3, {
          size: 14,
          color: isSelectedType ? P.gold : P.textMain,
          bold: isSelectedType
        });

        drawBox(HM.x + 178, y, 58, 22, lv > 1 ? '#1e3a5f' : '#20293a', lv > 1 ? '#38bdf8' : '#475569');
        text('Lv.' + lv, HM.x + 207, y + 11, {
          size: 12,
          color: lv > 1 ? '#7dd3fc' : P.gold,
          align: 'center',
          baseline: 'middle',
          bold: true
        });

        // Colored Chips x Mult pair
        text(String(ch), HM.x + 324, y + 3, { size: 14, color: P.chips, align: 'right', bold: true });
        text('×', HM.x + 338, y + 3, { size: 14, color: P.textMuted, align: 'center' });
        text(String(mu), HM.x + 354, y + 3, { size: 14, color: P.mult, align: 'left', bold: true });

        text('+' + def.upChips + ' 筹 / +' + def.upMult + ' 倍', HM.x + 456, y + 4, {
          size: 12,
          color: P.green
        });
      }

      button(cx - 80, HM.y + HM.h - 46, 160, 34, '关闭', {
        bg: '#b91c1c',
        hoverBg: '#dc2626',
        size: 14,
        inModal: true,
        onClick: () => { game.showHandTable = false; }
      }, game);
    }

    function drawPopups(game) {
      for (let i = 0; i < game.popups.length; i++) {
        const p = game.popups[i];
        const lifePct = Math.max(0, p.life / p.maxLife);
        const alpha = lifePct < 0.25 ? lifePct / 0.25 : 1;
        const size = p.big ? 17 : 14;
        ctx.font = 'bold ' + size + 'px ' + FONT_STACK;
        const tw = Math.ceil(ctx.measureText(p.text).width) + 18;
        const th = p.big ? 28 : 23;
        const sc = p.scale || 1;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(Math.round(p.x), Math.round(p.y));
        ctx.scale(sc, sc);
        if (p.bg) {
          drawPanel(-tw / 2, -th / 2, tw, th, {
            bg: p.bg,
            border: p.border || '#090c12',
            shadow: true
          });
        }
        text(p.text, 0, 1, {
          size,
          color: p.color,
          align: 'center',
          baseline: 'middle',
          bold: true
        });
        ctx.restore();
      }
    }

    function drawTooltip() {
      let tip = null;
      let cursor = 'default';
      for (let i = ui.hits.length - 1; i >= 0; i--) {
        const h = ui.hits[i];
        if (ui.mx >= h.x && ui.mx < h.x + h.w && ui.my >= h.y && ui.my < h.y + h.h) {
          if (h.enabled && typeof h.onClick === 'function') cursor = 'pointer';
          if (h.tooltip) tip = h.tooltip;
          break;
        }
      }
      ui.cursor = cursor;
      if (!tip) return;

      const maxInnerW = 248;
      const wrappedLines = [];
      (tip.lines || []).forEach((line) => {
        wrapText(line, maxInnerW, 12, false).forEach((wl) => wrappedLines.push(wl));
      });

      ctx.font = 'bold 13px ' + FONT_STACK;
      let contentW = ctx.measureText(tip.title).width;
      ctx.font = '12px ' + FONT_STACK;
      for (let i = 0; i < wrappedLines.length; i++) {
        contentW = Math.max(contentW, ctx.measureText(wrappedLines[i]).width);
      }

      const bw = Math.min(280, Math.max(150, Math.ceil(contentW) + 24));
      const bh = 32 + wrappedLines.length * 18;
      let tx = Math.round(ui.mx + 14);
      let ty = Math.round(ui.my + 16);
      if (tx + bw > W - 8) tx = Math.max(8, Math.round(ui.mx - bw - 12));
      if (ty + bh > H - 8) ty = Math.max(8, Math.round(ui.my - bh - 12));

      drawPanel(tx, ty, bw, bh, {
        bg: 'rgba(11, 16, 26, 0.96)',
        border: P.gold
      });
      text(tip.title, tx + 12, ty + 8, { size: 13, color: P.gold, bold: true });
      for (let i = 0; i < wrappedLines.length; i++) {
        text(wrappedLines[i], tx + 12, ty + 28 + i * 18, { size: 12, color: P.textMain });
      }
    }

    function render(game, targetCtx, viewW, viewH) {
      ctx = targetCtx;
      ui.hits = [];

      // Compute full-viewport responsive stage transform (no black letterbox bars!)
      const scaleX = viewW / W;
      const scaleY = viewH / H;
      const scale = Math.min(scaleX, scaleY);
      const dw = Math.round(W * scale);
      const dh = Math.round(H * scale);
      const ox = Math.floor((viewW - dw) / 2);
      const oy = Math.floor((viewH - dh) / 2);

      // Layer 0: Full-bleed pixel swirl felt backdrop across entire browser window
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (PJ.VFX) {
        PJ.VFX.drawFullViewportBackground(ctx, game.vfx, viewW, viewH);
      } else {
        ctx.fillStyle = '#0e2824';
        ctx.fillRect(0, 0, viewW, viewH);
      }

      // Stage transform + subtle camera shake
      const shX = game.vfx ? game.vfx.shakeX : 0;
      const shY = game.vfx ? game.vfx.shakeY : 0;
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, ox + shX * scale, oy + shY * scale);

      // Layer 1: Under-table atmospheric FX (e.g., Boss Hex Sigil)
      if (PJ.FX) PJ.FX.draw(ctx, game, 'under');

      // Layer 2-4: Active game scene
      if (game.state === 'title') {
        drawTitle(game);
      } else {
        drawSidebar(game);
        drawJokerBar(game);
        if (game.state === 'blindSelect') drawBlindSelect(game);
        else if (game.state === 'play') drawPlay(game);
        else if (game.state === 'cashout') drawCashout(game);
        else if (game.state === 'shop') drawShop(game);
        else if (game.state === 'gameover') drawEndModal(game, false);
        else if (game.state === 'victory') drawEndModal(game, true);
      }

      // Layer 5: Card-impact sprite FX + procedural particles + flying shop cards
      if (PJ.FX) PJ.FX.draw(ctx, game, 'cards-over');
      if (PJ.VFX) {
        PJ.VFX.drawFlyCards(ctx, game.vfx, game.realTime);
        PJ.VFX.drawParticles(ctx, game.vfx);
      }

      // Layer 6: Top Controls, Anchored Joker Action Bar (always above Shop/Table), Over-layer FX, Popups
      drawTopControls(game);
      drawJokerActionBar(game);
      if (PJ.FX) PJ.FX.draw(ctx, game, 'over');
      drawPopups(game);

      // Subtle scene transition veil
      if (game.vfx && game.vfx.transitionT > 0) {
        const a = (game.vfx.transitionT / game.vfx.transitionDur) * 0.28;
        ctx.fillStyle = 'rgba(8, 12, 20, ' + a.toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }

      // Layer 7: Modals & Tooltip
      if (game.showDeckOverlay) {
        drawDeckOverlay(game);
      }
      if (game.showHandTable) {
        drawHandTableModal(game);
      }
      if (game.showMenu) {
        drawPauseMenuModal(game);
      }

      drawTooltip();

      // Flash & optional CRT scanline overlay
      if (PJ.VFX) {
        PJ.VFX.drawOverlays(ctx, game.vfx, W, H, !!(game.settings && game.settings.crt));
      }

      ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      return { scale, ox, oy, dw, dh };
    }

    return {
      W,
      H,
      ui,
      render
    };
  }

  PJ.RENDER = { createRenderer };
})();
