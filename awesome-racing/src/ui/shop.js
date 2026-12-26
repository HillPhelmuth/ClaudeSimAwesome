// The garage behind its screen: what each car is fitted with, the camera around it, and moving decals by hand.
import * as THREE from 'three'
import { CARS, DEFAULT, KITS, RIMS } from '../cars/specs.js'
import { PAINT, clean, cleanPaint, covers, design, limits, pack, spotOn, toLook, unpack, viewAt } from '../cars/livery.js'
import { measure } from '../cars/bench.js'
import { MAT_NAMES } from '../render/car.js'
import { idleInput } from '../sim/car.js'
import { clamp, damp } from '../sim/noise.js'

const SHOTS = { // yaw from the nose towards the car's left, pitch, distance, and what to look at
  Car: [0.62, 0.2, 7.2, [0, 0.5, 0.1]], Engine: [0.5, 0.75, 4.2, [0, 0.62, 1.1]], Body: [2.45, 0.24, 7, [0, 0.6, 0]], Wheels: [0.98, 0.1, 3.5, [0.7, 0.38, 1.25]], Setup: [1.5, 0.06, 6.6, [0, 0.45, 0]], Paint: [0.8, 0.26, 6.6, [0, 0.5, 0.1]], Livery: [1.45, 0.16, 6.4, [0, 0.6, 0]],
}
const FACE = { sides: 1.5708, left: 1.5708, right: -1.5708, top: 0.9, front: 0, rear: Math.PI }
const copy = (v) => JSON.parse(JSON.stringify(v))

export class Shop {
  constructor(game) { this.game = game; this.tab = 'Car'; this.sel = -1; this.past = []; this.v = null; this.on = false }
  get cfg() { return this.game.mine() }
  open() { const G = this.game, c = G.canvas; this.on = true; this.v = null; this.past = []; this.sel = -1; this.view('Car', true); G.camera = (cam, dt, real) => this.frame(cam, real); this.off = []; const on = (k, f, o) => { c.addEventListener(k, f, o); this.off.push(() => c.removeEventListener(k, f, o)) }; on('pointerdown', (e) => this.down(e)); on('pointermove', (e) => this.move(e)); on('pointerup', (e) => this.up(e)); on('pointercancel', (e) => this.up(e)); on('wheel', (e) => this.wheel(e), { passive: false }); const key = (e) => { if ((e.ctrlKey || e.metaKey) && e.code === 'KeyZ') { e.preventDefault(); this.undo() } if (e.code === 'Delete' && this.sel >= 0 && !/INPUT|TEXTAREA/.test(e.target?.tagName)) this.remove(this.sel) }; addEventListener('keydown', key); this.off.push(() => removeEventListener('keydown', key)) }
  close() { this.on = false; for (const f of this.off ?? []) f(); this.off = []; const car = this.game.draw[0]; car.raise = 0; for (const m of car.meshes) m.visible = true; this.game.script = null; this.game.audio.hush(true); this.game.canvas.style.cursor = ''; this.game.park(); this.game.camera = (cam, dt, real) => this.game.idleCam(cam, real) }

  // ---- choices
  store(p) { const o = this.game.o; o.garage = { ...o.garage, [o.car]: { ...o.garage?.[o.car], ...p } }; clearTimeout(this.saving); this.saving = setTimeout(() => this.game.save(), 250); this.game.put({}) }
  car(id) { if (id === this.game.o.car) return; this.game.o.car = id; this.past = []; this.sel = -1; this.game.save(); this.game.park(); this.game.put({}) }
  engine(id) { this.store({ engine: id }); this.game.park(); this.rev() }
  fit(p) { this.store(p); const g = this.game, c = this.cfg; g.draw[0].outfit({ ...c, slot: CARS[g.o.car].engines.indexOf(c.engine) }, g.e.rims) }
  setup(p) { this.store({ setup: { ...this.cfg.setup, ...p } }) }
  figures() { const g = this.game, id = g.o.car, S = ({ engine, kit, rim, setup }) => g.spec(id, { engine, kit, rim, setup, tyre: 'sport' }); return [measure(S(this.cfg)), measure(S(DEFAULT(id)))] }
  // hold it in neutral and let it sing
  rev() { const g = this.game; let t = 0; g.audio.hush(false); g.script = (dt) => { t += dt; if (t > 3.4) { g.script = null; g.audio.hush(true) } return { ...idleInput(), brake: 1, hand: 1, throttle: t < 0.35 ? 0 : t < 0.55 ? 0.7 : t < 0.95 ? 0 : t < 1.9 ? 1 : 0 } } }

