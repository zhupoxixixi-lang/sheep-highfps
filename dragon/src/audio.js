(function (root) {
  'use strict';

  const ns = (root.DragonHighFPS = root.DragonHighFPS || {});

  /**
   * Procedural Web Audio API water & pentatonic chime synth (zero external assets).
   * 在首个用户手势里解锁 iOS Safari 的音频（静音样本 + 确认 running）。
   */
  class DragonAudio {
    constructor() {
      this.ctx = null;
      this.enabled = true;
      this.unlocked = false;
      this.bindIosFirstTouchUnlock();
    }

    /**
     * L10：iOS 只认 touchend / click 等手势里的 resume()。
     * 不用 { once: true }，直到 ctx.state === 'running' 才算解锁并移除监听。
     */
    bindIosFirstTouchUnlock() {
      if (typeof window === 'undefined') return;
      const events = ['touchend', 'pointerup', 'click', 'keydown'];
      const opts = { passive: true, capture: true };
      const cleanup = () => {
        for (const type of events) window.removeEventListener(type, unlock, opts);
      };
      const unlock = () => {
        if (this.unlocked) return;
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) {
          cleanup();
          return;
        }
        try {
          if (!this.ctx) this.ctx = new AudioCtx();
          // iOS Safari 需要在手势里播放一个静音样本
          const silent = this.ctx.createBuffer(1, 1, 22050);
          const src = this.ctx.createBufferSource();
          src.buffer = silent;
          src.connect(this.ctx.destination);
          src.start(0);
          const done = () => {
            if (this.ctx && this.ctx.state === 'running') {
              this.unlocked = true;
              cleanup();
            }
          };
          if (this.ctx.state === 'running') done();
          else this.ctx.resume().then(done).catch(() => {});
        } catch {
          // 下一次手势再试
        }
      };
      for (const type of events) window.addEventListener(type, unlock, opts);
    }

    ensure() {
      if (!this.enabled) return null;
      if (!this.ctx) {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
      }
      if (this.ctx.state !== 'running') {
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
      osc.stop(t0 + duration + 0.02);
    }

    playEat(combo = 1) {
      const shift = Math.min(1.45, 1 + (combo - 1) * 0.06);
      // Crisp water droplet bloop
      this.tone('sine', 340 * shift, 660 * shift, 0.08, 0.09, 0);
      this.tone('triangle', 520 * shift, 780 * shift, 0.06, 0.045, 0.025);
    }

    playCascade() {
      this.tone('sine', 523.25, 659.25, 0.09, 0.08, 0);
      this.tone('triangle', 659.25, 783.99, 0.11, 0.075, 0.06);
    }

    playEvolve(level = 2) {
      // Chinese pentatonic ascending shimmer (C-D-E-G-A-C)
      const scale = [392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
      const baseIdx = Math.min(3, Math.floor((level - 2) / 2));
      const notes = [scale[baseIdx], scale[baseIdx + 1], scale[baseIdx + 2], scale[baseIdx + 4]];
      notes.forEach((n, i) => {
        this.tone('triangle', n, n * 1.02, 0.18, 0.09, i * 0.065);
      });
    }

    playSkill(skill) {
      if (skill === 'dash') {
        this.tone('sine', 260, 620, 0.14, 0.08, 0);
      } else if (skill === 'shield') {
        this.tone('sine', 440, 660, 0.14, 0.075, 0);
        this.tone('triangle', 660, 880, 0.16, 0.065, 0.07);
      } else {
        this.tone('sine', 330, 520, 0.18, 0.07, 0);
        this.tone('sine', 520, 740, 0.18, 0.06, 0.09);
      }
    }

    playDowngrade() {
      this.tone('sawtooth', 260, 150, 0.18, 0.065, 0);
      this.tone('triangle', 180, 110, 0.22, 0.08, 0.09);
    }

    playShieldBreak() {
      this.tone('triangle', 620, 320, 0.16, 0.08, 0);
    }

    playWin() {
      // 通关五声音阶号角
      const notes = [523.25, 587.33, 659.25, 783.99, 1046.5, 1318.5];
      notes.forEach((n, i) => {
        this.tone('triangle', n, n, 0.28, 0.1, i * 0.085);
        this.tone('sine', n * 0.5, n * 0.5, 0.32, 0.06, i * 0.085);
      });
    }

    playLose() {
      this.tone('triangle', 300, 210, 0.18, 0.09, 0);
      this.tone('triangle', 210, 125, 0.3, 0.09, 0.16);
    }
  }

  ns.DragonAudio = DragonAudio;
})(typeof globalThis !== 'undefined' ? globalThis : window);
