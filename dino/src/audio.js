(function (root) {
  'use strict';

  const ns = (root.DinoHighFPS = root.DinoHighFPS || {});

  /**
   * Procedural Web Audio API synthesizer:
   * - Short square-wave SFX (jump, 100-point chime, crash thud)
   * - Audio cue mode: dual detuned triangle oscillators (+1Hz / -2Hz)
   *   for footsteps & obstacle proximity alerts.
   */
  class SoundEngine {
    constructor() {
      this.ctx = null;
      this.panner = null;
      this.sfxEnabled = true;
      this.audioCuesEnabled = false;
      this.footstepTimerId = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = root.AudioContext || root.webkitAudioContext;
        if (!AudioCtx) return null;
        this.ctx = new AudioCtx();
        this.panner = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : null;
      }
      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    /**
     * iOS only unlocks Web Audio inside certain gestures (touchend / click / keydown),
     * so keep listening until the context really reports 'running'.
     */
    installUnlock(target) {
      if (!target || typeof target.addEventListener !== 'function') return;
      const events = ['touchend', 'pointerup', 'click', 'keydown'];
      const handler = () => {
        const ctx = this.ensureContext();
        if (!ctx) {
          remove();
          return;
        }
        const done = () => {
          if (ctx.state === 'running') remove();
        };
        if (ctx.state === 'running') done();
        else ctx.resume().then(done, () => {});
      };
      const remove = () => events.forEach((ev) => target.removeEventListener(ev, handler, true));
      events.forEach((ev) => target.addEventListener(ev, handler, true));
    }

    playSquareTone(freqStart, freqEnd, duration, gainPeak = 0.08, delay = 0) {
      if (!this.sfxEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;

      const t0 = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();

      osc.type = 'square';
      osc.frequency.setValueAtTime(freqStart, t0);
      if (freqEnd !== freqStart) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t0 + duration);
      }

      gain.gain.setValueAtTime(gainPeak, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + duration + 0.01);
    }

    playJump() {
      this.playSquareTone(340, 620, 0.085, 0.065);
    }

    playScoreMilestone() {
      this.playSquareTone(587.33, 587.33, 0.075, 0.07, 0);
      this.playSquareTone(880.0, 880.0, 0.16, 0.075, 0.085);
    }

    playHit() {
      this.playSquareTone(190, 68, 0.16, 0.1);
      this.playSquareTone(110, 48, 0.18, 0.08, 0.04);
    }

    // Dual detuned triangle oscillator note
    playDualTriangle(frequency, startTime, duration, vol = 0.03, pan = 0) {
      const ctx = this.ensureContext();
      if (!ctx) return;

      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const volume = ctx.createGain();

      osc1.type = 'triangle';
      osc2.type = 'triangle';
      osc1.frequency.value = frequency + 1;
      osc2.frequency.value = frequency - 2;

      volume.gain.setValueAtTime(vol, startTime);
      volume.gain.setValueAtTime(vol, Math.max(startTime, startTime + duration - 0.04));
      volume.gain.linearRampToValueAtTime(0.00001, startTime + duration);

      if (this.panner) {
        this.panner.pan.value = pan;
        osc1.connect(volume);
        osc2.connect(volume);
        volume.connect(this.panner);
        this.panner.connect(ctx.destination);
      } else {
        osc1.connect(volume);
        osc2.connect(volume);
        volume.connect(ctx.destination);
      }

      osc1.start(startTime);
      osc2.start(startTime);
      osc1.stop(startTime + duration + 0.01);
      osc2.stop(startTime + duration + 0.01);
    }

    startAudioCueBackground() {
      if (!this.audioCuesEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      this.playDualTriangle(493.883, now, 0.116, 0.04);
      this.playDualTriangle(659.255, now + 0.116, 0.232, 0.04);
      this.startFootsteps();
    }

    startFootsteps() {
      if (!this.audioCuesEnabled || this.footstepTimerId !== null) return;
      this.footstepTimerId = root.setInterval(() => {
        if (!this.audioCuesEnabled || !this.ctx || this.ctx.state !== 'running') return;
        const now = this.ctx.currentTime;
        this.playDualTriangle(73.42, now, 0.05, 0.09);
        this.playDualTriangle(69.3, now + 0.116, 0.116, 0.09);
      }, 280);
    }

    stopFootsteps(withCadence = false) {
      if (this.footstepTimerId !== null) {
        root.clearInterval(this.footstepTimerId);
        this.footstepTimerId = null;
        if (withCadence && this.audioCuesEnabled && this.ctx) {
          const now = this.ctx.currentTime;
          this.playDualTriangle(103.83, now, 0.232, 0.025);
          this.playDualTriangle(116.54, now + 0.116, 0.232, 0.025);
        }
      }
    }

    playAudioCueJumpAlert() {
      if (!this.audioCuesEnabled) return;
      const ctx = this.ensureContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      this.playDualTriangle(659.25, now, 0.116, 0.12, -0.5);
      this.playDualTriangle(880.0, now + 0.116, 0.232, 0.12, -0.5);
    }

    stopAll() {
      this.stopFootsteps(false);
    }
  }

  ns.SoundEngine = SoundEngine;
})(typeof globalThis !== 'undefined' ? globalThis : window);
