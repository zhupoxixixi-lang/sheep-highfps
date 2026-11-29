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

    /**
     * L10：iOS 只在 touchend / click 等“真正的手势”里允许启动音频。
     * 不再用 { once: true }，也不在第一次 touchstart 时就假定成功：
     * 每次手势都尝试 resume，只有确认 ctx.state === 'running' 后才标记解锁并移除监听。
     */
    bindIosFirstTouchUnlock() {
      if (typeof window === 'undefined') return;
      const events = ['touchstart', 'touchend', 'pointerup', 'click', 'keydown'];
      const opts = { passive: true, capture: true };
      const detach = () => {
        for (const ev of events) window.removeEventListener(ev, unlock, opts);
      };
      const markIfRunning = () => {
        if (this.ctx && this.ctx.state === 'running' && !this.unlocked) {
          this.unlocked = true;
          detach();
        }
      };
      const unlock = () => {
        if (this.unlocked) return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
          detach();
          return;
        }
        try {
          if (!this.ctx) this.ctx = new AudioCtx();
          // iOS Safari requires playing a silent 1-sample buffer inside a direct gesture
          const silent = this.ctx.createBuffer(1, 1, 22050);
          const src = this.ctx.createBufferSource();
          src.buffer = silent;
          src.connect(this.ctx.destination);
          src.start(0);
          if (this.ctx.state !== 'running') {
            const p = this.ctx.resume();
            if (p && typeof p.then === 'function') p.then(markIfRunning, () => {});
          }
          markIfRunning();
        } catch {
          // Ignore unlock errors; will retry on next interaction
        }
      };
      for (const ev of events) window.addEventListener(ev, unlock, opts);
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
