/* Girdi: klavye+fare ve dokunmatik (sol joystick, sağ saldırı, süper, top atma). */
export class Controls {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = {};
    this.mouse = { x: 0, y: 0, down: false, active: false };
    this.touch = { joy: null, atk: null, sup: null };
    this.joyVec = { x: 0, y: 0 };
    this.aimVec = null; this.aimDrag = false;
    this.fireUntil = 0;
    this.onSuper = null; this.onKick = null;
    this.isTouch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    this._bound = [];
    this.attackRange = 300;
  }
  bind(t, ev, fn, opt) { t.addEventListener(ev, fn, opt); this._bound.push([t, ev, fn, opt]); }
  attach() {
    const kd = e => {
      if (e.repeat) return; this.keys[e.code] = true;
      if (e.code === 'KeyE' || e.code === 'Space') { e.preventDefault(); this.onKick && this.onKick(); }
      if (e.code === 'KeyQ') this.onSuper && this.onSuper();
    };
    this.bind(window, 'keydown', kd); this.bind(window, 'keyup', e => { this.keys[e.code] = false; });
    this.bind(window, 'blur', () => { this.keys = {}; this.mouse.down = false; });
    const c = this.canvas;
    this.bind(c, 'mousemove', e => { this.mouse.x = e.offsetX; this.mouse.y = e.offsetY; this.mouse.active = true; });
    this.bind(c, 'mousedown', e => { this.mouse.x = e.offsetX; this.mouse.y = e.offsetY; this.mouse.active = true; if (e.button === 0) this.mouse.down = true; if (e.button === 2) { this.onSuper && this.onSuper(); } });
    this.bind(window, 'mouseup', e => { if (e.button === 0) this.mouse.down = false; });
    this.bind(c, 'contextmenu', e => e.preventDefault());
    const ui = document.getElementById('touch-ui');
    if (this.isTouch) { ui.classList.remove('hidden'); this.setupTouch(); }
  }
  setupTouch() {
    const joyZone = document.getElementById('joy-zone'), base = document.getElementById('joy-base'), knob = document.getElementById('joy-knob');
    const atk = document.getElementById('btn-attack'), sup = document.getElementById('btn-super'), kick = document.getElementById('btn-kick');
    const R = 60;
    const jMove = (t) => { let dx = t.clientX - this.touch.joy.ox, dy = t.clientY - this.touch.joy.oy; const l = Math.hypot(dx, dy); if (l > R) { dx = dx / l * R; dy = dy / l * R; } knob.style.transform = `translate(${dx}px,${dy}px)`; const m = Math.min(1, l / R); this.joyVec = l < 8 ? { x: 0, y: 0 } : { x: dx / (l > R ? R : l) * m, y: dy / (l > R ? R : l) * m }; };
    this.bind(joyZone, 'touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; if (this.touch.joy) return; this.touch.joy = { id: t.identifier, ox: t.clientX, oy: t.clientY }; const r = joyZone.getBoundingClientRect(); base.style.display = 'block'; base.style.left = (t.clientX - r.left) + 'px'; base.style.top = (t.clientY - r.top) + 'px'; knob.style.transform = ''; }, { passive: false });
    this.bind(window, 'touchmove', e => {
      for (const t of e.changedTouches) {
        if (this.touch.joy && t.identifier === this.touch.joy.id) jMove(t);
        for (const k of ['atk', 'sup']) if (this.touch[k] && t.identifier === this.touch[k].id) { const o = this.touch[k]; const dx = t.clientX - o.ox, dy = t.clientY - o.oy; const l = Math.hypot(dx, dy); if (l > 14) { o.drag = true; this.aimVec = { x: dx, y: dy, l, who: k }; } }
      }
    }, { passive: true });
    const end = e => {
      for (const t of e.changedTouches) {
        if (this.touch.joy && t.identifier === this.touch.joy.id) { this.touch.joy = null; this.joyVec = { x: 0, y: 0 }; base.style.display = 'none'; }
        if (this.touch.atk && t.identifier === this.touch.atk.id) { this.touch.atk = null; if (this.aimVec && this.aimVec.who === 'atk') this.aimVec = null; this.fireUntil = Math.max(this.fireUntil, performance.now() + 130); }
        if (this.touch.sup && t.identifier === this.touch.sup.id) { const o = this.touch.sup; this.touch.sup = null; const v = this.aimVec && this.aimVec.who === 'sup' ? this.aimVec : null; if (v) this.aimVec = null; this.onSuper && this.onSuper(v); }
      }
    };
    this.bind(window, 'touchend', end); this.bind(window, 'touchcancel', end);
    this.bind(atk, 'touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; this.touch.atk = { id: t.identifier, ox: t.clientX, oy: t.clientY, drag: false }; }, { passive: false });
    this.bind(sup, 'touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; this.touch.sup = { id: t.identifier, ox: t.clientX, oy: t.clientY, drag: false }; }, { passive: false });
    this.bind(kick, 'touchstart', e => { e.preventDefault(); this.onKick && this.onKick(); }, { passive: false });
  }
  get move() {
    let x = 0, y = 0; const k = this.keys;
    if (k.KeyA || k.ArrowLeft) x -= 1; if (k.KeyD || k.ArrowRight) x += 1; if (k.KeyW || k.ArrowUp) y -= 1; if (k.KeyS || k.ArrowDown) y += 1;
    if (x || y) { const l = Math.hypot(x, y); return { x: x / l, y: y / l }; }
    return this.joyVec;
  }
  get firing() { return this.mouse.down || !!this.touch.atk || performance.now() < this.fireUntil; }
  get touchAiming() { return !!(this.touch.atk || this.touch.sup || performance.now() < this.fireUntil); }
  detach() { this._bound.forEach(([t, e, f, o]) => t.removeEventListener(e, f, o)); this._bound = []; this.keys = {}; document.getElementById('touch-ui').classList.add('hidden'); document.getElementById('joy-base').style.display = 'none'; }
}
