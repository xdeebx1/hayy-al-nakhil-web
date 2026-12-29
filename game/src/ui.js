// واجهة المستخدم العربية: شاشة تحميل، شاشة بداية، HUD
export class UI {
  constructor() {
    this.loader = document.getElementById('loader');
    this.start = document.getElementById('start');
    this.hud = document.getElementById('hud');
    this.pause = document.getElementById('pause');
    this.bar = document.getElementById('bar-fill');
    this.status = document.getElementById('load-status');
    this.pct = document.getElementById('load-pct');
    this.clock = document.getElementById('clock');
    this.speed = document.getElementById('speed');
    this.prompt = document.getElementById('prompt');
    this.hints = document.getElementById('hints');
    this._promptOn = false;
  }

  progress(p, text) {
    const v = Math.round(Math.max(0, Math.min(1, p)) * 100);
    if (this.bar) this.bar.style.width = v + '%';
    if (this.pct) this.pct.textContent = v + '%';
    if (text && this.status) this.status.textContent = text;
  }

  showStart() {
    if (this.loader) this.loader.classList.add('hidden');
    if (this.start) this.start.classList.remove('hidden');
  }

  beginPlay() {
    if (this.start) this.start.classList.add('hidden');
    if (this.pause) this.pause.classList.add('hidden');
    if (this.hud) this.hud.classList.remove('hidden');
  }

  setPaused(on) {
    if (this.pause) this.pause.classList.toggle('hidden', !on);
  }

  setClock(str) { if (this.clock) this.clock.textContent = str; }

  setSpeed(kmh, visible) {
    if (!this.speed) return;
    this.speed.hidden = !visible;
    if (visible) this.speed.textContent = Math.round(kmh) + ' كم/س';
  }

  setPrompt(on, text) {
    if (!this.prompt) return;
    if (text) this.prompt.innerHTML = text;
    if (on !== this._promptOn) {
      this.prompt.classList.toggle('hidden', !on);
      this._promptOn = on;
    }
  }

  setHints(text) { if (this.hints) this.hints.textContent = text; }
}
