// إدخال: كيبورد + ماوس + عجلة (يشتغل مع أو بدون pointer lock)
export class Input {
  constructor(dom) {
    this.dom = dom;
    this.keys = Object.create(null);
    this.mouseDX = 0;
    this.mouseDY = 0;
    this.wheelDelta = 0;
    this.dragging = false;
    this.pointerLocked = false;
    this.onKeyDown = null;
    this.onKeyUp = null;
    this._lastX = 0;
    this._lastY = 0;

    window.addEventListener('keydown', (e) => {
      if (e.code === 'Space' || e.code.startsWith('Arrow')) e.preventDefault();
      if (!this.keys[e.code]) { this.keys[e.code] = true; if (this.onKeyDown) this.onKeyDown(e.code, e); }
      else this.keys[e.code] = true;
    });
    window.addEventListener('keyup', (e) => {
      this.keys[e.code] = false;
      if (this.onKeyUp) this.onKeyUp(e.code, e);
    });
    window.addEventListener('blur', () => { this.keys = Object.create(null); this.dragging = false; });

    dom.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      this.dragging = true;
      this._lastX = e.clientX; this._lastY = e.clientY;
      if (!this.pointerLocked && dom.requestPointerLock) {
        try { dom.requestPointerLock(); } catch (_) {}
      }
    });
    window.addEventListener('pointerup', () => { this.dragging = false; });
    window.addEventListener('pointermove', (e) => {
      if (this.pointerLocked) {
        this.mouseDX += e.movementX || 0;
        this.mouseDY += e.movementY || 0;
      } else if (this.dragging) {
        this.mouseDX += e.clientX - this._lastX;
        this.mouseDY += e.clientY - this._lastY;
        this._lastX = e.clientX; this._lastY = e.clientY;
      }
    });
    document.addEventListener('pointerlockchange', () => {
      this.pointerLocked = document.pointerLockElement === dom;
      if (!this.pointerLocked) this.dragging = false;
    });
    dom.addEventListener('wheel', (e) => { e.preventDefault(); this.wheelDelta += e.deltaY; }, { passive: false });
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  down(code) { return !!this.keys[code]; }
  axis() {
    let x = 0, z = 0;
    if (this.down('KeyW') || this.down('ArrowUp')) z -= 1;
    if (this.down('KeyS') || this.down('ArrowDown')) z += 1;
    if (this.down('KeyA') || this.down('ArrowLeft')) x -= 1;
    if (this.down('KeyD') || this.down('ArrowRight')) x += 1;
    return { x, z };
  }
  run() { return this.down('ShiftLeft') || this.down('ShiftRight'); }
  takeMouse() { const d = { x: this.mouseDX, y: this.mouseDY }; this.mouseDX = 0; this.mouseDY = 0; return d; }
  takeWheel() { const w = this.wheelDelta; this.wheelDelta = 0; return w; }
  exitPointerLock() { if (document.pointerLockElement) document.exitPointerLock(); }
}
