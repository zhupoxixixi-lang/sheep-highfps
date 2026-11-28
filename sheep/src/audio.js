(function (root) {
  'use strict';

  const ns = (root.SheepHighFPS = root.SheepHighFPS || {});

  /**
   * Procedural Web Audio API sound effects (zero external assets).
   */
  class SheepAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.unlocked = false;
      this.bindIosFirstTouchUnlock();
    }

    bindIosFirstTouchUnlock() {
      if (typeof window === 'undefined') return;
      const unlock = () => {
        if (this.unlocked) return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return;
        try {
          if (!this.ctx) this.ctx = new AudioCtx();
          if (this.ctx.state === 'suspended') {
            this.ctx.resume().catch(() => {});
          }
          // iOS Safari requires playing a silent 1-sample buffer inside a direct touch gesture
          const silent = this.ctx.createBuffer(1, 1, 22050);
          const src = this.ctx.createBufferSource();
          src.buffer = silent;
          src.connect(this.ctx.destination);
          src.start(0);
          this.unlocked = true;
        } catch {
          // Ignore unlock errors; will retry on next interaction
        }
      };
      window.addEventListener('touchstart', unlock, { once: true, passive: true, capture: true });
      window.addEventListener('touchend', unlock, { once: true, passive: true, capture: true });
      window.addEventListener('pointerdown', unlock, { once: true, passive: true, capture: true });
    }

    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    tone(type, f1, f2, duration, vol = 0.08, delay = 0) {
      const ctx = this.ensure();
      if (!ctx) return;
      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(f1, t0);
      if (f2 !== f1) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, f2), t0 + duration);
      }
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.015);
    }

    playPick() {
      // Crisp wooden pop
      this.tone('triangle', 420, 680, 0.065, 0.09);
    }

    playMatch(combo = 1) {
      const shift = Math.min(1.35, 1 + (combo - 1) * 0.05);
      this.tone('sine', 523.25 * shift, 523.25 * shift, 0.075, 0.09, 0);
      this.tone('sine', 659.25 * shift, 659.25 * shift, 0.085, 0.09, 0.055);
      this.tone('triangle', 783.99 * shift, 1046.5 * shift, 0.14, 0.085, 0.11);
    }

    playProp() {
      this.tone('sine', 330, 587, 0.11, 0.08, 0);
      this.tone('sine', 587, 784, 0.1, 0.07, 0.08);
    }

    playWarning() {
      this.tone('sawtooth', 260, 210, 0.11, 0.045, 0);
    }

    playWin() {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((n, i) => this.tone('triangle', n, n, 0.18, 0.1, i * 0.09));
    }

    playLose() {
      this.tone('triangle', 310, 220, 0.16, 0.09, 0);
      this.tone('triangle', 220, 140, 0.28, 0.09, 0.15);
    }
  }

  ns.SheepAudio = SheepAudio;
})(typeof globalThis !== 'undefined' ? globalThis : window);
