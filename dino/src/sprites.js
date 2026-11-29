(function (root) {
  'use strict';

  const ns = (root.DinoHighFPS = root.DinoHighFPS || {});

  /**
   * Original flat-vector sprites for 沙丘快跑 (B5: rounded rects / circles / capsules,
   * <= 4 flat colours per object, one soft pre-baked shadow).
   *
   * Every sprite is drawn ONCE into an offscreen canvas per (palette, dpr) and the game
   * loop only calls drawImage. Each sprite keeps the gameplay bounding box from config.js:
   *   runner 44x47 (ducking 59x47, drawn on the same yPos), small rock 17x35,
   *   large rock 25x50, flyer 46x40. Ground sprites put their bottom at local y where
   *   the world y equals 191 so everything stands on the horizon line.
   */

  const PAD = 4; // room for the baked shadow and anti-aliasing
  const SHADOW = 'rgba(0, 0, 0, 0.12)';

  function makeCanvas(w, h) {
    if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }

  function capsule(ctx, x, y, w, h) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, Math.min(w, h) / 2);
    ctx.fill();
  }

  function rrect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  }

  function circle(ctx, cx, cy, r) {
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  function ellipse(ctx, cx, cy, rx, ry, rot = 0) {
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  /** Bake drawFn(ctx) into a w x h logical sprite with a single soft drop shadow. */
  function bake(w, h, dpr, drawFn, withShadow = true) {
    const pw = Math.ceil((w + PAD * 2) * dpr);
    const ph = Math.ceil((h + PAD * 2) * dpr);
    const shape = makeCanvas(pw, ph);
    const sctx = shape.getContext('2d');
    sctx.setTransform(dpr, 0, 0, dpr, PAD * dpr, PAD * dpr);
    drawFn(sctx);
    if (!withShadow) return { canvas: shape, w, h };

    const out = makeCanvas(pw, ph);
    const octx = out.getContext('2d');
    octx.shadowColor = SHADOW;
    octx.shadowBlur = 0;
    octx.shadowOffsetX = 0;
    octx.shadowOffsetY = 2 * dpr; // shadow offsets ignore the transform → device px
    octx.drawImage(shape, 0, 0);
    return { canvas: out, w, h };
  }

  /* ---------------- Runner: round-headed little dune dino (faces right) ---------------- */

  // pose: 'IDLE' | 'BLINK' | 'RUN1' | 'RUN2' | 'CRASHED'
  function drawRunnerStanding(ctx, p, pose) {
    // Tail (tilted capsule-ish ellipse)
    ctx.fillStyle = p.player;
    ellipse(ctx, 8.5, 25, 8.5, 4.2, -0.45);

    // Legs: run frames lift one leg
    const backLift = pose === 'RUN1' ? 5 : 0;
    const frontLift = pose === 'RUN2' ? 5 : 0;
    capsule(ctx, 12.5, 31, 6, 13 - backLift);
    capsule(ctx, 23, 31, 6, 13 - frontLift);

    // Body + three rounded back bumps
    ellipse(ctx, 21, 28, 13, 10);
    circle(ctx, 13.5, 20.5, 3);
    circle(ctx, 18.5, 18.2, 3);

    // Head + snout
    circle(ctx, 31, 12, 10.5);
    rrect(ctx, 32, 11, 11.5, 9, 4.5);

    // Belly + cheek
    ctx.fillStyle = p.playerLight;
    ellipse(ctx, 25.5, 31, 7, 5.8);
    circle(ctx, 39, 17.2, 1.7);

    // Little arm
    ctx.fillStyle = p.player;
    capsule(ctx, 30, 25, 6, 3.6);

    drawRunnerEye(ctx, p, pose, 33.5, 9, 4);
  }

  function drawRunnerEye(ctx, p, pose, ex, ey, r) {
    if (pose === 'BLINK') {
      ctx.fillStyle = p.pupil;
      capsule(ctx, ex - r, ey - 0.8, r * 2, 2);
      return;
    }
    ctx.fillStyle = p.eye;
    circle(ctx, ex, ey, r);
    if (pose === 'CRASHED') {
      ctx.strokeStyle = p.pupil;
      ctx.lineWidth = 1.6;
      ctx.lineCap = 'round';
      const d = r * 0.5;
      ctx.beginPath();
      ctx.moveTo(ex - d, ey - d);
      ctx.lineTo(ex + d, ey + d);
      ctx.moveTo(ex + d, ey - d);
      ctx.lineTo(ex - d, ey + d);
      ctx.stroke();
      return;
    }
    ctx.fillStyle = p.pupil;
    circle(ctx, ex + r * 0.3, ey + r * 0.08, r * 0.55);
  }

  // Ducking: long low body, head forward; occupies local y 20..44 inside a 59x47 box.
  function drawRunnerDucking(ctx, p, frame) {
    ctx.fillStyle = p.player;
    ellipse(ctx, 8.5, 34, 8.5, 3.6, -0.2);
    const backLift = frame === 0 ? 3 : 0;
    const frontLift = frame === 1 ? 3 : 0;
    capsule(ctx, 16, 36, 5.5, 8 - backLift);
    capsule(ctx, 28, 36, 5.5, 8 - frontLift);
    ellipse(ctx, 26.5, 34, 18, 8.6);
    circle(ctx, 17.5, 26.6, 2.6);
    circle(ctx, 23.5, 25.6, 2.6);
    circle(ctx, 47, 30.5, 9.5);
    rrect(ctx, 49, 29.5, 9.5, 7.5, 3.7);

    ctx.fillStyle = p.playerLight;
    ellipse(ctx, 31, 37.5, 9, 4.2);
    circle(ctx, 55, 34.5, 1.5);

    drawRunnerEye(ctx, p, 'RUN1', 49.5, 27.5, 3.3);
  }

  /* ---------------- Obstacles ---------------- */

  // Small: three stacked pebbles (variant B grows a tiny succulent instead of the top pebble).
  function drawRockSmall(ctx, p, variant) {
    ctx.fillStyle = p.rock;
    ellipse(ctx, 8.5, 26.5, 8.5, 5.5);
    ellipse(ctx, 8.5, 17, 6.6, 5.4);
    if (variant === 0) {
      ellipse(ctx, 8, 7.2, 4.8, 5.4);
    }
    ctx.fillStyle = p.rockShade;
    ellipse(ctx, 10.5, 29.2, 5.5, 2.4);
    ellipse(ctx, 10, 19.6, 4, 2.2);
    ctx.fillStyle = p.rockLight;
    capsule(ctx, 3.5, 23.5, 5, 2.4);
    capsule(ctx, 5, 14, 4, 2.2);
    if (variant === 0) {
      capsule(ctx, 5.6, 4.4, 3, 2.2);
    } else {
      // Succulent rosette: three rounded leaves
      ctx.fillStyle = p.plant;
      ellipse(ctx, 8.5, 6.5, 2.6, 6, 0);
      ellipse(ctx, 5.2, 8.8, 2.4, 4.6, -0.6);
      ellipse(ctx, 11.8, 8.8, 2.4, 4.6, 0.6);
    }
  }

  // Large: wind-carved rock pillar with a wide cap (variant B adds a side boulder).
  function drawRockLarge(ctx, p, variant) {
    ctx.fillStyle = p.rock;
    ellipse(ctx, 12.5, 43, 12.5, 4.6);
    capsule(ctx, 7, 9, 11, 36);
    rrect(ctx, 2.5, 2, 20, 12, 6);
    if (variant === 1) {
      ellipse(ctx, 19.5, 39, 4.8, 4.4);
    }
    ctx.fillStyle = p.rockShade;
    rrect(ctx, 13.5, 14, 4.5, 28, 2.2);
    rrect(ctx, 4, 10.5, 17, 3.5, 1.75);
    ctx.fillStyle = p.rockLight;
    capsule(ctx, 9, 17, 2.6, 18);
    capsule(ctx, 6, 4.5, 8, 2.4);
  }

  // Flyer: round dune bird facing left; frame 0 wing up, frame 1 wing down.
  function drawFlyer(ctx, p, frame) {
    ctx.fillStyle = p.flyer;
    if (frame === 0) {
      ellipse(ctx, 28, 9, 10.5, 4.3, -0.38);
    }
    capsule(ctx, 32, 13.5, 11, 4.2);
    capsule(ctx, 32, 18.5, 9, 4.2);
    circle(ctx, 25, 18, 9.5);
    circle(ctx, 13, 16, 6);
    if (frame === 1) {
      ellipse(ctx, 28, 27.5, 10.5, 4.3, 0.38);
    }
    ctx.fillStyle = p.flyerLight;
    ellipse(ctx, 23.5, 22.5, 6.2, 3.8);
    circle(ctx, 11.4, 14.4, 2.5);
    ctx.fillStyle = p.beak;
    capsule(ctx, 2, 15.2, 7.5, 3.8);
    ctx.fillStyle = p.pupil;
    circle(ctx, 10.8, 14.5, 1.3);
  }

  function drawCloudShape(ctx, p) {
    ctx.fillStyle = p.cloud;
    capsule(ctx, 0, 6, 46, 9);
    circle(ctx, 15, 7.5, 6.5);
    circle(ctx, 27, 5.5, 5.5);
  }

  /** Bake every sprite for one palette. Cheap (~20 small canvases); called on theme / dpr change. */
  function createAtlas(palette, dpr) {
    const standing = (pose) => bake(44, 47, dpr, (c) => drawRunnerStanding(c, palette, pose));
    return {
      dpr,
      runner: {
        IDLE: standing('IDLE'),
        BLINK: standing('BLINK'),
        RUN1: standing('RUN1'),
        RUN2: standing('RUN2'),
        CRASHED: standing('CRASHED'),
        DUCK1: bake(59, 47, dpr, (c) => drawRunnerDucking(c, palette, 0)),
        DUCK2: bake(59, 47, dpr, (c) => drawRunnerDucking(c, palette, 1)),
      },
      rockSmall: [0, 1].map((v) => bake(17, 35, dpr, (c) => drawRockSmall(c, palette, v))),
      rockLarge: [0, 1].map((v) => bake(25, 50, dpr, (c) => drawRockLarge(c, palette, v))),
      flyer: [0, 1].map((f) => bake(46, 40, dpr, (c) => drawFlyer(c, palette, f))),
      cloud: bake(46, 16, dpr, (c) => drawCloudShape(c, palette), false),
    };
  }

  function blit(ctx, sprite, x, y) {
    ctx.drawImage(sprite.canvas, x - PAD, y - PAD, sprite.w + PAD * 2, sprite.h + PAD * 2);
  }

  function drawRunner(ctx, atlas, pose, x, y) {
    blit(ctx, atlas.runner[pose] || atlas.runner.IDLE, x, y);
  }

  function drawRocks(ctx, atlas, type, size, x, y) {
    const isLarge = type === 'rockLarge';
    const list = isLarge ? atlas.rockLarge : atlas.rockSmall;
    const stepW = isLarge ? 25 : 17;
    for (let i = 0; i < size; i++) {
      blit(ctx, list[i % 2], x + i * stepW, y);
    }
  }

  function drawFlyerSprite(ctx, atlas, frame, x, y) {
    blit(ctx, atlas.flyer[frame % 2], x, y);
  }

  function drawCloud(ctx, atlas, x, y) {
    blit(ctx, atlas.cloud, x, y);
  }

  function drawMoon(ctx, phaseIndex, x, y, color, bgColor) {
    const radius = 15;
    const cx = x + radius;
    const cy = y + radius;
    ctx.fillStyle = color;
    circle(ctx, cx, cy, radius);
    // 7 phases (index 3 = full moon): carve the crescent with the sky colour
    const offsets = [-14, -10, -5, 99, 5, 10, 14];
    const cut = offsets[phaseIndex % offsets.length];
    if (cut !== 99) {
      ctx.fillStyle = bgColor;
      circle(ctx, cx + cut, cy - 2, radius - 1.5);
    }
  }

  function drawStar(ctx, x, y, variant, color) {
    ctx.fillStyle = color;
    if (variant % 2 === 0) {
      capsule(ctx, x - 1, y - 4, 2, 8);
      capsule(ctx, x - 4, y - 1, 8, 2);
    } else {
      circle(ctx, x, y, 1.6);
    }
  }

  ns.Sprites = {
    createAtlas,
    drawRunner,
    drawRocks,
    drawFlyer: drawFlyerSprite,
    drawCloud,
    drawMoon,
    drawStar,
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
