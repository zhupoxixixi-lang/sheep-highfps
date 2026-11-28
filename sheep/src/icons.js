(function (root) {
  'use strict';

  const ns = (root.SheepHighFPS = root.SheepHighFPS || {});

  /**
   * 16 crisp, original, hand-crafted pastoral vector icons rendered onto
   * offscreen HiDPI canvases for zero-overhead 240Hz tile rendering.
   */
  const ICON_PAINTERS = {
    sheep(ctx) {
      // Fluffy white wool cloud body
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.4;
      const puffs = [
        [24, 15, 9], [16, 20, 8.5], [32, 20, 8.5],
        [17, 29, 8.5], [31, 29, 8.5], [24, 33, 9],
      ];
      ctx.beginPath();
      for (const [cx, cy, r] of puffs) {
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      // Cute dark face & ears
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.ellipse(15, 22, 4.5, 2.6, -0.4, 0, Math.PI * 2);
      ctx.ellipse(33, 22, 4.5, 2.6, 0.4, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.ellipse(24, 25, 7.5, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      // Wool tuft on forehead
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(21.5, 17.5, 3.6, 0, Math.PI * 2);
      ctx.arc(26.5, 17.5, 3.6, 0, Math.PI * 2);
      ctx.fill();

      // Bright eyes & blush
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(21.2, 24.5, 1.8, 0, Math.PI * 2);
      ctx.arc(26.8, 24.5, 1.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#fda4af';
      ctx.beginPath();
      ctx.arc(19.2, 27.6, 1.5, 0, Math.PI * 2);
      ctx.arc(28.8, 27.6, 1.5, 0, Math.PI * 2);
      ctx.fill();
    },

    grass(ctx) {
      // Lush meadow grass blades
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = 2.2;
      ctx.lineJoin = 'round';
      const blades = [
        ['#66bb6a', 14, 38, 10, 17, 19, 27],
        ['#43a047', 21, 38, 24, 10, 27, 38],
        ['#81c784', 34, 38, 39, 17, 29, 28],
      ];
      for (const [fill, x0, y0, tx, ty, x1, y1] of blades) {
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo((x0 + tx) / 2, ty + 6, tx, ty);
        ctx.quadraticCurveTo((x1 + tx) / 2, ty + 8, x1, y1);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = '#2e7d32';
      ctx.beginPath();
      ctx.ellipse(24, 38, 13, 3.5, 0, 0, Math.PI * 2);
      ctx.fill();
    },

    carrot(ctx) {
      // Leafy green top
      ctx.fillStyle = '#4caf50';
      ctx.strokeStyle = '#1b5e20';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(29, 13, 4, 7, 0.5, 0, Math.PI * 2);
      ctx.ellipse(35, 16, 4, 7, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Orange tapered body
      ctx.fillStyle = '#fb923c';
      ctx.strokeStyle = '#9a3412';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(23, 16);
      ctx.quadraticCurveTo(32, 16, 32, 24);
      ctx.lineTo(14, 39);
      ctx.quadraticCurveTo(10, 39, 11, 35);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Carrot ridges
      ctx.strokeStyle = '#c2410c';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(22, 22); ctx.lineTo(26, 26);
      ctx.moveTo(18, 28); ctx.lineTo(21, 31);
      ctx.stroke();
    },

    corn(ctx) {
      // Golden cob
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = '#854d0e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.ellipse(24, 21, 8.5, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Kernel grid lines
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(20, 10); ctx.lineTo(20, 31);
      ctx.moveTo(28, 10); ctx.lineTo(28, 31);
      ctx.moveTo(16, 17); ctx.lineTo(32, 17);
      ctx.moveTo(16, 23); ctx.lineTo(32, 23);
      ctx.stroke();

      // Green husks
      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = '#166534';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(24, 39);
      ctx.quadraticCurveTo(10, 34, 11, 18);
      ctx.quadraticCurveTo(19, 25, 24, 34);
      ctx.quadraticCurveTo(29, 25, 37, 18);
      ctx.quadraticCurveTo(38, 34, 24, 39);
      ctx.fill();
      ctx.stroke();
    },

    cabbage(ctx) {
      // Outer ruffled leaves
      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2.2;
      const leaves = [[24, 15, 10], [14, 24, 9.5], [34, 24, 9.5], [24, 32, 10]];
      ctx.beginPath();
      for (const [x, y, r] of leaves) {
        ctx.moveTo(x + r, y);
        ctx.arc(x, y, r, 0, Math.PI * 2);
      }
      ctx.fill();
      ctx.stroke();

      // Inner crisp light-green heart
      ctx.fillStyle = '#bbf7d0';
      ctx.beginPath();
      ctx.arc(24, 24, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Leaf veins
      ctx.strokeStyle = '#16a34a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(24, 24, 5, 0.4, Math.PI * 1.4);
      ctx.stroke();
    },

    milk(ctx) {
      // Classic glass milk bottle
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(19, 10);
      ctx.lineTo(29, 10);
      ctx.lineTo(29, 16);
      ctx.quadraticCurveTo(34, 20, 34, 26);
      ctx.lineTo(34, 37);
      ctx.quadraticCurveTo(34, 40, 30, 40);
      ctx.lineTo(18, 40);
      ctx.quadraticCurveTo(14, 40, 14, 37);
      ctx.lineTo(14, 26);
      ctx.quadraticCurveTo(14, 20, 19, 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Blue band & cap
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(15.2, 24, 17.6, 8);
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.roundRect(17.5, 7.5, 13, 4.5, 2);
      ctx.fill();
    },

    bell(ctx) {
      // Golden pasture cowbell
      ctx.fillStyle = '#fbbf24';
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.arc(24, 12, 4, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(15, 34);
      ctx.quadraticCurveTo(15, 15, 24, 15);
      ctx.quadraticCurveTo(33, 15, 33, 34);
      ctx.lineTo(37, 36);
      ctx.lineTo(11, 36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Clapper
      ctx.fillStyle = '#b45309';
      ctx.beginPath();
      ctx.arc(24, 38.5, 3.2, 0, Math.PI * 2);
      ctx.fill();

      // Shine
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(20, 20);
      ctx.quadraticCurveTo(18, 25, 18, 30);
      ctx.stroke();
    },

    yarn(ctx) {
      // Pink ball of yarn with loose thread
      ctx.strokeStyle = '#9d174d';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(34, 34);
      ctx.quadraticCurveTo(42, 36, 40, 29);
      ctx.stroke();

      ctx.fillStyle = '#f472b6';
      ctx.beginPath();
      ctx.arc(24, 24, 13.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Crisscross yarn strands
      ctx.strokeStyle = '#be185d';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(19, 19, 10, -0.3, 1.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(29, 29, 10, 2.8, 4.6);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(13, 27);
      ctx.quadraticCurveTo(24, 19, 36, 22);
      ctx.stroke();
    },

    fork(ctx) {
      // Wooden hay pitchfork
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(24, 40);
      ctx.lineTo(24, 22);
      ctx.stroke();

      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(14, 10);
      ctx.lineTo(14, 21);
      ctx.quadraticCurveTo(14, 25, 24, 25);
      ctx.quadraticCurveTo(34, 25, 34, 21);
      ctx.lineTo(34, 10);
      ctx.moveTo(24, 9);
      ctx.lineTo(24, 25);
      ctx.stroke();
    },

    scissors(ctx) {
      // Wool shears / scissors
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 3.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(16, 10); ctx.lineTo(30, 31);
      ctx.moveTo(32, 10); ctx.lineTo(18, 31);
      ctx.stroke();

      // Handles
      ctx.strokeStyle = '#4f46e5';
      ctx.lineWidth = 3;
      ctx.fillStyle = '#e0e7ff';
      ctx.beginPath();
      ctx.arc(16, 35, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(32, 35, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Pivot bolt
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.arc(24, 22, 2.2, 0, Math.PI * 2);
      ctx.fill();
    },

    fire(ctx) {
      // Campfire logs
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(12, 38); ctx.lineTo(36, 33);
      ctx.moveTo(12, 33); ctx.lineTo(36, 38);
      ctx.stroke();

      // Outer crimson flame
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#991b1b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(24, 8);
      ctx.quadraticCurveTo(37, 19, 34, 31);
      ctx.quadraticCurveTo(24, 36, 14, 31);
      ctx.quadraticCurveTo(11, 19, 24, 8);
      ctx.fill();
      ctx.stroke();

      // Inner warm yellow core
      ctx.fillStyle = '#fde047';
      ctx.beginPath();
      ctx.moveTo(24, 17);
      ctx.quadraticCurveTo(30, 24, 28, 31);
      ctx.quadraticCurveTo(24, 34, 20, 31);
      ctx.quadraticCurveTo(18, 24, 24, 17);
      ctx.fill();
    },

    stump(ctx) {
      // Tree stump with growth rings
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#451a03';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(14, 18);
      ctx.lineTo(34, 18);
      ctx.lineTo(37, 38);
      ctx.quadraticCurveTo(24, 41, 11, 38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Cut top face
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(24, 18, 10.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.ellipse(24, 18, 5.5, 2.6, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Tiny sprout
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.ellipse(38, 29, 4, 2.5, -0.5, 0, Math.PI * 2);
      ctx.fill();
    },

    hay(ctx) {
      // Golden round hay bale
      ctx.fillStyle = '#eab308';
      ctx.strokeStyle = '#854d0e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(10, 14, 28, 22, 6);
      ctx.fill();
      ctx.stroke();

      // Twine straps
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(18, 14); ctx.lineTo(18, 36);
      ctx.moveTo(30, 14); ctx.lineTo(30, 36);
      ctx.stroke();

      // Straw texture lines
      ctx.strokeStyle = '#fef08a';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(13, 20); ctx.lineTo(25, 20);
      ctx.moveTo(21, 26); ctx.lineTo(35, 26);
      ctx.moveTo(13, 31); ctx.lineTo(27, 31);
      ctx.stroke();
    },

    bucket(ctx) {
      // Blue farm water bucket
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(24, 17, 10, Math.PI, 0);
      ctx.stroke();

      ctx.fillStyle = '#22d3ee';
      ctx.strokeStyle = '#155e75';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(12, 17);
      ctx.lineTo(36, 17);
      ctx.lineTo(32, 38);
      ctx.lineTo(16, 38);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Water rim
      ctx.fillStyle = '#cffafe';
      ctx.beginPath();
      ctx.ellipse(24, 17, 12, 3.6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    },

    glove(ctx) {
      // Cozy purple pasture mitten
      ctx.fillStyle = '#a78bfa';
      ctx.strokeStyle = '#4c1d95';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(14, 11, 18, 22, 9);
      ctx.fill();
      ctx.stroke();

      // Thumb
      ctx.beginPath();
      ctx.ellipse(34, 24, 5.2, 3.6, -0.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Fluffy cuff
      ctx.fillStyle = '#ede9fe';
      ctx.beginPath();
      ctx.roundRect(13, 31, 20, 7, 3);
      ctx.fill();
      ctx.stroke();
    },

    brush(ctx) {
      // Wooden grooming brush
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.roundRect(10, 12, 28, 12, 6);
      ctx.fill();
      ctx.stroke();

      // Bristles
      ctx.fillStyle = '#fef3c7';
      ctx.beginPath();
      ctx.roundRect(12, 24, 24, 13, 3);
      ctx.fill();
      ctx.stroke();

      ctx.strokeStyle = '#b45309';
      ctx.lineWidth = 1.6;
      for (let x = 16; x <= 32; x += 4) {
        ctx.beginPath();
        ctx.moveTo(x, 25);
        ctx.lineTo(x, 36);
        ctx.stroke();
      }
    },
  };

  const iconCache = new Map();

  function getIconCanvas(typeId, scale = 2) {
    const key = `${typeId}@${scale}`;
    if (iconCache.has(key)) return iconCache.get(key);

    const size = 48;
    const c = document.createElement('canvas');
    c.width = size * scale;
    c.height = size * scale;
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);

    const painter = ICON_PAINTERS[typeId];
    if (painter) {
      painter(ctx);
    } else {
      ctx.fillStyle = '#64748b';
      ctx.beginPath();
      ctx.arc(24, 24, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    iconCache.set(key, c);
    return c;
  }

  ns.Icons = { getIconCanvas };
})(typeof globalThis !== 'undefined' ? globalThis : window);
