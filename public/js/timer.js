/* DayTrace — 组间休息计时器（单例，切换视图不中断） */
import { audio } from './audio.js';
import { toast } from './components.js';

export const timer = {
  total: 75,
  left: 75,
  running: false,
  label: '组间休息',
  _raf: 0,
  _endAt: 0,
  _lastBeep: -1,
  _listeners: new Set(),

  subscribe(fn) {
    this._listeners.add(fn);
    return () => this._listeners.delete(fn);
  },
  emit() {
    for (const fn of this._listeners) fn(this);
  },

  set(seconds, { label, autostart = false } = {}) {
    this.total = Math.max(5, Math.round(seconds));
    this.left = this.total;
    if (label) this.label = label;
    this._lastBeep = -1;
    if (autostart) this.start();
    else {
      this.running = false;
      cancelAnimationFrame(this._raf);
      this.emit();
    }
  },

  start() {
    if (this.left <= 0) this.left = this.total;
    this.running = true;
    this._endAt = performance.now() + this.left * 1000;
    cancelAnimationFrame(this._raf);
    const loop = () => {
      if (!this.running) return;
      const remain = (this._endAt - performance.now()) / 1000;
      this.left = Math.max(0, remain);
      const whole = Math.ceil(this.left);
      if (whole <= 3 && whole >= 1 && whole !== this._lastBeep) {
        this._lastBeep = whole;
        audio.play('beep');
      }
      this.emit();
      if (this.left <= 0) {
        this.running = false;
        audio.play('finish');
        if (navigator.vibrate) navigator.vibrate([90, 60, 90]);
        toast('休息结束 — 开始下一组', { tone: 'success', duration: 3200 });
        this.emit();
        return;
      }
      this._raf = requestAnimationFrame(loop);
    };
    this._raf = requestAnimationFrame(loop);
    this.emit();
  },

  pause() {
    this.running = false;
    cancelAnimationFrame(this._raf);
    this.emit();
  },

  toggle() {
    if (this.running) this.pause();
    else this.start();
  },

  reset() {
    this.running = false;
    cancelAnimationFrame(this._raf);
    this.left = this.total;
    this._lastBeep = -1;
    this.emit();
  },

  add(seconds) {
    this.total = Math.max(5, this.total + seconds);
    this.left = Math.max(0, this.left + seconds);
    if (this.running) this._endAt = performance.now() + this.left * 1000;
    this.emit();
  },
};
