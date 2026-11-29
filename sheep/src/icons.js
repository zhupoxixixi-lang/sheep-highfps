(function (root) {
  'use strict';

  const ns = (root.SheepHighFPS = root.SheepHighFPS || {});

  /**
   * 16 种原创牧场图标：圆角几何 + 平涂（每个不超过 4 色）+ 统一 2.2 单位深色描边。
   * 设计目标：在 27px 左右的小牌上也能靠「色相 + 轮廓」一眼区分（V14）。
   * 每个图标只在首次使用时画进 48×48 的离屏画布并缓存，渲染时只做一次 drawImage。
   */
  const LINE = 2.2;

  function begin(ctx, fill, stroke) {
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = LINE;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
  }

  function fillStroke(ctx) {
    ctx.fill();
    ctx.stroke();
  }

  const ICON_PAINTERS = {
    // 白色绒团 + 深灰脸：中性色，唯一的“云朵”轮廓
    sheep(ctx) {
      begin(ctx, '#ffffff', '#343a40');
      const puffs = [
        [24, 12, 8], [14, 18, 8], [34, 18, 8], [12, 29, 8],
        [36, 29, 8], [18, 37, 7.5], [30, 37, 7.5], [24, 25, 12],
      ];
      for (const [cx, cy, r] of puffs) {
        ctx.moveTo(cx + r, cy);
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
      }
      fillStroke(ctx);
      // 内部再填一次白色，盖掉圆与圆之间的描边
      ctx.beginPath();
      for (const [cx, cy, r] of puffs) {
        ctx.moveTo(cx + r - 1.4, cy);
        ctx.arc(cx, cy, r - 1.4, 0, Math.PI * 2);
      }
      ctx.fill();

      ctx.fillStyle = '#343a40';
      ctx.beginPath();
      ctx.ellipse(24, 27, 7, 8.5, 0, 0, Math.PI * 2);
      ctx.moveTo(14, 22);
      ctx.ellipse(13.5, 22.5, 4.5, 2.4, -0.35, 0, Math.PI * 2);
      ctx.moveTo(39, 22);
      ctx.ellipse(34.5, 22.5, 4.5, 2.4, 0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(21.3, 25.5, 1.9, 0, Math.PI * 2);
      ctx.arc(26.7, 25.5, 1.9, 0, Math.PI * 2);
      ctx.fill();
    },

    // 深绿三叶草片：细长尖叶轮廓
    grass(ctx) {
      begin(ctx, '#40c057', '#1f6e2c');
      const blades = [
        [11, 40, 8, 13, 22, 40],
        [17, 40, 24, 6, 31, 40],
        [26, 40, 40, 13, 37, 40],
      ];
      for (const [x0, y0, tx, ty, x1, y1] of blades) {
        ctx.beginPath();
        ctx.moveTo(x0, y0);
        ctx.quadraticCurveTo(x0 + (tx - x0) * 0.2, ty + 12, tx, ty);
        ctx.quadraticCurveTo(x1 - (x1 - tx) * 0.2, ty + 12, x1, y1);
        ctx.closePath();
        fillStroke(ctx);
      }
      ctx.fillStyle = '#2b8a3e';
      ctx.beginPath();
      ctx.roundRect(9, 38, 30, 5, 2.5);
      ctx.fill();
      ctx.stroke();
    },

    // 橙色斜向锥形 + 绿叶
    carrot(ctx) {
      begin(ctx, '#69db7c', '#2b7a3b');
      ctx.ellipse(31, 12, 3.8, 7.5, 0.45, 0, Math.PI * 2);
      fillStroke(ctx);
      ctx.beginPath();
      ctx.ellipse(37, 17, 3.8, 7.5, 1.15, 0, Math.PI * 2);
      fillStroke(ctx);

      begin(ctx, '#ff922b', '#a84a0a');
      ctx.moveTo(22, 15);
      ctx.quadraticCurveTo(35, 13, 34, 25);
      ctx.lineTo(13, 41);
      ctx.quadraticCurveTo(7, 42, 8, 36);
      ctx.closePath();
      fillStroke(ctx);

      ctx.strokeStyle = '#d9480f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(21, 22); ctx.lineTo(25.5, 26);
      ctx.moveTo(16, 29); ctx.lineTo(19.5, 32);
      ctx.stroke();
    },

    // 明黄竖椭圆玉米棒 + 底部绿叶
    corn(ctx) {
      begin(ctx, '#fcc419', '#8f6d00');
      ctx.ellipse(24, 20, 9, 14, 0, 0, Math.PI * 2);
      fillStroke(ctx);

      ctx.fillStyle = '#e8a600';
      for (let row = 0; row < 4; row++) {
        for (let col = 0; col < 3; col++) {
          ctx.beginPath();
          ctx.arc(19.5 + col * 4.5, 11 + row * 5.5, 1.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      begin(ctx, '#69db7c', '#2b8a3e');
      ctx.moveTo(24, 43);
      ctx.quadraticCurveTo(9, 38, 9, 21);
      ctx.quadraticCurveTo(18, 27, 24, 36);
      ctx.quadraticCurveTo(30, 27, 39, 21);
      ctx.quadraticCurveTo(39, 38, 24, 43);
      ctx.closePath();
      fillStroke(ctx);
    },

    // 黄绿色圆形菜球（花边轮廓），与深绿尖叶的青草区分
    cabbage(ctx) {
      begin(ctx, '#a9e34b', '#5c8a12');
      const n = 8;
      for (let i = 0; i < n; i++) {
        const a = (Math.PI * 2 * i) / n;
        const cx = 24 + Math.cos(a) * 10.5;
        const cy = 25 + Math.sin(a) * 10.5;
        ctx.moveTo(cx + 7, cy);
        ctx.arc(cx, cy, 7, 0, Math.PI * 2);
      }
      fillStroke(ctx);
      ctx.beginPath();
      ctx.arc(24, 25, 13, 0, Math.PI * 2);
      ctx.fill();

      begin(ctx, '#e9fac8', '#5c8a12');
      ctx.arc(24, 25, 8, 0, Math.PI * 2);
      fillStroke(ctx);
      ctx.beginPath();
      ctx.moveTo(24, 19);
      ctx.lineTo(24, 31);
      ctx.stroke();
    },

    // 白色奶瓶 + 大块蓝色标签
    milk(ctx) {
      begin(ctx, '#ffffff', '#1864ab');
      ctx.moveTo(18.5, 11);
      ctx.lineTo(29.5, 11);
      ctx.lineTo(29.5, 16);
      ctx.quadraticCurveTo(35, 20, 35, 26);
      ctx.lineTo(35, 38);
      ctx.quadraticCurveTo(35, 42, 31, 42);
      ctx.lineTo(17, 42);
      ctx.quadraticCurveTo(13, 42, 13, 38);
      ctx.lineTo(13, 26);
      ctx.quadraticCurveTo(13, 20, 18.5, 16);
      ctx.closePath();
      fillStroke(ctx);

      ctx.fillStyle = '#339af0';
      ctx.fillRect(14.1, 25, 19.8, 10);
      ctx.fillStyle = '#1c7ed6';
      ctx.beginPath();
      ctx.roundRect(17, 6.5, 14, 6, 2.5);
      ctx.fill();
      ctx.stroke();
    },

    // 红色宽口铃铛 + 金色铃舌
    bell(ctx) {
      begin(ctx, '#ffd43b', '#a51d1d');
      ctx.arc(24, 9.5, 4, 0, Math.PI * 2);
      ctx.stroke();

      begin(ctx, '#fa5252', '#a51d1d');
      ctx.moveTo(14, 33);
      ctx.quadraticCurveTo(13, 13, 24, 13);
      ctx.quadraticCurveTo(35, 13, 34, 33);
      ctx.lineTo(39, 37);
      ctx.lineTo(9, 37);
      ctx.closePath();
      fillStroke(ctx);

      begin(ctx, '#ffd43b', '#a51d1d');
      ctx.arc(24, 40, 3.6, 0, Math.PI * 2);
      fillStroke(ctx);

      ctx.strokeStyle = '#ffc9c9';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(19.5, 19);
      ctx.quadraticCurveTo(17.5, 24, 17.5, 30);
      ctx.stroke();
    },

    // 粉色毛线球 + 线头
    yarn(ctx) {
      begin(ctx, '#f06595', '#a61e4d');
      ctx.moveTo(34, 35);
      ctx.quadraticCurveTo(43, 38, 41, 29);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(23, 24, 14, 0, Math.PI * 2);
      fillStroke(ctx);

      ctx.strokeStyle = '#c2255c';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(17, 18, 11, -0.2, 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(29, 30, 11, 2.9, 4.7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(11, 27);
      ctx.quadraticCurveTo(23, 18, 36, 21);
      ctx.stroke();
    },

    // 钢灰色三齿草叉 + 短木柄（中性灰）
    fork(ctx) {
      begin(ctx, '#b07a43', '#5a3a17');
      ctx.roundRect(21.5, 26, 5, 17, 2.5);
      fillStroke(ctx);

      begin(ctx, '#adb5bd', '#343a40');
      ctx.roundRect(12, 22, 24, 6, 3);
      fillStroke(ctx);
      for (const x of [12, 21.5, 31]) {
        ctx.beginPath();
        ctx.roundRect(x, 5, 5, 20, 2.5);
        fillStroke(ctx);
      }
    },

    // 交叉刀刃 + 蓝色双环把手
    scissors(ctx) {
      begin(ctx, '#e9ecef', '#495057');
      ctx.moveTo(15, 6);
      ctx.lineTo(19, 6);
      ctx.lineTo(30, 30);
      ctx.lineTo(26, 31);
      ctx.closePath();
      fillStroke(ctx);
      ctx.beginPath();
      ctx.moveTo(33, 6);
      ctx.lineTo(29, 6);
      ctx.lineTo(18, 30);
      ctx.lineTo(22, 31);
      ctx.closePath();
      fillStroke(ctx);

      ctx.strokeStyle = '#3b5bdb';
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(15.5, 36, 5.6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(32.5, 36, 5.6, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#343a40';
      ctx.beginPath();
      ctx.arc(24, 21, 2.2, 0, Math.PI * 2);
      ctx.fill();
    },

    // 橙色火焰 + 黄色火芯 + 交叉木柴
    fire(ctx) {
      ctx.strokeStyle = '#6b3f17';
      ctx.lineCap = 'round';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(11, 41); ctx.lineTo(37, 35);
      ctx.moveTo(11, 35); ctx.lineTo(37, 41);
      ctx.stroke();

      begin(ctx, '#ff922b', '#c2410c');
      ctx.moveTo(24, 5);
      ctx.quadraticCurveTo(39, 18, 35, 31);
      ctx.quadraticCurveTo(24, 38, 13, 31);
      ctx.quadraticCurveTo(9, 18, 24, 5);
      ctx.closePath();
      fillStroke(ctx);

      ctx.fillStyle = '#ffe066';
      ctx.beginPath();
      ctx.moveTo(24, 16);
      ctx.quadraticCurveTo(31, 24, 29, 31);
      ctx.quadraticCurveTo(24, 35, 19, 31);
      ctx.quadraticCurveTo(17, 24, 24, 16);
      ctx.fill();
    },

    // 深棕树桩 + 浅色年轮截面
    stump(ctx) {
      begin(ctx, '#a0672f', '#5a3511');
      ctx.moveTo(12, 19);
      ctx.lineTo(36, 19);
      ctx.lineTo(38, 38);
      ctx.lineTo(43, 42);
      ctx.lineTo(5, 42);
      ctx.lineTo(10, 38);
      ctx.closePath();
      fillStroke(ctx);

      begin(ctx, '#f3d29b', '#5a3511');
      ctx.ellipse(24, 19, 12, 6, 0, 0, Math.PI * 2);
      fillStroke(ctx);
      ctx.lineWidth = 1.8;
      ctx.strokeStyle = '#b97c3c';
      ctx.beginPath();
      ctx.ellipse(24, 19, 6.5, 3, 0, 0, Math.PI * 2);
      ctx.stroke();
    },

    // 米色方形草捆 + 两道深棕捆绳（方形轮廓，与玉米的竖椭圆区分）
    hay(ctx) {
      begin(ctx, '#ecd08c', '#8a6a2a');
      ctx.roundRect(7, 13, 34, 24, 5);
      fillStroke(ctx);

      ctx.strokeStyle = '#c9a75c';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(10, 20); ctx.lineTo(16, 20);
      ctx.moveTo(10, 30); ctx.lineTo(16, 30);
      ctx.moveTo(21, 25); ctx.lineTo(27, 25);
      ctx.moveTo(32, 20); ctx.lineTo(38, 20);
      ctx.moveTo(32, 30); ctx.lineTo(38, 30);
      ctx.stroke();

      ctx.fillStyle = '#7a4a1f';
      ctx.fillRect(17, 13.5, 3.6, 23);
      ctx.fillRect(27.4, 13.5, 3.6, 23);
    },

    // 青色梯形水桶 + 提手
    bucket(ctx) {
      ctx.strokeStyle = '#343a40';
      ctx.lineWidth = LINE;
      ctx.beginPath();
      ctx.arc(24, 17, 11, Math.PI, 0);
      ctx.stroke();

      begin(ctx, '#3bc9db', '#0b7285');
      ctx.moveTo(10, 17);
      ctx.lineTo(38, 17);
      ctx.lineTo(33, 41);
      ctx.lineTo(15, 41);
      ctx.closePath();
      fillStroke(ctx);

      begin(ctx, '#c5f6fa', '#0b7285');
      ctx.ellipse(24, 17, 14, 4, 0, 0, Math.PI * 2);
      fillStroke(ctx);
    },

    // 紫色连指手套 + 浅紫袖口
    glove(ctx) {
      begin(ctx, '#845ef7', '#4527a0');
      ctx.ellipse(35, 24, 5.5, 4, -0.5, 0, Math.PI * 2);
      fillStroke(ctx);
      ctx.beginPath();
      ctx.roundRect(12, 7, 22, 28, 11);
      fillStroke(ctx);

      begin(ctx, '#e5dbff', '#4527a0');
      ctx.roundRect(11, 32, 24, 9, 3.5);
      fillStroke(ctx);
    },

    // 青绿刷背 + 米色刷毛
    brush(ctx) {
      begin(ctx, '#20c997', '#087f5b');
      ctx.roundRect(7, 9, 34, 14, 7);
      fillStroke(ctx);

      begin(ctx, '#fff3bf', '#087f5b');
      ctx.roundRect(10, 23, 28, 17, 3);
      fillStroke(ctx);

      ctx.strokeStyle = '#e0b84a';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      for (let x = 15; x <= 33; x += 4.5) {
        ctx.moveTo(x, 26);
        ctx.lineTo(x, 37);
      }
      ctx.stroke();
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
      ctx.fillStyle = '#868e96';
      ctx.beginPath();
      ctx.arc(24, 24, 14, 0, Math.PI * 2);
      ctx.fill();
    }

    iconCache.set(key, c);
    return c;
  }

  ns.Icons = { getIconCanvas };
})(typeof globalThis !== 'undefined' ? globalThis : window);
