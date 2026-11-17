/* DayTrace — 声音：只在看得见的事件上发声，顶部一键静音 */

export const audio = {
  ctx: null,
  enabled: true,
  master: null,

  unlock() {
    if (typeof window === 'undefined') return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!this.ctx) {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
  },

  setEnabled(v) {
    this.enabled = Boolean(v);
    if (this.enabled) this.unlock();
  },

  tone({ freq = 440, dur = 0.14, type = 'sine', gain = 0.16, delay = 0, slideTo = null }) {
    if (!this.enabled) return;
    this.unlock();
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.03);
  },

  play(name) {
    if (!this.enabled) return;
    switch (name) {
      case 'check':
        this.tone({ freq: 660, dur: 0.1, type: 'triangle', gain: 0.14 });
        this.tone({ freq: 990, dur: 0.12, type: 'sine', gain: 0.1, delay: 0.06 });
        break;
      case 'uncheck':
        this.tone({ freq: 420, dur: 0.1, type: 'sine', gain: 0.1, slideTo: 300 });
        break;
      case 'tick':
        this.tone({ freq: 880, dur: 0.05, type: 'square', gain: 0.05 });
        break;
      case 'beep':
        this.tone({ freq: 740, dur: 0.11, type: 'triangle', gain: 0.13 });
        break;
      case 'finish':
        [523.25, 659.25, 783.99].forEach((f, i) =>
          this.tone({ freq: f, dur: 0.2, type: 'triangle', gain: 0.14, delay: i * 0.11 }),
        );
        break;
      case 'complete':
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
          this.tone({ freq: f, dur: 0.26, type: 'sine', gain: 0.13, delay: i * 0.085 }),
        );
        break;
      case 'error':
        this.tone({ freq: 220, dur: 0.18, type: 'sawtooth', gain: 0.08, slideTo: 160 });
        break;
      case 'open':
        this.tone({ freq: 520, dur: 0.08, type: 'sine', gain: 0.07 });
        break;
      default:
        break;
    }
  },
};
