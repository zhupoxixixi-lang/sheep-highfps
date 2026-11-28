(function (root) {
  'use strict';

  const ns = (root.DinoHighFPS = root.DinoHighFPS || {});
  const CONFIG =
    ns.CONFIG || (typeof require !== 'undefined' ? require('./config.js') : null);

  const MS_PER_FRAME = CONFIG ? CONFIG.MS_PER_FRAME : 1000 / 60;

  /**
   * Clamp raw delta time (ms) to prevent tab-switch tunneling spikes,
   * and express elapsed time in 60Hz-equivalent frames.
   */
  function normalizeDelta(rawDtMs, maxDtMs = 50) {
    const dtMs = Math.max(0, Math.min(rawDtMs, maxDtMs));
    return {
      dtMs,
      dtFrames: dtMs / MS_PER_FRAME,
    };
  }

  /**
   * Speed ramp:
   * - True Delta-Time mode: scales acceleration by dtFrames so 60Hz, 144Hz, 240Hz
   *   reach maxSpeed in the exact same real-world seconds.
   * - Chrome Legacy Bug mode: adds acceleration once per rendered frame (matching
   *   Chrome 158 Runner.update line 92), causing 2.4x faster acceleration at 144Hz.
   */
  function stepSpeed(currentSpeed, maxSpeed, acceleration, dtFrames, legacyBugMode = false) {
    if (currentSpeed >= maxSpeed) return currentSpeed;
    const delta = legacyBugMode ? acceleration : acceleration * dtFrames;
    return Math.min(maxSpeed, currentSpeed + delta);
  }

  /**
   * Horizontal scroll step:
   * - True Delta-Time mode: exact floating-point displacement (no sub-pixel truncation).
   * - Chrome Legacy Bug mode: Math.floor(speed * dtFrames), which at 144Hz truncates
   *   6 * 0.4167 = 2.5 -> 2 px/frame (losing ~20% effective horizontal speed!).
   */
  function stepHorizontalDisplacement(speed, dtFrames, legacyBugMode = false) {
    const raw = speed * dtFrames;
    return legacyBugMode ? Math.floor(raw) : raw;
  }

  /**
   * Jump kinematics with trapezoidal (midpoint) integration:
   *   dy = (v + 0.5 * g * dtF) * dtF
   *   v' = v + g * dtF
   * Unlike semi-implicit Euler + Math.round (Chrome legacy), trapezoidal integration
   * gives the exact continuous parabola y(t) = y0 + v0*t + 0.5*g*t^2 at ANY refresh rate!
   */
  function stepJump(state, dtFrames, legacyBugMode = false) {
    let {
      yPos,
      velocity,
      gravity,
      groundYPos,
      minJumpY,
      maxJumpY,
      speedDrop,
      speedDropCoefficient,
      dropVelocity,
      reachedMinHeight,
    } = state;

    let landed = false;

    if (legacyBugMode) {
      if (speedDrop) {
        yPos += Math.round(velocity * speedDropCoefficient * dtFrames);
      } else {
        yPos += Math.round(velocity * dtFrames);
      }
      velocity += gravity * dtFrames;
    } else {
      const accel = speedDrop ? gravity * speedDropCoefficient : gravity;
      const effectiveV = speedDrop ? velocity * speedDropCoefficient : velocity;
      // Exact continuous integration over [0, dtFrames]
      yPos += effectiveV * dtFrames + 0.5 * accel * dtFrames * dtFrames;
      velocity += gravity * dtFrames;
    }

    if (yPos < minJumpY || speedDrop) {
      reachedMinHeight = true;
    }

    if (yPos < maxJumpY || speedDrop) {
      if (reachedMinHeight && velocity < dropVelocity) {
        velocity = dropVelocity;
      }
    }

    if (yPos >= groundYPos) {
      yPos = groundYPos;
      velocity = 0;
      landed = true;
    }

    return {
      yPos,
      velocity,
      reachedMinHeight,
      landed,
    };
  }

  /**
   * Night-mode opacity transition:
   * - True Delta-Time mode: scales fadeSpeed by dtFrames (same fade duration at any Hz).
   * - Chrome Legacy Bug mode: fixed per-frame step (fades 2.4x faster at 144Hz).
   */
  function stepNightOpacity(opacity, activated, fadeSpeedPerFrame60, dtFrames, legacyBugMode = false) {
    const step = legacyBugMode ? fadeSpeedPerFrame60 : fadeSpeedPerFrame60 * dtFrames;
    if (activated) {
      return Math.min(1, opacity + step);
    }
    return Math.max(0, opacity - step);
  }

  /**
   * Dynamic obstacle gap formula matching Chrome's anti-impossible-pattern math.
   */
  function computeObstacleGapBounds(width, speed, minGapBase, gapCoefficient, maxGapCoefficient, hasAudioCues) {
    const mult = hasAudioCues ? 2 : 1;
    const minGap = Math.round((width * speed + minGapBase * gapCoefficient) * mult);
    const maxGap = Math.round(minGap * maxGapCoefficient);
    return { minGap, maxGap };
  }

  /**
   * Adjust multi-cactus collision boxes (stretch middle box, shift right box)
   * matching Chrome Obstacle.init (script_1.js line 80).
   */
  function buildObstacleCollisionBoxes(typeDef, size) {
    const boxes = typeDef.collisionBoxes.map((b) => ({ ...b }));
    if (size > 1 && boxes.length >= 3) {
      const totalWidth = typeDef.width * size;
      boxes[1].width = totalWidth - boxes[0].width - boxes[2].width;
      boxes[2].x = totalWidth - boxes[2].width;
    }
    return boxes;
  }

  function boxCompare(a, b) {
    return (
      a.x < b.x + b.width &&
      a.x + a.width > b.x &&
      a.y < b.y + b.height &&
      a.y + a.height > b.y
    );
  }

  function adjustBox(localBox, containerBox) {
    return {
      x: localBox.x + containerBox.x,
      y: localBox.y + containerBox.y,
      width: localBox.width,
      height: localBox.height,
    };
  }

  /**
   * Chrome's exact two-phase collision detection:
   * 1) Broad-phase: 1px shrunken outer AABB on both T-Rex and Obstacle.
   * 2) Narrow-phase: Pairwise check across fine-grained inner CollisionBoxes.
   */
  function checkTwoPhaseCollision(tRexRect, tRexLocalBoxes, obstacleRect, obstacleLocalBoxes) {
    const tRexOuter = {
      x: tRexRect.x + 1,
      y: tRexRect.y + 1,
      width: tRexRect.width - 2,
      height: tRexRect.height - 2,
    };
    const obstacleOuter = {
      x: obstacleRect.x + 1,
      y: obstacleRect.y + 1,
      width: obstacleRect.width - 2,
      height: obstacleRect.height - 2,
    };

    const broadHit = boxCompare(tRexOuter, obstacleOuter);
    const tRexInner = tRexLocalBoxes.map((b) => adjustBox(b, tRexOuter));
    const obstacleInner = obstacleLocalBoxes.map((b) => adjustBox(b, obstacleOuter));

    if (!broadHit) {
      return {
        collided: false,
        broadHit: false,
        tRexOuter,
        obstacleOuter,
        tRexInner,
        obstacleInner,
        hitPair: null,
      };
    }

    for (const tb of tRexInner) {
      for (const ob of obstacleInner) {
        if (boxCompare(tb, ob)) {
          return {
            collided: true,
            broadHit: true,
            tRexOuter,
            obstacleOuter,
            tRexInner,
            obstacleInner,
            hitPair: [tb, ob],
          };
        }
      }
    }

    return {
      collided: false,
      broadHit: true,
      tRexOuter,
      obstacleOuter,
      tRexInner,
      obstacleInner,
      hitPair: null,
    };
  }

  const Physics = {
    normalizeDelta,
    stepSpeed,
    stepHorizontalDisplacement,
    stepJump,
    stepNightOpacity,
    computeObstacleGapBounds,
    buildObstacleCollisionBoxes,
    boxCompare,
    checkTwoPhaseCollision,
  };

  ns.Physics = Physics;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = Physics;
  }
})(typeof globalThis !== 'undefined' ? globalThis : window);