  // ---- paint and livery, with undo
  mark() { this.past.push(JSON.stringify([this.cfg.paint, this.cfg.layers])); if (this.past.length > 80) this.past.shift() }
  undo() { const s = this.past.pop(); if (!s) return; const [paint, layers] = JSON.parse(s); this.sel = Math.min(this.sel, layers.length - 1); this.store({ paint, layers }); this.show() }
  paint(p, quiet) { if (!quiet) this.mark(); this.store({ paint: { ...this.cfg.paint, ...p } }); this.show() }
  show(scale = 1) { const g = this.game, c = this.cfg, car = g.draw[0]; car.look(toLook(c.paint)); car.setLivery(c.layers.length ? g.sheetFor(c.layers, scale).tex : null) }
  layers(list, scale) { this.store({ layers: list }); this.show(scale) }
  pick(i) { this.sel = i; const l = this.cfg.layers[i]; if (l) this.face(l.on); this.game.put({}) }
  add(l) { this.mark(); const list = [...this.cfg.layers, l]; this.sel = list.length - 1; this.layers(list); this.face(l.on) }
  change(p, scale, quiet) { const L = copy(this.cfg.layers); if (!L[this.sel]) return; if (!quiet) this.mark(); Object.assign(L[this.sel], p); if (p.on) { const a = limits(p.on), l = L[this.sel]; l.x = clamp(l.x, a[0], a[1]); l.y = clamp(p.on === 'top' && Math.abs(l.y) > 0.5 ? 0 : l.y, a[2], a[3]); this.face(p.on) } this.layers(L, scale) }
  // a run of small steps on one slider undoes as a single change
  slide(key, p) { const now = performance.now(), fresh = this.slid !== key || now - (this.slidAt ?? 0) > 900; this.slid = key; this.slidAt = now; this.change(p, 1, !fresh) }
  remove(i) { this.mark(); this.sel = -1; this.layers(this.cfg.layers.filter((_, k) => k !== i)) }
  shift(i, d) { const L = copy(this.cfg.layers), j = i + d; if (j < 0 || j >= L.length) return; this.mark(); [L[i], L[j]] = [L[j], L[i]]; if (this.sel === i) this.sel = j; this.layers(L) }
  twin(i) { const l = copy(this.cfg.layers[i]); l.x -= 0.15; this.add(l) }
  design(id, a, b, n, t) { this.mark(); this.sel = -1; this.layers(design(id, a, b, n, t)) }
  export(name) { const o = this.game.o, a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pack(name, o.car, this.cfg.paint, this.cfg.layers)], { type: 'application/json' })); a.download = `${(name || 'livery').replace(/[^\w-]+/g, '-').toLowerCase()}.livery.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000) }
  import(text) { const q = unpack(text, PAINT[this.game.o.car]); this.mark(); this.sel = -1; this.store({ paint: q.paint, layers: q.layers }); this.show(); return q.name }

  // ---- camera
  view(tab, now) { this.tab = tab; const s = [...SHOTS[tab]]; if (tab === 'Engine' && this.game.o.car === 'supercar') { s[0] = 2.75; s[1] = 0.72; s[3] = [0, 0.75, -1.05] } const v = { yaw: s[0], pitch: s[1], r: s[2], t: [...s[3]] }; if (this.v) while (v.yaw - this.v.yaw > Math.PI) v.yaw -= 2 * Math.PI; if (this.v) while (v.yaw - this.v.yaw < -Math.PI) v.yaw += 2 * Math.PI; this.want = v; if (now || !this.v) this.v = copy(v) }
  face(on) { if (this.tab !== 'Livery') return; let y = FACE[on]; const w = this.want; if (on === 'sides' && Math.cos(w.yaw + 1.5708) > 0.5) y = -1.5708; while (y - w.yaw > Math.PI) y -= 2 * Math.PI; while (y - w.yaw < -Math.PI) y += 2 * Math.PI; w.yaw = y; w.pitch = on === 'top' ? 1.05 : 0.16 }
  frame(cam, dt) {
    const g = this.game, v = this.v, w = this.want, car = g.draw[0]; for (const k of ['yaw', 'pitch', 'r']) v[k] = damp(v[k], w[k], 7, dt); v.t = v.t.map((q, i) => damp(q, w.t[i], 7, dt)); car.raise = damp(car.raise ?? 0, this.tab === 'Engine' && g.o.car === 'coupe' ? 1.15 : 0, 5, dt)
    const W = g.canvas.clientWidth || 1280, panel = Math.min(620, W) / W, wide = cam.aspect, back = W > 900 ? Math.max(1, 1.12 / (wide * (1 - panel))) : 1.3, r = v.r * (this.tab === 'Wheels' ? 1 : back); const M = car.object.matrixWorld, V = (this.tmp ??= [0, 1, 2].map(() => new THREE.Vector3())), [T, P, R] = V, cp = Math.cos(v.pitch); T.set(...v.t); P.set(Math.sin(v.yaw) * cp, Math.sin(v.pitch), Math.cos(v.yaw) * cp).multiplyScalar(r).add(T); T.applyMatrix4(M); P.applyMatrix4(M); cam.fov = 36; cam.near = 0.05; for (const m of car.meshes) if (m.userData.key === 'rear_glass') m.visible = !(this.tab === 'Engine' && g.o.car === 'supercar')
    // keep the car in the middle of what the panel leaves free
    R.subVectors(T, P).normalize().cross(cam.up.set(0, 1, 0)).normalize().multiplyScalar(-r * Math.tan((cam.fov * Math.PI) / 360) * wide * (W > 900 ? panel : 0)); T.add(R); P.add(R); const y = g.track.height(P.x, P.z) + 0.12; if (P.y < y) P.y = y; cam.position.copy(P); cam.lookAt(T)
  }

  // ---- the pointer
  hit(e) {
    const g = this.game, b = g.canvas.getBoundingClientRect(), cam = g.e.cam, m = new THREE.Matrix4().copy(g.draw[0].object.matrixWorld).invert(), a = new THREE.Vector3().copy(cam.position), d = new THREE.Vector3(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2, 0.5).unproject(cam).sub(a).normalize(); a.applyMatrix4(m); d.transformDirection(m); return this.cast(g.draw[0].model, a.toArray(), d.toArray())
  }
  // nearest painted triangle along a ray, in the car's own space
  cast(model, o, d) {
    const S = (model.skin ??= skin(model)), P = S.p; let best = 1e9, at = -1, bu = 0, bv = 0
    for (let i = 0; i < P.length; i += 9) { const e1x = P[i + 3] - P[i], e1y = P[i + 4] - P[i + 1], e1z = P[i + 5] - P[i + 2], e2x = P[i + 6] - P[i], e2y = P[i + 7] - P[i + 1], e2z = P[i + 8] - P[i + 2], px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz; if (Math.abs(det) < 1e-12) continue; const k = 1 / det, tx = o[0] - P[i], ty = o[1] - P[i + 1], tz = o[2] - P[i + 2], u = (tx * px + ty * py + tz * pz) * k; if (u < 0 || u > 1) continue; const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) * k; if (v < 0 || u + v > 1) continue; const t = (e2x * qx + e2y * qy + e2z * qz) * k; if (t > 0.01 && t < best) { best = t; at = i; bu = u; bv = v } }
    if (at < 0) return null; const n = [0, 1, 2].map((j) => S.n[at + j] * (1 - bu - bv) + S.n[at + 3 + j] * bu + S.n[at + 6 + j] * bv), p = o.map((q, j) => q + d[j] * best), view = viewAt(n); return { p, view, at: spotOn(view, p) }
  }
  down(e) {
    this.game.canvas.setPointerCapture?.(e.pointerId); this.last = [e.clientX, e.clientY]; this.grab = null; if (this.tab === 'Livery' && e.button === 0) { const h = this.hit(e), L = this.cfg.layers; if (h) { let i = this.sel >= 0 && covers(L[this.sel], h.view, h.at) ? this.sel : -1; for (let k = L.length - 1; k >= 0 && i < 0; k--) if (covers(L[k], h.view, h.at)) i = k; if (i >= 0) { const t = covers(L[i], h.view, h.at) || 1; this.sel = i; this.grab = { dx: h.at[0] * (t < 0 && h.view !== 'top' ? -1 : 1) - L[i].x, dy: h.at[1] * (t < 0 && h.view === 'top' ? -1 : 1) - L[i].y, t, moved: false }; this.game.put({}) } else if (this.sel >= 0) { this.sel = -1; this.game.put({}) } } }
    this.turning = !this.grab
  }
  move(e) {
    const c = this.game.canvas; if (!this.last) { if (this.tab === 'Livery') { const n = performance.now(); if (n - (this.peek ?? 0) > 60) { this.peek = n; const h = this.hit(e); c.style.cursor = h && this.cfg.layers.some((l) => covers(l, h.view, h.at)) ? 'move' : 'grab' } } else c.style.cursor = 'grab'; return }
    const dx = e.clientX - this.last[0], dy = e.clientY - this.last[1]
    if (this.grab) { if (!this.grab.moved && Math.hypot(dx, dy) < 4) return; const h = this.hit(e), l = this.cfg.layers[this.sel], G = this.grab; if (!h || !l) return; if (!G.moved) { G.moved = true; this.mark() } const home = l.on === h.view || (l.on === 'sides' && ['left', 'right'].includes(h.view)), p = {}; if (!home) { if (l.w > 1.5 || l.h > 1) return; p.on = h.view; G.dx = G.dy = 0; G.t = 1 } const on = p.on ?? l.on, a = limits(on), x = h.at[0] * (G.t < 0 && h.view !== 'top' ? -1 : 1) - G.dx, y = h.at[1] * (G.t < 0 && h.view === 'top' ? -1 : 1) - G.dy; p.x = +clamp(x, a[0], a[1]).toFixed(3); p.y = +clamp(y, a[2], a[3]).toFixed(3); const L = copy(this.cfg.layers); Object.assign(L[this.sel], p); this.layers(L, 0.5); this.last = [e.clientX, e.clientY]; return }
    this.last = [e.clientX, e.clientY]; if (this.turning) { const w = this.want; w.yaw -= dx * 0.0062; w.pitch = clamp(w.pitch + dy * 0.0045, 0.02, 1.45); this.v.yaw = w.yaw; this.v.pitch = w.pitch }
  }
  up() { if (this.grab?.moved) this.show(); this.last = this.grab = null; this.turning = false }
  wheel(e) { e.preventDefault(); const l = this.cfg.layers[this.sel], h = this.tab === 'Livery' && l ? this.hit(e) : null, k = Math.exp(-(e.deltaY || e.deltaX) * 0.0011); if (h && covers(l, h.view, h.at)) { const fresh = performance.now() - (this.wheelAt ?? 0) > 600; this.wheelAt = performance.now(); if (e.shiftKey) this.change({ r: +(((l.r + (k > 1 ? 3 : -3) + 540) % 360) - 180).toFixed(1) }, 0.5, !fresh); else this.change({ w: +clamp(l.w * k, 0.02, 6).toFixed(3), h: +clamp(l.h * k, 0.02, 3).toFixed(3) }, 0.5, !fresh); clearTimeout(this.sharp); this.sharp = setTimeout(() => this.on && this.show(), 220); return } this.want.r = clamp(this.want.r / k, 2.2, 11) }
}
function skin(model) { const ids = ['paint', 'paint2'].map((n) => MAT_NAMES.indexOf(n)), p = [], n = []; for (const k of ['body', 'hood', 'rear', 'doorL', 'doorR', 'kitstock']) { const g = model.parts[k]; if (!g) continue; const M = g.attributes._mat, A = g.attributes.position, N = g.attributes.normal, I = g.index.array; for (let i = 0; i < I.length; i += 3) if (ids.includes(Math.round(M.getX(I[i])))) for (let j = 0; j < 3; j++) { const v = I[i + j]; p.push(A.getX(v), A.getY(v), A.getZ(v)); n.push(N.getX(v), N.getY(v), N.getZ(v)) } } return { p: new Float32Array(p), n: new Float32Array(n) } }
export const saved = (o, id) => { const s = o.garage?.[id] ?? {}, d = DEFAULT(id), c = CARS[id]; return { ...d, engine: c.engines.includes(s.engine) ? s.engine : d.engine, kit: KITS[s.kit] ? s.kit : d.kit, rim: RIMS[s.rim] ? s.rim : d.rim, setup: { ...d.setup, ...Object.fromEntries(Object.keys(d.setup).map((k) => [k, clamp(+s.setup?.[k] || 0, -1, 1)])) }, paint: cleanPaint(s.paint, PAINT[id]), layers: clean(s.layers) } }
