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
      cursor: 'default',
      isTouch: false,
      drag: null,
      touchTooltip: null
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

      ctx.fillStyle = bg;
      ctx.fillRect(ix + 1, iy, iw - 2, ih);
      ctx.fillRect(ix, iy + 1, iw, ih - 2);

      if (o.bevel !== false && iw > 8 && ih > 8) {
        ctx.fillStyle = hi;
        ctx.fillRect(ix + 2, iy + 2, iw - 4, 2);
        ctx.fillRect(ix + 2, iy + 2, 2, ih - 4);
        ctx.fillStyle = lo;
        ctx.fillRect(ix + 2, iy + ih - 4, iw - 4, 2);
        ctx.fillRect(ix + iw - 4, iy + 2, 2, ih - 4);
      }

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

    function addHit(x, y, w, h, onClick, enabled, tooltip, meta) {
      const m = meta || {};
      ui.hits.push({
        x: Math.round(x),
        y: Math.round(y),
        w: Math.round(w),
        h: Math.round(h),
        onClick,
        enabled: enabled !== false,
        tooltip: tooltip || null,
        dragKind: m.dragKind || null,
        dragIndex: m.dragIndex !== undefined ? m.dragIndex : -1,
        isBackdrop: !!m.isBackdrop
      });
    }

    function drawDropMarker(x, y, h) {
      const ix = Math.round(x);
      const iy = Math.round(y);
      const ih = Math.round(h);
      ctx.save();
      ctx.fillStyle = 'rgba(6, 10, 18, 0.72)';
      ctx.fillRect(ix - 2, iy - 2, 6, ih + 4);
      ctx.fillStyle = P.gold;
      ctx.fillRect(ix - 1, iy, 3, ih);
      // Top and bottom pixel caps
      ctx.fillRect(ix - 4, iy - 3, 9, 4);
      ctx.fillRect(ix - 4, iy + ih - 1, 9, 4);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(ix, iy + 1, 1, ih - 2);
      ctx.restore();
    }

    function drawJokerCopyArc(fromX, toX, topY, active) {
      const fx = Math.round(fromX);
      const tx = Math.round(toX);
      const ty = Math.round(topY);
      const archY = Math.max(20, ty - 7);
      const col = active ? '#38bdf8' : '#fb7185';
      ctx.save();
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(fx, ty - 1);
      ctx.lineTo(fx, archY);
      ctx.lineTo(tx, archY);
      ctx.lineTo(tx, ty - 3);
      ctx.stroke();
      ctx.setLineDash([]);
      // Arrowhead pointing down onto target joker
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(tx, ty + 2);
      ctx.lineTo(tx - 4, ty - 4);
      ctx.lineTo(tx + 4, ty - 4);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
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
        size: fitFontSize(label, w - 10, sz, 10, o.bold !== false),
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

    function buildCardTooltip(card, debuffed) {
      const D = PJ.DATA;
      const lines = [];
      if (card.enhancement && D.ENHANCEMENTS && D.ENHANCEMENTS[card.enhancement]) {
        const e = D.ENHANCEMENTS[card.enhancement];
        lines.push('【' + e.name + '】' + e.desc);
      }
      if (card.edition && D.EDITIONS && D.EDITIONS[card.edition]) {
        const ed = D.EDITIONS[card.edition];
        lines.push('【' + ed.name + '】' + ed.desc);
      }
      if (card.seal && D.SEALS && D.SEALS[card.seal]) {
        const sl = D.SEALS[card.seal];
        lines.push('【' + sl.name + '】' + sl.desc);
      }
      if (card.extraChips > 0) {
        lines.push('永久额外筹码: +' + card.extraChips);
      }
      if (debuffed) {
        lines.push('已被 Boss 削弱：不提供筹码且不触发花色小丑');
      }
      if (lines.length === 0) return null;
      const title =
        card.enhancement === 'stone'
          ? '石头牌'
          : D.rankLabel(card.rank) + D.SUIT_SYMBOLS[card.suit] + (debuffed ? ' (已削弱)' : '');
      return { title, lines };
    }

    function drawTopControls(game) {
      const TC = L.TOP_CONTROLS;
      const speedLabel = '速度 x' + game.speed;
      button(TC.speed.x, TC.speed.y, TC.speed.w, TC.speed.h, speedLabel, {
        bg: game.speed > 1 ? '#c26d0a' : '#2a3444',
        hoverBg: '#ea8c14',
        size: 11,
        pulseKey: 'speed',
        onClick: () => game.api.cycleSpeed(),
        tooltip: {
          title: '游戏加速 (快捷键 F)',
          lines: ['点击循环切换 x1 / x2 / x4 / x8', '计分动画期间按 Space 立即跳过']
        }
      }, game);

      const muted = PJ.AUDIO.isMuted();
      const acfg = typeof PJ.AUDIO.getConfig === 'function' ? PJ.AUDIO.getConfig() : null;
      button(TC.audio.x, TC.audio.y, TC.audio.w, TC.audio.h, muted ? '静音' : '音效', {
        bg: muted ? '#3f4756' : '#1d5bbf',
        hoverBg: muted ? '#566074' : '#2563eb',
        size: 11,
        pulseKey: 'audio',
        onClick: () => PJ.AUDIO.toggleMute(),
        tooltip: {
          title: '声音总开关 (快捷键 M)',
          lines: acfg
            ? [
                muted ? '当前已静音，点击一键恢复' : 'BGM: ' + acfg.bgmLabel + '  ·  音效: ' + acfg.sfxLabel,
                '在「菜单」中可分别调节背景音乐与音效档位'
              ]
            : [muted ? '当前已静音，点击开启' : '当前开启复古像素音效']
        }
      }, game);

      if (game.state !== 'title') {
        button(TC.menu.x, TC.menu.y, TC.menu.w, TC.menu.h, '菜单', {
          bg: game.showMenu ? P.gold : '#2a3444',
          hoverBg: game.showMenu ? '#fde68a' : '#404e64',
          color: game.showMenu ? '#0f172a' : P.textMain,
          size: 11,
          pulseKey: 'menu',
          onClick: () => game.api.toggleMenu(),
          tooltip: {
            title: '游戏菜单与音画设置 (Esc)',
            lines: ['暂停 · 重开 · BGM/音效 · 动效/CRT/花色']
          }
        }, game);
      }
    }

    function drawSidebar(game) {
      const R = L.sidebarRects();
      const info = game.api.getBlindInfo(game.blindIdx);
      const bumps = game.vfx ? game.vfx.bumps : {};
      const reduced = !!(game.settings && game.settings.reducedMotion);

      // Framed metallic dock
      ctx.fillStyle = '#121822';
      ctx.fillRect(0, 0, L.SIDEBAR.w, H);
      ctx.fillStyle = '#1c2432';
      ctx.fillRect(2, 2, L.SIDEBAR.w - 5, H - 4);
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
      text('奖励 $' + info.reward, R.blindBox.x + 48, R.blindBox.y + 30, { size: 12, color: P.gold });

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

      // Scoring Instrument Panel
      const onFire = !!(game.vfx && game.vfx.onFire);
      drawPanel(R.scoreBox.x, R.scoreBox.y, R.scoreBox.w, R.scoreBox.h, {
        bg: onFire ? '#2b1815' : P.panelBgAlt,
        border: onFire ? '#f97316' : '#475569'
      });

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

      // Chips Box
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

      // Mult Box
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

      // Hands & Discards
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

      // Money Panel + dynamic 5 or 10 interest pips (seed_money!)
      const mScale = 1 + (bumps.money || 0) * 0.1;
      const maxInt = game.api.getMaxInterest();
      const interestCount = Math.min(maxInt, Math.floor(game.money / 5));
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
      text('利息', -86, 9, { size: 10, color: P.textMuted, align: 'left' });
      const pipStep = maxInt > 5 ? 12 : 16;
      const pipW = maxInt > 5 ? 8 : 10;
      const startPipX = maxInt > 5 ? -52 : -26;
      for (let ip = 0; ip < maxInt; ip++) {
        const px = startPipX + ip * pipStep;
        const py = 11;
        ctx.fillStyle = '#090c12';
        ctx.fillRect(px - 1, py - 1, pipW, 8);
        ctx.fillStyle = ip < interestCount ? '#ffd166' : '#334155';
        ctx.fillRect(px, py, pipW - 2, 6);
        if (ip < interestCount) {
          ctx.fillStyle = '#fef9c3';
          ctx.fillRect(px + 1, py + 1, 2, 2);
        }
      }
      ctx.restore();

      // Boss Effect / Stats
      if (info.boss) {
        drawPanel(R.infoBox.x, R.infoBox.y, R.infoBox.w, R.infoBox.h, {
          bg: '#2b121b',
          border: '#e63946'
        });
        text('Boss 效果', R.infoBox.x + 10, R.infoBox.y + 6, { size: 11, color: '#ff758f', bold: true });
        const bossLines = wrapText(info.boss.desc, R.infoBox.w - 20, 12, false);
        for (let i = 0; i < Math.min(2, bossLines.length); i++) {
          text(bossLines[i], R.infoBox.x + 10, R.infoBox.y + 23 + i * 15, { size: 12, color: P.textMain });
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

      // Split Bottom Row: Hand Table + Master Deck Inspector (available everywhere!)
      button(R.handBtn.x, R.handBtn.y, 96, R.handBtn.h, '牌型表', {
        bg: '#2c374b',
        hoverBg: '#3e4e68',
        size: 13,
        onClick: () => {
          game.showDeckOverlay = false;
          game.showHandTable = !game.showHandTable;
          PJ.AUDIO.select(true);
        }
      }, game);

      button(R.handBtn.x + 104, R.handBtn.y, 96, R.handBtn.h, '牌组 ' + game.masterDeck.length, {
        bg: '#26384d',
        hoverBg: '#35506e',
        size: 13,
        onClick: () => {
          game.showHandTable = false;
          game.api.toggleDeckOverlay(game.state === 'play' ? 'remaining' : 'full');
        },
        tooltip: {
          title: '查看当前牌组 (' + game.masterDeck.length + '张)',
          lines: ['随时查看花色点数分布、增强与蜡封统计']
        }
      }, game);
    }

    function drawJokerBar(game) {
      const D = PJ.DATA;
      const JB = L.JOKER_BAR;
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const modalOpen = game.showMenu || game.showHandTable || game.showDeckOverlay;
      const maxJ = game.api.getMaxJokers();
      const totalSlots = Math.max(5, game.jokers.length);
      const drag = ui.drag && ui.drag.kind === 'joker' ? ui.drag : null;

      drawPanel(JB.x, JB.y, JB.w, JB.h, {
        bg: 'rgba(15, 22, 34, 0.78)',
        border: maxJ > 5 ? '#a855f7' : '#3b4a62'
      });
      text('小丑栏  ' + game.jokers.length + ' / ' + maxJ, JB.x + 12, JB.y + 3, {
        size: 10,
        color: maxJ > 5 ? '#d8b4fe' : P.textSub,
        bold: true
      });
      if (game.jokers.length > 0 && game.phase !== 'busy') {
        text(drag ? '松手换位 · Esc 取消' : '点击选中 · 拖拽可直接换位', JB.x + JB.w - 12, JB.y + 3, {
          size: 10,
          color: drag ? P.gold : P.textMuted,
          align: 'right'
        });
      }

      // Recessed empty slots (5 base slots)
      for (let i = 0; i < 5; i++) {
        const slot = L.jokerSlotPos(i, 5);
        drawPanel(slot.x, slot.y, slot.w, slot.h, {
          bg: 'rgba(9, 13, 22, 0.62)',
          border: '#263245',
          shadow: false,
          bevel: false
        });
        if (i >= game.jokers.length && totalSlots <= 5) {
          text(String(i + 1), slot.cx, slot.cy, {
            size: 14,
            color: 'rgba(148, 163, 184, 0.22)',
            align: 'center',
            baseline: 'middle',
            shadow: false
          });
        }
      }

      // Topmost hover check right-to-left (handles compressed >5 negative joker overflow cleanly!)
      let hovJokerIdx = -1;
      if (!modalOpen && !drag && game.phase !== 'busy') {
        for (let i = game.jokers.length - 1; i >= 0; i--) {
          const jk = game.jokers[i];
          const slot = L.jokerSlotPos(i, totalSlots);
          const drawX = jk.x !== undefined ? jk.x : slot.x;
          if (isHoveredRect(drawX, slot.y, slot.w, slot.h)) {
            hovJokerIdx = i;
            break;
          }
        }
      }

      // Resolve Blueprint / Brainstorm copy metadata (using live poker engine rules)
      const copyInfos = [];
      let copyArc = null;
      let copyTargetIdx = -1;
      for (let i = 0; i < game.jokers.length; i++) {
        const ci = PJ.POKER && PJ.POKER.resolveCopyInfo ? PJ.POKER.resolveCopyInfo(game.jokers, i) : null;
        copyInfos.push(ci);
        if (ci && ci.isCopyJoker && ci.active && ci.targetIndex >= 0) {
          const focused = i === hovJokerIdx || i === game.selectedJokerIdx;
          if (focused && !drag) {
            copyTargetIdx = ci.targetIndex;
            const sFrom = L.jokerSlotPos(i, totalSlots);
            const sTo = L.jokerSlotPos(ci.targetIndex, totalSlots);
            copyArc = { fromX: sFrom.cx, toX: sTo.cx, topY: sFrom.y, active: true };
          }
        }
      }

      // If actively dragging a copy joker over a candidate drop slot, highlight its future target!
      if (drag && drag.index >= 0 && drag.index < game.jokers.length) {
        const simList = game.jokers.slice();
        const moved = simList.splice(drag.index, 1)[0];
        simList.splice(drag.dropIndex, 0, moved);
        const simCi = PJ.POKER && PJ.POKER.resolveCopyInfo ? PJ.POKER.resolveCopyInfo(simList, drag.dropIndex) : null;
        if (simCi && simCi.isCopyJoker && simCi.active && simCi.targetIndex >= 0) {
          const realTargetObj = simList[simCi.targetIndex];
          const origTargetIdx = game.jokers.indexOf(realTargetObj);
          if (origTargetIdx >= 0) {
            copyTargetIdx = origTargetIdx;
            const sTo = L.jokerSlotPos(origTargetIdx, totalSlots);
            copyArc = { fromX: drag.x + L.JOKER_W / 2, toX: sTo.cx, topY: sTo.y, active: true };
          }
        }
      }

      const drawOneJoker = (i) => {
        const jk = game.jokers[i];
        const def = D.JOKER_MAP[jk.id];
        const rar = D.RARITY_INFO[def.rarity];
        const sellVal = game.api.getJokerSellValue(jk);
        const slot = L.jokerSlotPos(i, totalSlots);
        const drawX = jk.x !== undefined ? jk.x : slot.x;

        // Dragged card leaves a subtle dashed placeholder at its source slot
        if (drag && drag.index === i) {
          ctx.save();
          ctx.fillStyle = 'rgba(255, 209, 102, 0.08)';
          ctx.fillRect(slot.x + 2, slot.y + 2, slot.w - 4, slot.h - 4);
          ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(slot.x + 2, slot.y + 2, slot.w - 4, slot.h - 4);
          ctx.restore();
          return;
        }

        const sel = game.selectedJokerIdx === i;
        const hov = i === hovJokerIdx;
        const sx = jk.shake > 0 && !reduced ? Math.round((Math.random() - 0.5) * 6) : 0;
        const sy = jk.shake > 0 && !reduced ? Math.round((Math.random() - 0.5) * 6) : 0;
        const sc = (jk.scale || 1) * (hov ? 1.04 : 1);
        let live = typeof def.liveLabel === 'function' ? def.liveLabel(jk, game) : null;
        let liveCol = null;
        let liveBg = null;

        const ci = copyInfos[i];
        const tipLines = [def.desc];
        if (ci && ci.isCopyJoker) {
          if (ci.active && ci.targetDef) {
            live = '→' + ci.targetDef.short;
            liveCol = '#38bdf8';
            liveBg = 'rgba(12, 39, 59, 0.92)';
            tipLines.unshift('当前生效：正在复制「' + ci.targetDef.name + '」');
          } else if (ci.reason === 'incompatible' && ci.targetDef) {
            live = '不兼容';
            liveCol = '#fca5a5';
            liveBg = 'rgba(69, 10, 10, 0.92)';
            tipLines.unshift('未生效：目标「' + ci.targetDef.name + '」无法被复制');
          } else {
            live = '未复制';
            liveCol = '#fca5a5';
            liveBg = 'rgba(69, 10, 10, 0.92)';
            tipLines.unshift(
              ci.reason === 'cycle'
                ? '未生效：蓝图与头脑风暴互相循环'
                : def.copyMode === 'right'
                ? '未生效：请将有效小丑放到本牌右侧'
                : '未生效：最左侧不能是本牌自身'
            );
          }
        }

        ctx.save();
        ctx.translate(drawX + slot.w / 2 + sx, slot.y + slot.h / 2 + sy + (sel ? -4 : hov ? -2 : 0));
        if (jk.rot) ctx.rotate(jk.rot);
        ctx.scale(sc, sc);
        PJ.ART.drawJokerCard(ctx, jk.id, -slot.w / 2, -slot.h / 2, slot.w, slot.h, {
          selected: sel,
          hovered: hov,
          copyTargetHighlight: i === copyTargetIdx,
          flash: jk.flash,
          edition: jk.edition,
          liveBadge: live,
          liveBadgeColor: liveCol,
          liveBadgeBg: liveBg,
          time: game.realTime,
          reducedMotion: reduced,
          fontStack: FONT_STACK
        });
        ctx.restore();

        if (jk.edition && D.EDITIONS[jk.edition]) {
          tipLines.push('版本【' + D.EDITIONS[jk.edition].name + '】: ' + D.EDITIONS[jk.edition].desc);
        }
        if (live && !(ci && ci.isCopyJoker)) tipLines.push('当前累计: ' + live);
        tipLines.push('售价: $' + sellVal + ' (点击选中或直接拖拽换位)');

        addHit(
          drawX,
          slot.y,
          slot.w,
          slot.h,
          () => game.api.selectOwnedJoker(i),
          game.phase !== 'busy',
          sel ? null : { title: def.name + '  [' + rar.name + ']', lines: tipLines },
          { dragKind: 'joker', dragIndex: i }
        );
      };

      for (let i = 0; i < game.jokers.length; i++) {
        if (i !== hovJokerIdx) drawOneJoker(i);
      }
      if (hovJokerIdx >= 0) drawOneJoker(hovJokerIdx);

      if (drag && drag.showMarker) {
        drawDropMarker(drag.markerX, drag.markerY, drag.markerH);
      }
      if (copyArc) {
        drawJokerCopyArc(copyArc.fromX, copyArc.toX, copyArc.topY, copyArc.active);
      }
    }

    function drawConsumableBar(game) {
      const CB = L.CONSUMABLE_BAR;
      const maxC = game.api.getMaxConsumables();
      const modalOpen = game.showMenu || game.showHandTable || game.showDeckOverlay;
      const reduced = !!(game.settings && game.settings.reducedMotion);

      drawPanel(CB.x, CB.y, CB.w, CB.h, {
        bg: 'rgba(18, 16, 32, 0.84)',
        border: '#6d28d9'
      });
      text('消耗品  ' + game.consumables.length + ' / ' + maxC, CB.x + 8, CB.y + 4, {
        size: 10,
        color: '#d8b4fe',
        bold: true
      });

      for (let i = 0; i < maxC; i++) {
        const slot = L.consumableSlotPos(i, maxC);
        drawPanel(slot.x, slot.y, slot.w, slot.h, {
          bg: 'rgba(9, 10, 20, 0.65)',
          border: '#31234a',
          shadow: false,
          bevel: false
        });

        if (i < game.consumables.length) {
          const item = game.consumables[i];
          const def = game.api.getConsumableDef(item);
          const sel = game.selectedConsumableIdx === i;
          const hov = !modalOpen && game.phase !== 'busy' && isHoveredRect(slot.x, slot.y, slot.w, slot.h);
          const dy = sel ? -3 : hov ? -2 : 0;

          if (item.kind === 'tarot') {
            PJ.ART.drawTarotCard(ctx, item.id, slot.x, slot.y + dy, slot.w, slot.h, { selected: sel, hovered: hov, fontStack: FONT_STACK });
          } else if (item.kind === 'spectral') {
            PJ.ART.drawSpectralCard(ctx, item.id, slot.x, slot.y + dy, slot.w, slot.h, { selected: sel, hovered: hov, fontStack: FONT_STACK });
          } else if (item.kind === 'planet') {
            PJ.ART.drawPlanetCard(ctx, def.handId, slot.x, slot.y + dy, slot.w, slot.h, { hovered: hov, time: game.realTime, reducedMotion: reduced, fontStack: FONT_STACK });
          }

          const sellVal = Math.max(1, Math.floor(((def && def.cost) || 3) / 2));
          const kindLabel = item.kind === 'tarot' ? '塔罗牌' : item.kind === 'spectral' ? '幻灵牌' : '星球牌';
          addHit(
            slot.x,
            slot.y,
            slot.w,
            slot.h,
            () => game.api.selectConsumable(i),
            game.phase !== 'busy',
            sel
              ? null
              : {
                  title: (def ? def.name : item.id) + ' [' + kindLabel + ']',
                  lines: [def ? def.desc : '', '点击选中使用或卖出 ($' + sellVal + ')']
                }
          );
        }
      }
    }

    function drawJokerActionBar(game) {
      if (game.state === 'title') return;
      if (game.selectedJokerIdx < 0 || game.selectedJokerIdx >= game.jokers.length || game.phase === 'busy') return;

      const jk = game.jokers[game.selectedJokerIdx];
      const sellVal = game.api.getJokerSellValue(jk);
      const bar = L.jokerActionBarRect(game.selectedJokerIdx, Math.max(5, game.jokers.length));

      ctx.fillStyle = 'rgba(3, 6, 12, 0.72)';
      ctx.fillRect(bar.x + 3, bar.y + 5, bar.w, bar.h);

      ctx.fillStyle = P.gold;
      ctx.beginPath();
      ctx.moveTo(bar.pointerX, bar.y - 6);
      ctx.lineTo(bar.pointerX - 6, bar.y);
      ctx.lineTo(bar.pointerX + 6, bar.y);
      ctx.closePath();
      ctx.fill();

      drawPanel(bar.x, bar.y, bar.w, bar.h, { bg: '#161f2e', border: P.gold, shadow: false });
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

    function drawConsumableActionBar(game) {
      if (game.state === 'title') return;
      const idx = game.selectedConsumableIdx;
      if (idx < 0 || idx >= game.consumables.length || game.phase === 'busy') return;

      const item = game.consumables[idx];
      const def = game.api.getConsumableDef(item);
      const sellVal = Math.max(1, Math.floor(((def && def.cost) || 3) / 2));
      const canUse = game.api.canUseSelectedConsumable();
      const bar = L.consumableActionBarRect(idx, game.api.getMaxConsumables());

      ctx.fillStyle = 'rgba(3, 6, 12, 0.72)';
      ctx.fillRect(bar.x + 3, bar.y + 5, bar.w, bar.h);

      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.moveTo(bar.pointerX, bar.y - 6);
      ctx.lineTo(bar.pointerX - 6, bar.y);
      ctx.lineTo(bar.pointerX + 6, bar.y);
      ctx.closePath();
      ctx.fill();

      drawPanel(bar.x, bar.y, bar.w, bar.h, { bg: '#1e1633', border: '#c084fc', shadow: false });
      addHit(bar.x, bar.y, bar.w, bar.h, () => {}, true);

      let useTip = null;
      if (!canUse && def) {
        if (def.targetType === 'cards') {
          useTip = { title: '需要选牌目标', lines: ['请在对局中先选中 ' + (def.minSel === def.maxSel ? def.minSel : def.minSel + '-' + def.maxSel) + ' 张手牌'] };
        } else if (def.targetType === 'joker') {
          useTip = { title: '需要目标小丑', lines: ['需要至少拥有 1 张无版本小丑牌'] };
        } else if (def.targetType === 'hand_any') {
          useTip = { title: '仅限对局中使用', lines: ['进入盲注发牌后即可使用'] };
        }
      }

      button(bar.x + 6, bar.y + 4, 66, 26, '使用', {
        bg: '#7c3aed',
        hoverBg: '#8b5cf6',
        size: 12,
        enabled: canUse,
        onClick: () => game.api.useSelectedConsumable(),
        tooltip: useTip
      }, game);

      button(bar.x + 78, bar.y + 4, 64, 26, '卖 $' + sellVal, {
        bg: '#b91c1c',
        hoverBg: '#dc2626',
        size: 12,
        onClick: () => game.api.sellSelectedConsumable()
      }, game);
    }

    function drawTitle(game) {
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const t = game.realTime;

      ctx.strokeStyle = 'rgba(255, 209, 102, 0.22)';
      ctx.lineWidth = 2;
      ctx.strokeRect(20, 20, W - 40, H - 40);

      if (typeof window !== 'undefined' && window.PJ_HUB_URL) {
        button(32, 28, 86, 30, '‹ 大厅', {
          bg: '#243044',
          hoverBg: '#364763',
          size: 13,
          onClick: () => { window.location.href = window.PJ_HUB_URL; },
          tooltip: { title: '返回小游戏厅', lines: ['回到大厅选择其他小游戏'] }
        }, game);
      }

      const showcase = ['blueprint', 'hanging_chad', 'joker', 'baron', 'cavendish'];
      const showcaseEd = ['foil', null, null, 'holo', 'poly'];
      for (let i = 0; i < showcase.length; i++) {
        const norm = (i - 2) / 2;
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
          edition: showcaseEd[i],
          time: t,
          reducedMotion: reduced,
          fontStack: FONT_STACK
        });
        ctx.restore();
      }

      const titleY = 236;
      text('像素小丑牌', W / 2 + 4, titleY + 4, { size: 46, color: '#4c1125', align: 'center', bold: true, shadow: false });
      text('像素小丑牌', W / 2, titleY, { size: 46, color: P.gold, align: 'center', bold: true, shadowColor: '#090c12', shadowOffset: 3 });

      drawPanel(W / 2 - 110, 294, 220, 28, { bg: 'rgba(18, 26, 40, 0.88)', border: '#38bdf8', shadow: false });
      text('PIXEL JOKER · FULL BUILD', W / 2, 308, { size: 13, color: '#7dd3fc', align: 'center', baseline: 'middle', bold: true });

      text('56 张小丑 · 塔罗/幻灵改牌 · 卡包优惠券 · 挑战 8 底注', W / 2, 338, { size: 15, color: '#e2e8f0', align: 'center' });

      const summary = game.api.getSavedSummary ? game.api.getSavedSummary() : null;
      const tb = L.titleButtons(!!summary);
      if (summary && tb.resume) {
        button(tb.resume.x, tb.resume.y, tb.resume.w, tb.resume.h, '继续对局', {
          bg: '#15803d',
          hoverBg: '#16a34a',
          border: P.gold,
          size: 19,
          bold: true,
          hotkey: 'Enter',
          onClick: () => {
            PJ.AUDIO.unlock();
            game.api.resumeSavedRun();
          },
          tooltip: {
            title: '继续上次自动保存的对局',
            lines: [
              '进度: Ante ' + summary.ante + (summary.endless ? ' (无尽)' : '/8') + ' · $' + summary.money,
              '阵容: ' + summary.jokerCount + ' 张小丑 · ' + summary.deckCount + ' 张牌组'
            ]
          }
        }, game);

        const subText = 'Ante ' + summary.ante + (summary.endless ? '(无尽)' : '/8') + ' · $' + summary.money + ' · ' + summary.jokerCount + '小丑';
        text(subText, tb.resume.x + tb.resume.w / 2, tb.resume.y + tb.resume.h + 8, {
          size: 11,
          color: '#86efac',
          align: 'center',
          bold: true
        });

        button(tb.newRun.x, tb.newRun.y, tb.newRun.w, tb.newRun.h, '新开一局', {
          bg: '#1d5bbf',
          hoverBg: '#2563eb',
          border: '#60a5fa',
          size: 17,
          bold: true,
          onClick: () => {
            PJ.AUDIO.unlock();
            game.api.startNewRun();
          },
          tooltip: {
            title: '开启全新一局',
            lines: ['将覆盖当前自动存档']
          }
        }, game);
      } else {
        button(tb.start.x, tb.start.y, tb.start.w, tb.start.h, '开始游戏', {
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
      }

      text('快捷键：Enter 开始/出牌 · 1-8 选牌 · 拖拽换位 · D 弃牌 · F 变速 · M 静音 · Esc 菜单', W / 2, 478, {
        size: 12,
        color: P.textMuted,
        align: 'center'
      });
    }

    function drawBlindSelect(game) {
      const D = PJ.DATA;
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const tc = L.tableCenter();

      text('选择盲注 — Ante ' + game.ante + (game.endless ? ' (无尽)' : ' / 8'), 250, 148, {
        size: 19,
        color: P.gold,
        bold: true
      });

      // Queued active skip tags on top right of Blind Select
      if (game.activeTags.length > 0) {
        text('待触发标签:', 620, 152, { size: 11, color: P.textMuted });
        for (let t = 0; t < Math.min(5, game.activeTags.length); t++) {
          const tid = game.activeTags[t];
          const tDef = D.SKIP_TAG_MAP && D.SKIP_TAG_MAP[tid];
          const tx = 690 + t * 50;
          if (tDef) {
            PJ.ART.drawSkipTagBadge(ctx, tid, tx, 146, 2);
            addHit(tx, 146, 24, 24, () => {}, true, { title: tDef.name, lines: [tDef.desc] });
          }
        }
      }

      for (let i = 0; i < 3; i++) {
        const info = game.api.getBlindInfo(i);
        const rect = L.blindCardRect(i);
        const isCurrent = i === game.blindIdx;
        const isPassed = i < game.blindIdx;
        const isBoss = i === 2;
        const floatY = isCurrent ? -6 + (reduced ? 0 : Math.round(Math.sin(game.realTime * 3) * 2)) : 0;
        const by = rect.y + floatY;

        drawPanel(rect.x, by, rect.w, rect.h, {
          bg: isCurrent ? (isBoss ? '#2c1420' : '#222d3f') : '#151b26',
          border: isCurrent ? (isBoss ? '#ff4d6d' : P.gold) : isPassed ? '#2c3648' : '#3d4a5f'
        });

        const bannerBg = isPassed ? '#262e3d' : isBoss ? '#991b1b' : i === 1 ? '#b45309' : '#1d4ed8';
        ctx.fillStyle = bannerBg;
        ctx.fillRect(rect.x + 4, by + 4, rect.w - 8, 32);
        text(info.name, rect.cx, by + 20, {
          size: fitFontSize(info.name, rect.w - 20, 15, 12, true),
          color: isPassed ? '#94a3b8' : '#ffffff',
          align: 'center',
          baseline: 'middle',
          bold: true
        });

        ctx.save();
        if (isPassed) ctx.globalAlpha = 0.45;
        PJ.ART.drawBlindToken(ctx, info.kind, rect.cx - 21, by + 46, 3);
        ctx.restore();

        drawPanel(rect.x + 18, by + 100, rect.w - 36, 52, {
          bg: 'rgba(9, 13, 22, 0.65)',
          border: isPassed ? '#263042' : '#38465c',
          shadow: false,
          bevel: false
        });
        text('目标分数', rect.cx, by + 107, { size: 11, color: isPassed ? '#64748b' : P.textMuted, align: 'center' });
        const tStr = formatNum(info.target);
        text(tStr, rect.cx, by + 132, {
          size: fitFontSize(tStr, rect.w - 48, 21, 14, true),
          color: isPassed ? '#64748b' : P.gold,
          align: 'center',
          baseline: 'middle',
          bold: true
        });

        text('通关奖励  $' + info.reward, rect.cx, by + 162, {
          size: 13,
          color: isPassed ? '#64748b' : P.green,
          align: 'center',
          bold: true
        });

        if (info.boss) {
          const lines = wrapText(info.boss.desc, rect.w - 28, 12, false);
          for (let li = 0; li < Math.min(2, lines.length); li++) {
            text(lines[li], rect.cx, by + 186 + li * 16, {
              size: 12,
              color: isPassed ? '#64748b' : '#fda4af',
              align: 'center'
            });
          }
        } else {
          text(i === 0 ? '热身底注 · 标准规则' : '进阶底注 · 目标提升 1.5×', rect.cx, by + 186, {
            size: 11,
            color: isPassed ? '#475569' : P.textMuted,
            align: 'center'
          });
        }

        if (isCurrent) {
          button(rect.x + 22, by + 216, rect.w - 44, 38, isBoss ? '挑战 Boss' : '开始挑战', {
            bg: isBoss ? '#c92a42' : '#1d5bbf',
            hoverBg: isBoss ? '#ef4444' : '#2563eb',
            border: P.gold,
            size: 15,
            bold: true,
            onClick: () => game.api.startBlind(i)
          }, game);

          // Skip Blind + Tag button on Small & Big Blind!
          if (!isBoss && info.skipTag && D.SKIP_TAG_MAP && D.SKIP_TAG_MAP[info.skipTag]) {
            const tag = D.SKIP_TAG_MAP[info.skipTag];
            button(rect.x + 22, by + 266, rect.w - 44, 36, '跳过 → ' + tag.name, {
              bg: '#2b1e3e',
              hoverBg: '#3f2b5c',
              border: tag.color,
              color: '#f8fafc',
              size: 12,
              onClick: () => game.api.skipBlind(i),
              tooltip: {
                title: '跳过盲注 · 获得 ' + tag.name,
                lines: [tag.desc, '跳过本盲注不会进入商店']
              }
            }, game);
          }
        } else if (isPassed) {
          const wasSkipped = !!(game.skippedBlinds && game.skippedBlinds[i]);
          ctx.save();
          ctx.translate(rect.cx, by + 258);
          ctx.rotate(-0.12);
          drawPanel(-50, -16, 100, 32, {
            bg: wasSkipped ? '#2b2012' : '#16261e',
            border: wasSkipped ? '#f59e0b' : '#4ade80',
            shadow: false
          });
          text(wasSkipped ? '已跳过' : '已击败', 0, 1, {
            size: 14,
            color: wasSkipped ? '#fcd34d' : '#4ade80',
            align: 'center',
            baseline: 'middle',
            bold: true
          });
          ctx.restore();
        } else {
          if (!isBoss && info.skipTag && D.SKIP_TAG_MAP && D.SKIP_TAG_MAP[info.skipTag]) {
            const tag = D.SKIP_TAG_MAP[info.skipTag];
            PJ.ART.drawSkipTagBadge(ctx, tag.id, rect.cx - 48, by + 252, 2);
            text('可跳: ' + tag.short, rect.cx + 12, by + 264, { size: 11, color: '#64748b', align: 'center', baseline: 'middle' });
          } else {
            text('待解锁', rect.cx, by + 264, { size: 13, color: '#64748b', align: 'center', baseline: 'middle' });
          }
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
        drawPanel(dp.x, dp.y, dp.w, dp.h, { bg: 'rgba(10, 15, 24, 0.5)', border: '#334155', shadow: false });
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
      text(game.deck.length + '/' + game.masterDeck.length + ' 牌库', dp.cx, dp.y + dp.h + 18, {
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
        () => game.api.toggleDeckOverlay('remaining'),
        true,
        {
          title: '剩余牌库 (' + game.deck.length + '/' + game.masterDeck.length + ')',
          lines: ['点击查看剩余花色、点数与增强分布']
        }
      );
    }

    function isDeathPreviewActive(game, selSet) {
      if (!selSet || selSet.size !== 2) return false;
      if (game.state === 'play') {
        const idx = game.selectedConsumableIdx;
        if (idx >= 0 && idx < game.consumables.length) {
          const item = game.consumables[idx];
          if (item && item.kind === 'tarot' && item.id === 'death') return true;
        }
      } else if (game.state === 'pack' && game.packState && game.packState.needsHand) {
        const idx = game.selectedConsumableIdx;
        if (idx >= 0 && idx < game.consumables.length && game.consumables[idx].id === 'death') return true;
        return game.packState.options.some((o) => !o.picked && o.kind === 'tarot' && o.id === 'death');
      }
      return false;
    }

    function drawDeathBridge(cards, selSet) {
      const selCards = cards.filter((c) => selSet.has(c.id)).sort((a, b) => a.tx - b.tx);
      if (selCards.length !== 2) return;
      const left = selCards[0];
      const right = selCards[1];
      const lx = Math.round(left.x + L.CARD_W / 2);
      const rx = Math.round(right.x + L.CARD_W / 2);
      const ly = Math.round(left.y - 16);
      const ry = Math.round(right.y - 16);
      const bridgeY = Math.min(ly, ry) - 22;

      ctx.save();
      // Connecting purple-gold arch from right (source) to left (overwritten)
      ctx.strokeStyle = '#c084fc';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(rx, ry - 6);
      ctx.lineTo(rx, bridgeY);
      ctx.lineTo(lx, bridgeY);
      ctx.lineTo(lx, ly - 8);
      ctx.stroke();

      // Downward arrowhead into left card
      ctx.fillStyle = '#fb7185';
      ctx.beginPath();
      ctx.moveTo(lx, ly - 5);
      ctx.lineTo(lx - 5, ly - 12);
      ctx.lineTo(lx + 5, ly - 12);
      ctx.closePath();
      ctx.fill();

      // Center pill explaining direction
      const midX = Math.round((lx + rx) / 2);
      drawPanel(midX - 54, bridgeY - 10, 108, 20, { bg: '#2e1065', border: P.gold, shadow: false, bevel: false });
      text('◀ 变成右侧牌', midX, bridgeY, { size: 10, color: P.gold, align: 'center', baseline: 'middle', bold: true });

      // Left card tag ("将被覆写")
      drawPanel(lx - 32, ly - 7, 64, 17, { bg: '#7f1d1d', border: '#fca5a5', shadow: false, bevel: false });
      text('将被覆写', lx, ly + 1.5, { size: 10, color: '#ffffff', align: 'center', baseline: 'middle', bold: true });

      // Right card tag ("复制来源")
      drawPanel(rx - 32, ry - 7, 64, 17, { bg: '#14532d', border: '#86efac', shadow: false, bevel: false });
      text('复制来源', rx, ry + 1.5, { size: 10, color: '#ffffff', align: 'center', baseline: 'middle', bold: true });
      ctx.restore();
    }

    function drawInteractiveHand(game, cards, selSet, boss, allowScoringHint) {
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const hc = !!(game.settings && game.settings.highContrastSuits);
      const modalOpen = game.showMenu || game.showHandTable || game.showDeckOverlay;
      const canClick = game.state === 'pack' || game.phase === 'select';
      const drag = ui.drag && ui.drag.kind === 'hand' ? ui.drag : null;

      let hoveredHandIdx = -1;
      if (!modalOpen && !drag && canClick) {
        for (let i = cards.length - 1; i >= 0; i--) {
          const c = cards[i];
          if (isHoveredRect(c.x, c.y - 6, L.CARD_W, L.CARD_H + 10)) {
            hoveredHandIdx = i;
            break;
          }
        }
      }

      const drawSingle = (i) => {
        const c = cards[i];
        if (drag && drag.index === i) {
          ctx.save();
          ctx.fillStyle = 'rgba(255, 209, 102, 0.08)';
          ctx.fillRect(c.tx + 2, c.ty + 2, L.CARD_W - 4, L.CARD_H - 4);
          ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
          ctx.lineWidth = 2;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(c.tx + 2, c.ty + 2, L.CARD_W - 4, L.CARD_H - 4);
          ctx.restore();
          return;
        }

        const sel = selSet.has(c.id);
        const debuffed = boss ? PJ.POKER.isCardDebuffed(c, boss) : false;
        const hov = i === hoveredHandIdx;
        const scoringHint = allowScoringHint && sel && game.previewScoringIds.has(c.id);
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
          highContrast: hc,
          time: game.realTime,
          reducedMotion: reduced
        });

        addHit(
          c.x,
          drawY,
          L.CARD_W,
          L.CARD_H,
          () => game.api.toggleCard(c.id),
          canClick,
          buildCardTooltip(c, debuffed),
          { dragKind: 'hand', dragIndex: i }
        );
      };

      for (let i = 0; i < cards.length; i++) {
        if (i !== hoveredHandIdx) drawSingle(i);
      }
      if (hoveredHandIdx >= 0) drawSingle(hoveredHandIdx);

      if (drag && drag.showMarker) {
        drawDropMarker(drag.markerX, drag.markerY, drag.markerH);
      }
      if (!drag && isDeathPreviewActive(game, selSet)) {
        drawDeathBridge(cards, selSet);
      }
    }

    function drawPlay(game) {
      const boss = game.api.activeBoss();
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const hc = !!(game.settings && game.settings.highContrastSuits);
      const PS = L.PLAYED_STAGE;

      ctx.save();
      ctx.fillStyle = 'rgba(8, 16, 20, 0.24)';
      ctx.fillRect(PS.x, PS.y, PS.w, PS.h);
      ctx.strokeStyle = game.vfx && game.vfx.onFire ? 'rgba(249, 115, 22, 0.55)' : 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 6]);
      ctx.strokeRect(PS.x + 1, PS.y + 1, PS.w - 2, PS.h - 2);
      ctx.restore();

      if (PJ.FX) PJ.FX.draw(ctx, game, 'cards-under');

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
          highContrast: hc,
          time: game.realTime,
          reducedMotion: reduced
        });
      }

      const statusY = 312;
      if (game.phase === 'busy' && game.pendingOutcome) {
        drawPanel(PS.x + PS.w / 2 - 96, statusY - 12, 192, 24, { bg: 'rgba(15, 23, 42, 0.85)', border: '#64748b', shadow: false });
        text('按 Space 跳过计分动画', PS.x + PS.w / 2, statusY, { size: 12, color: P.textSub, align: 'center', baseline: 'middle' });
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
        if (!isDeathPreviewActive(game, game.selectedIds)) {
          text('已选 ' + game.selectedIds.size + ' 张 · 可出牌/弃牌，或点右上角消耗品改造手牌', PS.x + PS.w / 2, statusY, {
            size: 12,
            color: P.gold,
            align: 'center',
            baseline: 'middle'
          });
        }
      } else if (game.hand.length > 0) {
        text('左键/1-8 选牌 · 拖拽可理牌 · 长按看详情 · 右键取消', PS.x + PS.w / 2, statusY, {
          size: 12,
          color: '#bae6fd',
          align: 'center',
          baseline: 'middle'
        });
      }

      drawInteractiveHand(game, game.hand, game.selectedIds, boss, true);
      drawDeckStack(game);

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
        tooltip: boss && boss.exactFive && game.selectedIds.size !== 5 ? { title: '通灵 Boss 限制', lines: ['必须正好选中 5 张牌才能出牌'] } : null
      }, game);

      button(B.sortRank.x, B.sortRank.y, B.sortRank.w, B.sortRank.h, '按点数', {
        bg: '#2c374b',
        hoverBg: '#3e4e68',
        active: game.sortMode === 'rank',
        activeBg: '#334e70',
        enabled: !busy,
        size: 13,
        onClick: () => { game.api.sortHand('rank'); PJ.AUDIO.select(true); }
      }, game);

      button(B.sortSuit.x, B.sortSuit.y, B.sortSuit.w, B.sortSuit.h, '按花色', {
        bg: '#2c374b',
        hoverBg: '#3e4e68',
        active: game.sortMode === 'suit',
        activeBg: '#334e70',
        enabled: !busy,
        size: 13,
        onClick: () => { game.api.sortHand('suit'); PJ.AUDIO.select(true); }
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

      drawPanel(CP.x, CP.y, CP.w, CP.h, { bg: 'rgba(18, 24, 36, 0.96)', border: P.gold });

      PJ.ART.drawBlindToken(ctx, info.blindKind || 'small', CP.x + 28, CP.y + 18, 2);
      text('过关结算 — ' + info.blindName, cx + 10, CP.y + 24, { size: 20, color: P.green, align: 'center', bold: true });

      const drawRow = (y, label, count, unitColor, amount, threshold) => {
        if (t < threshold) return;
        const a = Math.min(1, (t - threshold) / 0.14);
        ctx.save();
        ctx.globalAlpha = a;
        const slideX = Math.round((1 - a) * 14);
        text(label, CP.x + 36 - slideX, y, { size: 14, color: P.textSub });
        const dots = Math.min(10, count);
        for (let d = 0; d < dots; d++) {
          ctx.fillStyle = unitColor;
          ctx.fillRect(CP.x + 286 + d * 11, y + 4, 8, 8);
        }
        text('$' + amount, CP.x + CP.w - 36 + slideX, y, { size: 16, color: P.gold, align: 'right', bold: true });
        ctx.restore();
      };

      drawRow(CP.y + 76, '盲注基础奖金', info.reward, P.gold, info.reward, 0.06);
      drawRow(CP.y + 108, '剩余出牌 (' + game.handsLeft + ' × $1)', info.handsBonus, P.chips, info.handsBonus, 0.18);
      drawRow(CP.y + 140, '储蓄利息 (上限 $' + game.api.getMaxInterest() + ')', info.interest, P.gold, info.interest, 0.30);
      if (info.extraBonus > 0) {
        drawRow(CP.y + 172, '黄金牌 / 小丑 / 投资标签', Math.min(10, Math.ceil(info.extraBonus / 3)), P.green, info.extraBonus, 0.42);
      }

      if (t >= 0.48) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(CP.x + 32, CP.y + 206, CP.w - 64, 2);
        const pop = Math.min(1, (t - 0.48) / 0.16);
        ctx.save();
        ctx.globalAlpha = pop;
        text('本关合计获得', CP.x + 36, CP.y + 220, { size: 17, color: '#ffffff', bold: true });
        text('$' + info.total, CP.x + CP.w - 36, CP.y + 216, { size: 24, color: '#fde047', align: 'right', bold: true });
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
      const rerollPop = game.shopRerollT > 0 ? 1 - (game.shopRerollT / 0.24) * 0.12 : 1;

      drawPanel(SP.x, SP.y, SP.w, SP.h, { bg: 'rgba(15, 22, 36, 0.94)', border: '#475569' });

      // Header Row
      const flicker = reduced ? 1 : 0.88 + 0.12 * Math.sin(game.realTime * 6);
      drawPanel(SP.x + 12, SP.y + 8, 168, 28, { bg: '#231338', border: P.gold, shadow: false });
      ctx.save();
      ctx.globalAlpha = flicker;
      text('★ 商店 SHOP ★', SP.x + 96, SP.y + 22, { size: 14, color: P.gold, align: 'center', baseline: 'middle', bold: true });
      ctx.restore();

      if (game.vouchers.has('clearance')) {
        drawBox(SP.x + 188, SP.y + 11, 76, 22, '#14532d', '#4ade80');
        text('全场 75 折', SP.x + 226, SP.y + 22, { size: 11, color: '#86efac', align: 'center', baseline: 'middle', bold: true });
      }

      // Place wallet indicator center-left so right-side Consumables action bar never obscures it
      text('持有资金  $' + formatNum(game.money), SP.x + 360, SP.y + 22, {
        size: 15,
        color: P.green,
        align: 'center',
        baseline: 'middle',
        bold: true
      });

      // TOP SHELF: 2 or 3 Main Shop Items (Joker / Tarot / Planet)
      const totalItems = game.shopItems.length;
      for (let i = 0; i < totalItems; i++) {
        const item = game.shopItems[i];
        const sr = L.shopItemRect(i, totalItems);
        const isJoker = item.kind === 'joker';
        const isTarot = item.kind === 'tarot';
        const def = isJoker ? D.JOKER_MAP[item.id] : game.api.getConsumableDef(item);
        const rar = isJoker ? D.RARITY_INFO[def.rarity] : null;
        const borderCol = item.sold ? '#2a3342' : item.free ? '#4ade80' : isJoker ? rar.color : isTarot ? '#a855f7' : '#38bdf8';

        drawPanel(sr.x, sr.y, sr.w, sr.h, { bg: item.sold ? '#141923' : '#20293a', border: borderCol });

        if (item.sold) {
          text('已售出', sr.cx, sr.cy, { size: 15, color: '#64748b', align: 'center', baseline: 'middle', bold: true });
          continue;
        }

        const hovCard = !modalOpen && isHoveredRect(sr.x, sr.y, sr.w, sr.h - 40);
        const cardW = totalItems >= 3 ? 68 : 74;
        const cardH = totalItems >= 3 ? 92 : 100;
        const cx = sr.x + 10 + cardW / 2;
        const cy = sr.y + 10 + cardH / 2;

        ctx.save();
        ctx.translate(cx, cy + (hovCard ? -2 : 0));
        ctx.scale(rerollPop * (hovCard ? 1.03 : 1), rerollPop * (hovCard ? 1.03 : 1));
        if (isJoker) {
          PJ.ART.drawJokerCard(ctx, item.id, -cardW / 2, -cardH / 2, cardW, cardH, {
            hovered: hovCard,
            edition: item.edition,
            time: game.realTime,
            reducedMotion: reduced,
            fontStack: FONT_STACK
          });
        } else if (isTarot) {
          PJ.ART.drawTarotCard(ctx, item.id, -cardW / 2, -cardH / 2, cardW, cardH, { hovered: hovCard, fontStack: FONT_STACK });
        } else {
          PJ.ART.drawPlanetCard(ctx, item.handId, -cardW / 2, -cardH / 2, cardW, cardH, { hovered: hovCard, time: game.realTime, reducedMotion: reduced, fontStack: FONT_STACK });
        }
        ctx.restore();

        // Right-column details
        const infoX = sr.x + 10 + cardW + 10;
        const infoW = sr.w - (cardW + 28);
        text(def.name, infoX, sr.y + 10, {
          size: fitFontSize(def.name, infoW, 14, 11, true),
          color: P.textMain,
          bold: true
        });

        let subLabel = isJoker ? rar.name + '小丑' : isTarot ? '塔罗牌 (入消耗品)' : '星球牌 (立即升级)';
        if (isJoker && item.edition && D.EDITIONS[item.edition]) {
          subLabel += ' · ' + D.EDITIONS[item.edition].name;
        }
        text(subLabel, infoX, sr.y + 29, {
          size: fitFontSize(subLabel, infoW, 11, 9, true),
          color: borderCol,
          bold: true
        });

        const descLines = wrapText(def.desc, infoW, 11, false);
        for (let li = 0; li < Math.min(3, descLines.length); li++) {
          text(descLines[li], infoX, sr.y + 47 + li * 15, { size: 11, color: P.textSub });
        }

        // Buy button along bottom
        let canBuy = game.money >= item.cost;
        let btnLabel = item.free ? '免费领取!' : (item.kind === 'planet' ? '使用 $' : '购买 $') + item.cost;
        if (isJoker) {
          const cap = game.api.getMaxJokers() + (item.edition === 'negative' ? 1 : 0);
          if (game.jokers.length >= cap) { canBuy = false; btnLabel = '小丑槽已满'; }
        } else if (isTarot) {
          if (game.consumables.length >= game.api.getMaxConsumables()) { canBuy = false; btnLabel = '消耗品已满'; }
        }

        button(sr.x + 10, sr.y + sr.h - 38, sr.w - 20, 30, btnLabel, {
          bg: item.free ? '#15803d' : isTarot ? '#7c3aed' : item.kind === 'planet' ? '#0e7490' : '#1d5bbf',
          hoverBg: item.free ? '#16a34a' : isTarot ? '#8b5cf6' : item.kind === 'planet' ? '#0891b2' : '#2563eb',
          enabled: canBuy,
          size: 13,
          onClick: () => game.api.buyShopItem(i),
          tooltip: { title: def.name, lines: [def.desc] }
        }, game);

        addHit(sr.x, sr.y, sr.w, sr.h - 42, () => {}, true, {
          title: def.name + (isJoker && item.edition ? ' [' + D.EDITIONS[item.edition].name + ']' : ''),
          lines: [def.desc, item.free ? '标签免费赠送!' : '价格: $' + item.cost]
        });
      }

      // BOTTOM SHELF: Left Controls | Center Ante Voucher | Right 2 Booster Packs
      const SC = L.shopControlsRects();
      button(SC.reroll.x, SC.reroll.y, SC.reroll.w, SC.reroll.h, '刷新货架  $' + game.rerollCost, {
        bg: '#c26d0a',
        hoverBg: '#ea8c14',
        enabled: game.money >= game.rerollCost,
        size: 14,
        bold: true,
        onClick: () => game.api.rerollShop()
      }, game);

      button(SC.nextRound.x, SC.nextRound.y, SC.nextRound.w, SC.nextRound.h, '下一回合  ▶', {
        bg: '#15803d',
        hoverBg: '#16a34a',
        border: P.gold,
        size: 16,
        bold: true,
        onClick: () => game.api.leaveShop()
      }, game);

      drawPanel(SC.tagsStrip.x, SC.tagsStrip.y, SC.tagsStrip.w, SC.tagsStrip.h, {
        bg: '#131b29',
        border: '#334155',
        shadow: false
      });
      const vList = Array.from(game.vouchers).map((vid) => D.VOUCHER_MAP[vid].name);
      text('优惠券: ' + vList.length + '  ·  标签: ' + game.activeTags.length, SC.tagsStrip.x + SC.tagsStrip.w / 2, SC.tagsStrip.y + 18, {
        size: 11,
        color: P.textSub,
        align: 'center',
        baseline: 'middle'
      });
      addHit(SC.tagsStrip.x, SC.tagsStrip.y, SC.tagsStrip.w, SC.tagsStrip.h, () => {}, true, {
        title: '已拥有永久增益',
        lines: [
          '优惠券: ' + (vList.length ? vList.join(' / ') : '暂无'),
          '待触发标签: ' + (game.activeTags.length ? game.activeTags.map((id) => D.SKIP_TAG_MAP[id].name).join(' / ') : '暂无')
        ]
      });

      // Center Ante Voucher Booth
      const vr = L.shopVoucherRect();
      const sv = game.shopVoucher;
      drawPanel(vr.x, vr.y, vr.w, vr.h, { bg: !sv || sv.sold ? '#141923' : '#261d14', border: !sv || sv.sold ? '#2a3342' : '#f59e0b' });
      text('本底注优惠券', vr.cx, vr.y + 6, { size: 10, color: '#fcd34d', align: 'center', bold: true });
      if (!sv || sv.sold) {
        text(sv && sv.sold ? '已购入' : '已全部集齐', vr.cx, vr.cy + 6, { size: 13, color: '#64748b', align: 'center', baseline: 'middle', bold: true });
      } else {
        const vDef = D.VOUCHER_MAP[sv.id];
        const hovV = !modalOpen && isHoveredRect(vr.x, vr.y, vr.w, vr.h - 38);
        PJ.ART.drawVoucherCard(ctx, sv.id, vr.cx - 32, vr.y + 22, 64, 62, { hovered: hovV, fontStack: FONT_STACK });
        const vLines = wrapText(vDef.desc, vr.w - 16, 11, false);
        for (let li = 0; li < Math.min(2, vLines.length); li++) {
          text(vLines[li], vr.cx, vr.y + 90 + li * 14, { size: 11, color: P.textSub, align: 'center' });
        }
        button(vr.x + 12, vr.y + vr.h - 36, vr.w - 24, 28, '购买 $' + sv.cost, {
          bg: '#b45309',
          hoverBg: '#d97706',
          enabled: game.money >= sv.cost,
          size: 12,
          onClick: () => game.api.buyShopVoucher(),
          tooltip: { title: '优惠券: ' + vDef.name, lines: [vDef.desc, '本局永久生效'] }
        }, game);
        addHit(vr.x, vr.y, vr.w, vr.h - 38, () => {}, true, {
          title: '优惠券: ' + vDef.name,
          lines: [vDef.desc, '价格: $' + sv.cost]
        });
      }

      // Right 2 Booster Pack Booths
      for (let i = 0; i < game.shopPacks.length; i++) {
        const pk = game.shopPacks[i];
        const pr = L.shopPackRect(i);
        const pDef = D.PACK_MAP[pk.id];
        drawPanel(pr.x, pr.y, pr.w, pr.h, { bg: pk.sold ? '#141923' : '#1b2234', border: pk.sold ? '#2a3342' : pDef.color });
        text('补充卡包', pr.cx, pr.y + 6, { size: 10, color: pDef.color, align: 'center', bold: true });

        if (pk.sold) {
          text('已开启', pr.cx, pr.cy + 6, { size: 14, color: '#64748b', align: 'center', baseline: 'middle', bold: true });
        } else {
          const hovP = !modalOpen && isHoveredRect(pr.x, pr.y, pr.w, pr.h - 38);
          PJ.ART.drawPackCard(ctx, pk.id, pr.cx - 32, pr.y + 20, 64, 68, { hovered: hovP, fontStack: FONT_STACK });
          const pLines = wrapText(pDef.desc, pr.w - 16, 11, false);
          for (let li = 0; li < Math.min(2, pLines.length); li++) {
            text(pLines[li], pr.cx, pr.y + 92 + li * 14, { size: 11, color: P.textSub, align: 'center' });
          }
          button(pr.x + 14, pr.y + pr.h - 36, pr.w - 28, 28, '开启 $' + pk.cost, {
            bg: '#2563eb',
            hoverBg: '#3b82f6',
            enabled: game.money >= pk.cost,
            size: 12,
            onClick: () => game.api.buyShopPack(i),
            tooltip: { title: pDef.name, lines: [pDef.desc] }
          }, game);
          addHit(pr.x, pr.y, pr.w, pr.h - 38, () => {}, true, {
            title: pDef.name,
            lines: [pDef.desc, '价格: $' + pk.cost]
          });
        }
      }
    }

    function drawPack(game) {
      const D = PJ.DATA;
      const ps = game.packState;
      if (!ps) return;
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const hc = !!(game.settings && game.settings.highContrastSuits);
      const modalOpen = game.showMenu || game.showHandTable || game.showDeckOverlay;
      const tc = L.tableCenter();

      // Header Banner + Skip Button
      text('★ 开启 ' + ps.name + '  (剩余可选 ' + ps.picksLeft + ' 次)', 250, 146, {
        size: 18,
        color: P.gold,
        bold: true
      });
      button(822, 142, 118, 28, '跳过开包', {
        bg: '#475569',
        hoverBg: '#64748b',
        size: 12,
        onClick: () => game.api.skipPack()
      }, game);

      // Option Cards Row (with foil pack opening fan-out animation)
      const n = ps.options.length;
      const openP = ps.openAnimT > 0 ? 1 - Math.min(1, ps.openAnimT / 0.34) : 1;
      const openEase = openP < 1 ? 1 - Math.pow(1 - openP, 3) : 1;
      for (let i = 0; i < n; i++) {
        const opt = ps.options[i];
        const or = L.packOptionRect(i, n);
        const hov = !modalOpen && !opt.picked && openP >= 1 && isHoveredRect(or.x, or.y, or.w, or.h);

        let title = '';
        let desc = '';
        let bCol = '#38bdf8';
        let btnLabel = '选择';
        let canPick = !opt.picked;

        if (opt.kind === 'tarot') {
          const def = D.TAROT_MAP[opt.id];
          title = def.name; desc = def.desc; bCol = '#a855f7'; btnLabel = '使用';
        } else if (opt.kind === 'spectral') {
          const def = D.SPECTRAL_MAP[opt.id];
          title = def.name; desc = def.desc; bCol = '#22d3ee'; btnLabel = '使用';
        } else if (opt.kind === 'planet') {
          const def = D.PLANET_MAP[opt.id];
          title = def.name; desc = D.HANDS[def.handId].name + ' Lv.' + (game.levels[def.handId] || 1) + '→' + ((game.levels[def.handId] || 1) + 1); bCol = '#38bdf8'; btnLabel = '升级';
        } else if (opt.kind === 'joker') {
          const def = D.JOKER_MAP[opt.id];
          title = def.name; desc = def.desc; bCol = D.RARITY_INFO[def.rarity].color; btnLabel = '收入';
        } else if (opt.kind === 'card') {
          const c = opt.card;
          title = c.enhancement === 'stone' ? '石头牌' : D.rankLabel(c.rank) + D.SUIT_SYMBOLS[c.suit];
          const tags = [];
          if (c.enhancement) tags.push(D.ENHANCEMENTS[c.enhancement].name);
          if (c.edition) tags.push(D.EDITIONS[c.edition].name);
          if (c.seal) tags.push(D.SEALS[c.seal].name);
          desc = tags.length ? tags.join(' · ') : '标准扑克牌';
          bCol = '#f97316'; btnLabel = '入库';
        }

        ctx.save();
        if (openEase < 1) {
          const dx = (tc.x - or.cx) * (1 - openEase);
          const dy = (252 - or.cy) * (1 - openEase);
          const sc = 0.52 + 0.48 * openEase;
          ctx.globalAlpha = 0.25 + 0.75 * openEase;
          ctx.translate(or.cx + dx, or.cy + dy);
          ctx.scale(sc, sc);
          ctx.translate(-or.cx, -or.cy);
        }

        drawPanel(or.x, or.y, or.w, or.h, {
          bg: opt.picked ? '#121722' : '#1e2738',
          border: opt.picked ? '#2a3342' : hov ? P.gold : bCol
        });

        if (opt.picked) {
          text('已选', or.cx, or.cy, { size: 15, color: '#64748b', align: 'center', baseline: 'middle', bold: true });
          ctx.restore();
          continue;
        }

        // Render preview card centered in top part of option booth
        const cw = 64;
        const ch = 84;
        const cx = or.cx - cw / 2;
        const cy = or.y + 8 + (hov ? -2 : 0);
        if (opt.kind === 'tarot') {
          PJ.ART.drawTarotCard(ctx, opt.id, cx, cy, cw, ch, { hovered: hov, fontStack: FONT_STACK });
        } else if (opt.kind === 'spectral') {
          PJ.ART.drawSpectralCard(ctx, opt.id, cx, cy, cw, ch, { hovered: hov, fontStack: FONT_STACK });
        } else if (opt.kind === 'planet') {
          PJ.ART.drawPlanetCard(ctx, opt.handId, cx, cy, cw, ch, { hovered: hov, time: game.realTime, reducedMotion: reduced, fontStack: FONT_STACK });
        } else if (opt.kind === 'joker') {
          PJ.ART.drawJokerCard(ctx, opt.id, cx, cy, cw, ch, { hovered: hov, edition: opt.edition, time: game.realTime, reducedMotion: reduced, fontStack: FONT_STACK });
        } else if (opt.kind === 'card') {
          PJ.ART.drawPlayingCard(ctx, opt.card, cx, cy, cw, ch, { hovered: hov, highContrast: hc, time: game.realTime, reducedMotion: reduced, fontStack: FONT_STACK });
        }

        const dLines = wrapText(desc, or.w - 14, 10, false);
        for (let li = 0; li < Math.min(2, dLines.length); li++) {
          text(dLines[li], or.cx, or.y + 96 + li * 13, { size: 10, color: P.textSub, align: 'center' });
        }

        button(or.x + 14, or.y + or.h - 32, or.w - 28, 26, btnLabel, {
          bg: '#1d5bbf',
          hoverBg: '#2563eb',
          enabled: canPick,
          size: 12,
          onClick: () => game.api.pickPackOption(i),
          tooltip: { title, lines: [desc] }
        }, game);

        addHit(or.x, or.y, or.w, or.h - 34, () => game.api.pickPackOption(i), canPick, {
          title,
          lines: [desc]
        });
        ctx.restore();
      }

      // Guidance strip (hide when Death bridge occupies that exact band)
      if (!isDeathPreviewActive(game, ps.selectedHandIds)) {
        text(ps.hint, tc.x, ps.needsHand ? 342 : 362, { size: 12, color: P.gold, align: 'center', baseline: 'middle', bold: true });
      }

      // Target hand row for Arcana & Spectral Packs
      if (ps.needsHand && ps.hand.length > 0) {
        drawInteractiveHand(game, ps.hand, ps.selectedHandIds, null, false);
        button(440, 484, 92, 36, '按点数', {
          bg: '#2c374b',
          hoverBg: '#3e4e68',
          active: game.sortMode === 'rank',
          size: 13,
          onClick: () => { game.api.sortHand('rank'); PJ.AUDIO.select(true); }
        }, game);
        button(544, 484, 92, 36, '按花色', {
          bg: '#2c374b',
          hoverBg: '#3e4e68',
          active: game.sortMode === 'suit',
          size: 13,
          onClick: () => { game.api.sortHand('suit'); PJ.AUDIO.select(true); }
        }, game);
      }
    }

    function drawEndModal(game, isWin) {
      const EP = L.END_PANEL;
      const cx = EP.x + EP.w / 2;

      drawPanel(EP.x, EP.y, EP.w, EP.h, { bg: 'rgba(16, 22, 34, 0.96)', border: isWin ? P.gold : '#ef4444' });
      text(isWin ? '★ 恭喜通关! ★' : '游戏结束', cx, EP.y + 26, {
        size: 28,
        color: isWin ? P.gold : '#ff758f',
        align: 'center',
        bold: true
      });

      drawPanel(EP.x + 48, EP.y + 82, EP.w - 96, 120, { bg: '#111824', border: '#334155', shadow: false });
      const stats = [
        ['到达底注', 'Ante ' + game.ante + (game.endless ? ' (无尽)' : '')],
        ['单手最高分', formatNum(game.bestHand)],
        ['本局总出牌 / 牌组', game.handsPlayedTotal + ' 手  ·  ' + game.masterDeck.length + ' 张']
      ];
      for (let i = 0; i < stats.length; i++) {
        const y = EP.y + 100 + i * 32;
        text(stats[i][0], EP.x + 74, y, { size: 15, color: P.textSub });
        text(stats[i][1], EP.x + EP.w - 74, y, { size: 16, color: i === 1 ? P.green : P.gold, align: 'right', bold: true });
      }

      if (isWin) {
        button(EP.x + 34, EP.y + 234, 152, 44, '无尽模式', { bg: '#6d28d9', hoverBg: '#7c3aed', border: P.gold, size: 15, onClick: () => game.api.enterEndless() }, game);
        button(EP.x + 204, EP.y + 234, 152, 44, '再来一局', { bg: '#1d5bbf', hoverBg: '#2563eb', size: 15, onClick: () => game.api.startNewRun() }, game);
        button(EP.x + 374, EP.y + 234, 152, 44, '返回标题', { bg: '#3f4756', hoverBg: '#566074', size: 15, onClick: () => game.api.returnToTitle() }, game);
      } else {
        button(EP.x + 74, EP.y + 234, 186, 44, '再来一局', { bg: '#1d5bbf', hoverBg: '#2563eb', border: P.gold, size: 16, onClick: () => game.api.startNewRun() }, game);
        button(EP.x + 300, EP.y + 234, 186, 44, '返回标题', { bg: '#3f4756', hoverBg: '#566074', size: 16, onClick: () => game.api.returnToTitle() }, game);
      }
    }

    function drawDeckOverlay(game) {
      const D = PJ.DATA;
      const hc = !!(game.settings && game.settings.highContrastSuits);
      const suitCols = PJ.ART.suitColors(hc);
      const mw = 564;
      const mh = 324;
      const mx = Math.round((W - mw) / 2);
      const my = Math.round((H - mh) / 2);

      ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
      ctx.fillRect(0, 0, W, H);
      addHit(0, 0, W, H, () => { game.showDeckOverlay = false; }, true, null, { isBackdrop: true });

      drawPanel(mx, my, mw, mh, { bg: '#151d2b', border: P.gold });
      addHit(mx, my, mw, mh, () => {}, true, null, { isBackdrop: true });

      const showRemaining = game.deckOverlayMode === 'remaining' && game.state === 'play';
      const sourceCards = showRemaining ? game.deck : game.masterDeck;

      text((showRemaining ? '剩余牌库一览' : '完整牌组一览') + '  (' + sourceCards.length + ' 张)', mx + mw / 2, my + 14, {
        size: 18,
        color: P.gold,
        align: 'center',
        bold: true
      });

      if (game.state === 'play') {
        button(mx + 22, my + 44, 120, 24, '本局剩余 (' + game.deck.length + ')', {
          bg: '#2c374b',
          active: showRemaining,
          size: 11,
          inModal: true,
          onClick: () => { game.deckOverlayMode = 'remaining'; }
        }, game);
        button(mx + 150, my + 44, 120, 24, '完整牌组 (' + game.masterDeck.length + ')', {
          bg: '#2c374b',
          active: !showRemaining,
          size: 11,
          inModal: true,
          onClick: () => { game.deckOverlayMode = 'full'; }
        }, game);
      }

      const counts = {};
      const modFlags = {};
      let stoneCnt = 0;
      let enhCnt = 0;
      let edCnt = 0;
      let sealCnt = 0;
      for (let i = 0; i < sourceCards.length; i++) {
        const c = sourceCards[i];
        if (c.enhancement) enhCnt++;
        if (c.edition) edCnt++;
        if (c.seal) sealCnt++;
        if (c.enhancement === 'stone') { stoneCnt++; continue; }
        const k = c.suit + '_' + c.rank;
        counts[k] = (counts[k] || 0) + 1;
        if (c.enhancement || c.edition || c.seal) modFlags[k] = true;
      }

      const ranks = [14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2];
      const baseRowY = my + (game.state === 'play' ? 82 : 62);
      for (let s = 0; s < D.SUITS.length; s++) {
        const suit = D.SUITS[s];
        const ry = baseRowY + s * 40;
        const suitRemain = sourceCards.filter((c) => c.enhancement !== 'stone' && c.suit === suit).length;
        const darkBgSuitCol = suit === 'S' || (!hc && suit === 'C') ? '#cbd5e1' : suitCols[suit];

        PJ.ART.drawSprite(ctx, 'suit_s_' + suit, PJ.ART.SUIT_SMALL[suit], darkBgSuitCol, mx + 22, ry + 6, 2);
        text(D.SUIT_NAMES[suit] + ' ' + suitRemain, mx + 44, ry + 6, { size: 13, color: P.textMain, bold: true });

        for (let r = 0; r < ranks.length; r++) {
          const rank = ranks[r];
          const k = suit + '_' + rank;
          const cnt = counts[k] || 0;
          const cx = mx + 120 + r * 32;
          drawBox(cx, ry, 28, 28, cnt > 0 ? '#243147' : '#111622', cnt > 0 ? darkBgSuitCol : '#263042');
          text(D.rankLabel(rank), cx + 14, ry + (cnt > 1 ? 10 : 14), {
            size: 11,
            color: cnt > 0 ? '#f8fafc' : '#475569',
            align: 'center',
            baseline: 'middle',
            bold: cnt > 0,
            shadow: false
          });
          if (cnt > 1) {
            text('×' + cnt, cx + 14, ry + 22, { size: 9, color: P.gold, align: 'center', baseline: 'middle', bold: true, shadow: false });
          }
          if (modFlags[k]) {
            ctx.fillStyle = '#ffd166';
            ctx.fillRect(cx + 22, ry + 2, 4, 4);
          }
        }
      }

      text('石头牌: ' + stoneCnt + '   ·   增强牌: ' + enhCnt + '   ·   版本牌: ' + edCnt + '   ·   蜡封牌: ' + sealCnt, mx + mw / 2, my + mh - 66, {
        size: 12,
        color: '#bae6fd',
        align: 'center'
      });

      button(mx + mw / 2 - 70, my + mh - 42, 140, 32, '关闭', {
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
      const acfg = PJ.AUDIO && PJ.AUDIO.getConfig ? PJ.AUDIO.getConfig() : { muted: false, bgmLevel: 1, sfxLevel: 2, bgmLabel: '轻', sfxLabel: '中' };

      ctx.fillStyle = 'rgba(5, 8, 16, 0.72)';
      ctx.fillRect(0, 0, W, H);
      addHit(0, 0, W, H, () => { game.showMenu = false; }, true, null, { isBackdrop: true });

      drawPanel(PM.x, PM.y, PM.w, PM.h, { bg: '#161e2c', border: P.gold });
      addHit(PM.x, PM.y, PM.w, PM.h, () => {}, true, null, { isBackdrop: true });

      text('游戏菜单', cx, PM.y + 14, { size: 21, color: P.gold, align: 'center', bold: true });
      const info = game.api.getBlindInfo(game.blindIdx);
      text('Ante ' + game.ante + (game.endless ? ' (无尽)' : '/8') + ' · ' + info.name + ' · 进度已自动保存', cx, PM.y + 42, {
        size: 11,
        color: '#86efac',
        align: 'center'
      });

      button(cx - 120, PM.y + 66, 240, 34, '继续游戏', {
        bg: '#15803d',
        hoverBg: '#16a34a',
        size: 14,
        inModal: true,
        onClick: () => { game.showMenu = false; PJ.AUDIO.select(false); }
      }, game);

      button(cx - 120, PM.y + 108, 240, 34, '重新开始本局', {
        bg: '#1d5bbf',
        hoverBg: '#2563eb',
        size: 14,
        inModal: true,
        onClick: () => { PJ.AUDIO.select(true); game.api.startNewRun(); }
      }, game);

      button(cx - 120, PM.y + 150, 240, 34, '返回标题界面 (保留进度)', {
        bg: '#b91c1c',
        hoverBg: '#dc2626',
        size: 14,
        inModal: true,
        onClick: () => game.api.returnToTitle()
      }, game);

      // Audio Settings Section
      ctx.fillStyle = '#334155';
      ctx.fillRect(PM.x + 28, PM.y + 196, PM.w - 56, 2);
      text('音频设置', cx, PM.y + 204, { size: 12, color: P.gold, align: 'center', bold: true });

      const audioRows = [
        {
          label: '背景音乐 (复古 BGM)',
          val: acfg.muted ? '已静音' : acfg.bgmLabel,
          active: !acfg.muted && acfg.bgmLevel > 0,
          onClick: () => { PJ.AUDIO.unlock(); PJ.AUDIO.cycleBgmLevel(); }
        },
        {
          label: '游戏音效 (SFX)',
          val: acfg.muted ? '已静音' : acfg.sfxLabel,
          active: !acfg.muted && acfg.sfxLevel > 0,
          onClick: () => { PJ.AUDIO.unlock(); PJ.AUDIO.cycleSfxLevel(); }
        }
      ];

      for (let i = 0; i < audioRows.length; i++) {
        const ry = PM.y + 226 + i * 34;
        text(audioRows[i].label, PM.x + 34, ry + 7, { size: 12, color: P.textMain });
        button(PM.x + PM.w - 138, ry, 104, 28, audioRows[i].val, {
          bg: audioRows[i].active ? '#1d5bbf' : '#334155',
          hoverBg: audioRows[i].active ? '#2563eb' : '#475569',
          size: 12,
          inModal: true,
          onClick: audioRows[i].onClick
        }, game);
      }

      // Visual Settings Section
      ctx.fillStyle = '#334155';
      ctx.fillRect(PM.x + 28, PM.y + 300, PM.w - 56, 2);
      text('视觉与动效设置', cx, PM.y + 308, { size: 12, color: P.gold, align: 'center', bold: true });

      const rows = [
        { label: '动效与震动强度', val: game.settings.reducedMotion ? '减弱' : '标准', active: !game.settings.reducedMotion, onClick: () => game.api.toggleSetting('reducedMotion') },
        { label: '复古 CRT 扫描线', val: game.settings.crt ? '开启' : '关闭', active: game.settings.crt, onClick: () => game.api.toggleSetting('crt') },
        { label: '扑克花色配色', val: game.settings.highContrastSuits ? '高对比四色' : '经典红黑', active: game.settings.highContrastSuits, onClick: () => game.api.toggleSetting('highContrastSuits') }
      ];

      for (let i = 0; i < rows.length; i++) {
        const ry = PM.y + 330 + i * 34;
        text(rows[i].label, PM.x + 34, ry + 7, { size: 12, color: P.textMain });
        button(PM.x + PM.w - 138, ry, 104, 28, rows[i].val, {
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
      addHit(0, 0, W, H, () => { game.showHandTable = false; }, true, null, { isBackdrop: true });

      drawPanel(HM.x, HM.y, HM.w, HM.h, { bg: '#151d2b', border: P.gold });
      addHit(HM.x, HM.y, HM.w, HM.h, () => {}, true, null, { isBackdrop: true });

      text('牌型一览表', cx, HM.y + 14, { size: 19, color: P.gold, align: 'center', bold: true });

      const visibleOrder = (D.ALL_HAND_ORDER || D.HAND_ORDER).filter(
        (id) => !D.HANDS[id].secret || game.unlockedSecretHands.has(id)
      );

      const hdrY = HM.y + 46;
      text('牌型', HM.x + 28, hdrY, { size: 12, color: P.textMuted, bold: true });
      text('等级', HM.x + 158, hdrY, { size: 12, color: P.textMuted, bold: true });
      text('筹码 × 倍率', HM.x + 250, hdrY, { size: 12, color: P.textMuted, bold: true });
      text('星球加成', HM.x + 394, hdrY, { size: 12, color: P.textMuted, bold: true });
      text('已打出', HM.x + 538, hdrY, { size: 12, color: P.textMuted, bold: true });

      const rowH = visibleOrder.length > 9 ? 28 : 34;
      for (let i = 0; i < visibleOrder.length; i++) {
        const id = visibleOrder[i];
        const def = D.HANDS[id];
        const lv = game.levels[id] || 1;
        const ch = def.chips + (lv - 1) * def.upChips;
        const mu = def.mult + (lv - 1) * def.upMult;
        const playedCnt = game.handPlayCounts[id] || 0;
        const y = HM.y + 72 + i * rowH;
        const isSelectedType = game.displayHandName === def.name;

        ctx.fillStyle = isSelectedType
          ? 'rgba(255, 209, 102, 0.16)'
          : i % 2 === 0
          ? 'rgba(255, 255, 255, 0.04)'
          : 'transparent';
        ctx.fillRect(HM.x + 18, y - 3, HM.w - 36, rowH - 3);

        text(def.name + (def.secret ? ' ★' : ''), HM.x + 28, y + 3, {
          size: 13,
          color: def.secret ? '#f0abfc' : isSelectedType ? P.gold : P.textMain,
          bold: isSelectedType || def.secret
        });

        drawBox(HM.x + 156, y, 54, 21, lv > 1 ? '#1e3a5f' : '#20293a', lv > 1 ? '#38bdf8' : '#475569');
        text('Lv.' + lv, HM.x + 183, y + 10.5, {
          size: 11,
          color: lv > 1 ? '#7dd3fc' : P.gold,
          align: 'center',
          baseline: 'middle',
          bold: true
        });

        text(String(ch), HM.x + 286, y + 3, { size: 13, color: P.chips, align: 'right', bold: true });
        text('×', HM.x + 300, y + 3, { size: 13, color: P.textMuted, align: 'center' });
        text(String(mu), HM.x + 314, y + 3, { size: 13, color: P.mult, align: 'left', bold: true });

        text('+' + def.upChips + '筹 / +' + def.upMult + '倍', HM.x + 394, y + 4, { size: 11, color: P.green });
        text(playedCnt + ' 次', HM.x + 566, y + 4, { size: 12, color: playedCnt > 0 ? P.gold : P.textMuted, align: 'right' });
      }

      button(cx - 80, HM.y + HM.h - 44, 160, 32, '关闭', {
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
          drawPanel(-tw / 2, -th / 2, tw, th, { bg: p.bg, border: p.border || '#090c12', shadow: true });
        }
        text(p.text, 0, 1, { size, color: p.color, align: 'center', baseline: 'middle', bold: true });
        ctx.restore();
      }
    }

    function drawDraggedOverlay(game) {
      const drag = ui.drag;
      if (!drag) return;
      const reduced = !!(game.settings && game.settings.reducedMotion);
      const hc = !!(game.settings && game.settings.highContrastSuits);

      if (drag.kind === 'joker') {
        const jk = game.jokers[drag.index];
        if (!jk) return;
        const def = PJ.DATA.JOKER_MAP[jk.id];
        let live = typeof def.liveLabel === 'function' ? def.liveLabel(jk, game) : null;
        let liveCol = null;
        let liveBg = null;
        if (def && def.copyMode && PJ.POKER && PJ.POKER.resolveCopyInfo) {
          const simList = game.jokers.slice();
          const moved = simList.splice(drag.index, 1)[0];
          simList.splice(drag.dropIndex, 0, moved);
          const ci = PJ.POKER.resolveCopyInfo(simList, drag.dropIndex);
          if (ci && ci.active && ci.targetDef) {
            live = '→' + ci.targetDef.short;
            liveCol = '#38bdf8';
            liveBg = 'rgba(12, 39, 59, 0.92)';
          } else {
            live = ci && ci.reason === 'incompatible' ? '不兼容' : '未复制';
            liveCol = '#fca5a5';
            liveBg = 'rgba(69, 10, 10, 0.92)';
          }
        }
        ctx.save();
        ctx.translate(drag.x + L.JOKER_W / 2, drag.y + L.JOKER_H / 2 - 4);
        ctx.scale(1.07, 1.07);
        ctx.fillStyle = 'rgba(4, 7, 14, 0.56)';
        ctx.fillRect(-L.JOKER_W / 2 + 5, -L.JOKER_H / 2 + 10, L.JOKER_W, L.JOKER_H);
        PJ.ART.drawJokerCard(ctx, jk.id, -L.JOKER_W / 2, -L.JOKER_H / 2, L.JOKER_W, L.JOKER_H, {
          selected: true,
          hovered: true,
          edition: jk.edition,
          liveBadge: live,
          liveBadgeColor: liveCol,
          liveBadgeBg: liveBg,
          time: game.realTime,
          reducedMotion: reduced,
          fontStack: FONT_STACK
        });
        ctx.restore();
      } else if (drag.kind === 'hand') {
        const cards = game.state === 'pack' && game.packState ? game.packState.hand : game.hand;
        const selSet = game.state === 'pack' && game.packState ? game.packState.selectedHandIds : game.selectedIds;
        const c = cards && cards[drag.index];
        if (!c) return;
        const boss = game.state === 'play' ? game.api.activeBoss() : null;
        const debuffed = boss ? PJ.POKER.isCardDebuffed(c, boss) : false;
        ctx.save();
        ctx.translate(drag.x + L.CARD_W / 2, drag.y + L.CARD_H / 2 - 6);
        ctx.scale(1.07, 1.07);
        ctx.fillStyle = 'rgba(4, 7, 14, 0.56)';
        ctx.fillRect(-L.CARD_W / 2 + 5, -L.CARD_H / 2 + 10, L.CARD_W, L.CARD_H);
        PJ.ART.drawPlayingCard(ctx, c, -L.CARD_W / 2, -L.CARD_H / 2, L.CARD_W, L.CARD_H, {
          selected: selSet ? selSet.has(c.id) : false,
          hovered: true,
          debuffed,
          highContrast: hc,
          time: game.realTime,
          reducedMotion: reduced,
          fontStack: FONT_STACK
        });
        ctx.restore();
      }
    }

    function drawTooltip() {
      let tip = null;
      let cursor = 'default';
      let anchorX = ui.mx;
      let anchorY = ui.my;
      let isTouchTip = false;

      if (ui.drag) {
        ui.cursor = 'grabbing';
        return;
      }

      if (ui.touchTooltip && ui.touchTooltip.tooltip) {
        tip = ui.touchTooltip.tooltip;
        anchorX = ui.touchTooltip.x;
        anchorY = ui.touchTooltip.y;
        isTouchTip = true;
      } else if (!ui.isTouch) {
        for (let i = ui.hits.length - 1; i >= 0; i--) {
          const h = ui.hits[i];
          if (ui.mx >= h.x && ui.mx < h.x + h.w && ui.my >= h.y && ui.my < h.y + h.h) {
            if (h.enabled && typeof h.onClick === 'function') {
              cursor = h.dragKind ? 'grab' : 'pointer';
            }
            if (h.tooltip) tip = h.tooltip;
            break;
          }
        }
      }
      ui.cursor = cursor;
      if (!tip) return;

      const maxInnerW = 256;
      const wrappedLines = [];
      (tip.lines || []).forEach((line) => {
        wrapText(line, maxInnerW, 12, false).forEach((wl) => wrappedLines.push(wl));
      });
      if (isTouchTip) wrappedLines.push('（松手关闭预览）');

      ctx.font = 'bold 13px ' + FONT_STACK;
      let contentW = ctx.measureText(tip.title).width;
      ctx.font = '12px ' + FONT_STACK;
      for (let i = 0; i < wrappedLines.length; i++) {
        contentW = Math.max(contentW, ctx.measureText(wrappedLines[i]).width);
      }

      const bw = Math.min(288, Math.max(150, Math.ceil(contentW) + 24));
      const bh = 32 + wrappedLines.length * 18;
      let tx;
      let ty;
      if (isTouchTip) {
        // Position above the fingertip so the finger never obscures card details
        tx = Math.max(8, Math.min(W - bw - 8, Math.round(anchorX - bw / 2)));
        ty = Math.round(anchorY - bh - 26);
        if (ty < 8) ty = Math.min(H - bh - 8, Math.round(anchorY + 28));
      } else {
        tx = Math.round(anchorX + 14);
        ty = Math.round(anchorY + 16);
        if (tx + bw > W - 8) tx = Math.max(8, Math.round(anchorX - bw - 12));
        if (ty + bh > H - 8) ty = Math.max(8, Math.round(anchorY - bh - 12));
      }

      drawPanel(tx, ty, bw, bh, { bg: 'rgba(11, 16, 26, 0.96)', border: P.gold });
      text(tip.title, tx + 12, ty + 8, { size: 13, color: P.gold, bold: true });
      for (let i = 0; i < wrappedLines.length; i++) {
        const isHint = isTouchTip && i === wrappedLines.length - 1;
        text(wrappedLines[i], tx + 12, ty + 28 + i * 18, { size: isHint ? 10 : 12, color: isHint ? P.textMuted : P.textMain });
      }
    }

    function drawPortraitHint(viewW, viewH, oy) {
      if (viewH <= viewW * 1.15 || oy < 26) return;
      const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
      const msg = '横屏游玩画面更清晰 · 长按卡牌看说明';
      const fontSize = Math.max(11, Math.round(12 * dpr));
      ctx.save();
      ctx.font = 'bold ' + fontSize + 'px ' + FONT_STACK;
      const tw = Math.ceil(ctx.measureText(msg).width) + Math.round(24 * dpr);
      const th = Math.round(22 * dpr);
      const bx = Math.round((viewW - tw) / 2);
      const by = Math.max(Math.round(6 * dpr), Math.round((oy - th) / 2));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.fillRect(bx, by, tw, th);
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.55)';
      ctx.lineWidth = Math.max(1, dpr);
      ctx.strokeRect(bx, by, tw, th);
      ctx.fillStyle = '#fde68a';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(msg, viewW / 2, by + th / 2);
      ctx.restore();
    }

    function render(game, targetCtx, viewW, viewH, safeInsets) {
      ctx = targetCtx;
      ui.hits = [];

      const ins = safeInsets || { top: 0, right: 0, bottom: 0, left: 0 };
      const inL = Math.max(0, ins.left || 0);
      const inR = Math.max(0, ins.right || 0);
      const inT = Math.max(0, ins.top || 0);
      const inB = Math.max(0, ins.bottom || 0);
      const availW = Math.max(1, viewW - inL - inR);
      const availH = Math.max(1, viewH - inT - inB);

      const scaleX = availW / W;
      const scaleY = availH / H;
      const scale = Math.min(scaleX, scaleY);
      const dw = Math.round(W * scale);
      const dh = Math.round(H * scale);
      const ox = inL + Math.floor((availW - dw) / 2);
      const oy = inT + Math.floor((availH - dh) / 2);

      // Layer 0: Full-bleed pixel swirl backdrop
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (PJ.VFX) {
        PJ.VFX.drawFullViewportBackground(ctx, game.vfx, viewW, viewH);
      } else {
        ctx.fillStyle = '#0e2824';
        ctx.fillRect(0, 0, viewW, viewH);
      }

      const shX = game.vfx ? game.vfx.shakeX : 0;
      const shY = game.vfx ? game.vfx.shakeY : 0;
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, ox + shX * scale, oy + shY * scale);

      if (PJ.FX) PJ.FX.draw(ctx, game, 'under');

      if (game.state === 'title') {
        drawTitle(game);
      } else {
        drawSidebar(game);
        drawJokerBar(game);
        drawConsumableBar(game);
        if (game.state === 'blindSelect') drawBlindSelect(game);
        else if (game.state === 'play') drawPlay(game);
        else if (game.state === 'cashout') drawCashout(game);
        else if (game.state === 'shop') drawShop(game);
        else if (game.state === 'pack') drawPack(game);
        else if (game.state === 'gameover') drawEndModal(game, false);
        else if (game.state === 'victory') drawEndModal(game, true);
      }

      if (PJ.FX) PJ.FX.draw(ctx, game, 'cards-over');
      if (PJ.VFX) {
        PJ.VFX.drawFlyCards(ctx, game.vfx, game.realTime);
        PJ.VFX.drawParticles(ctx, game.vfx);
      }

      // Layer 6: Top Controls, Floating Action Bars & Lifted Drag Card
      drawTopControls(game);
      drawJokerActionBar(game);
      drawConsumableActionBar(game);
      drawDraggedOverlay(game);
      if (PJ.FX) PJ.FX.draw(ctx, game, 'over');
      drawPopups(game);

      if (game.vfx && game.vfx.transitionT > 0) {
        const a = (game.vfx.transitionT / game.vfx.transitionDur) * 0.28;
        ctx.fillStyle = 'rgba(8, 12, 20, ' + a.toFixed(3) + ')';
        ctx.fillRect(0, 0, W, H);
      }

      if (game.showDeckOverlay) drawDeckOverlay(game);
      if (game.showHandTable) drawHandTableModal(game);
      if (game.showMenu) drawPauseMenuModal(game);

      drawTooltip();

      if (PJ.VFX) {
        PJ.VFX.drawOverlays(ctx, game.vfx, W, H, !!(game.settings && game.settings.crt));
      }

      ctx.restore();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      drawPortraitHint(viewW, viewH, oy);

      return { scale, ox, oy, dw, dh };
    }

    return { W, H, ui, render };
  }

  PJ.RENDER = { createRenderer };
})();
