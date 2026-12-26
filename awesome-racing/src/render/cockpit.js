// What the driver sees working: live instruments, rear-view pictures and wipers.
import * as THREE from 'three'
import { MAT_NAMES } from './car.js'
import { clamp, damp, lerp, smooth } from '../sim/noise.js'

const FONT = '"Bahnschrift", "DIN Alternate", "Segoe UI", sans-serif', AMBER = '#ffb23e', WHITE = '#f4efe2', RED = '#ff3a22', DIM = '#4a3a22', GREEN = '#7fe08a', BLUE = '#58b7ff'
const lap = (t) => (t == null || !isFinite(t) ? '-:--.--' : `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`)

// Instruments are drawn on a small canvas about twenty times a second and shown by the display material.
export class Dash {
  constructor(kind = 'digital') {
    this.kind = kind; const c = (this.c = document.createElement('canvas')); c.width = 1024; c.height = 512; this.g = c.getContext('2d', { alpha: false }); const t = (this.tex = new THREE.CanvasTexture(c)); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; this.t = 0; this.time = 0; this.rpm = 0
  }
  text(s, x, y, size, col, align = 'center', wt = 600) { const g = this.g; g.font = `${wt} ${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle'; g.fillStyle = col; g.fillText(s, x, y) }
  update(dt, sim, race, units) {
    this.time += dt; this.t -= dt; this.rpm = damp(this.rpm, sim.rpm, 30, dt); if (this.t > 0) return; this.t = 0.045; const g = this.g; g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 512); if (this.kind === 'digital') this.digital(sim, race, units); else this.dials(sim, race, units); this.tex.needsUpdate = true
  }
  digital(sim, race, units) {
    const g = this.g, S = sim.spec, D = sim.damage, E = S.engine, r = clamp(this.rpm / E.red, 0, 1.05), blink = Math.floor(this.time * 11) % 2, out = D.dead || sim.fuel <= 0, lapT = sim.begun ? race.time - sim.lapAt : null; g.setTransform(1, 0, 0, 2.3, 0, 0) // the panel lies almost flat, so everything is drawn tall
    g.strokeStyle = '#6b4a1c'; g.lineWidth = 3; g.beginPath(); g.moveTo(178, 14); g.lineTo(846, 14); g.lineTo(984, 206); g.lineTo(40, 206); g.closePath(); g.stroke()
    const n = 34; for (let i = 0; i < n; i++) { const k = (i + 0.5) / n, on = !out && k < (r - 0.25) / 0.77, hot = k > 0.9, warm = k > 0.76; g.fillStyle = on ? (r > 0.975 && blink ? WHITE : hot ? RED : warm ? AMBER : WHITE) : hot ? '#3a0f08' : '#241c10'; g.fillRect(lerp(196, 832, i / n), 24, 14.5, 22) }
    const gear = sim.gear < 0 ? 'R' : sim.gear === 0 ? 'N' : `${sim.gear}`, v = Math.abs(sim.vz) * (units === 'mph' ? 2.23694 : 3.6); this.text(gear, 512, 116, 122, r > 0.975 && blink ? RED : WHITE); this.text(v.toFixed(0), 742, 98, 78, WHITE, 'right'); this.text(units === 'mph' ? 'mph' : 'km/h', 752, 112, 26, AMBER, 'left')
    this.text(lap(lapT), 430, 92, 46, WHITE, 'right'); this.text(`Best ${lap(sim.best)}`, 430, 128, 25, AMBER, 'right'); if (race?.mode === 'race') this.text(`P${sim.rank}  L${Math.min(race.laps, Math.max(1, sim.lap))}/${race.laps}`, 430, 156, 25, AMBER, 'right')
    sim.wheels.forEach((w, i) => { const x = 128 + (i % 2) * 52 - (i > 1 ? 14 : 0), y = 124 + (i > 1 ? 38 : 0), t = w.temp, b = S.tyre.best, c = w.press < 0.6 ? RED : t < b - 22 ? BLUE : t > b + 24 ? RED : GREEN; g.fillStyle = c; g.fillRect(x, y, 44, 31); this.text(t.toFixed(0), x + 22, y + 17, 24, '#000') })
    const bar = (x, k, col, name) => { g.fillStyle = '#241c10'; g.fillRect(x, 74, 24, 96); g.fillStyle = col; g.fillRect(x, 74 + 96 * (1 - k), 24, 96 * k); this.text(name, x + 12, 186, 19, AMBER) }; bar(846, clamp(sim.fuel), sim.fuel < 0.08 ? RED : WHITE, 'Fuel'); bar(894, clamp((D.temp - 50) / 80), D.temp > 112 ? RED : WHITE, 'H₂O')
    if (S.engine.na < 1) { g.fillStyle = '#241c10'; g.fillRect(560, 142, 250, 11); g.fillStyle = AMBER; g.fillRect(560, 142, 250 * clamp(sim.engine.boost), 11) }
    const warn = this.warnings(sim); if (warn.length && blink | (this.time % 2 < 1.4)) { g.fillStyle = RED; g.fillRect(250, 174, 540, 27); this.text(warn[Math.floor(this.time / 1.6) % warn.length], 520, 189, 24, '#000') } else if (!warn.length) this.text(`${sim.assist.abs ? 'ABS' : ''}  ${sim.assist.tc ? 'TC' : ''}  ${S.tyre.name.split(' ')[1]}`, 520, 189, 21, DIM)
  }
  warnings(sim) { const D = sim.damage, w = [], hot = Math.max(...sim.wheels.map((x) => x.heat)); if (D.dead) w.push('Engine stopped'); else if (D.engine > 0.35) w.push('Engine damaged'); if (D.temp > 112) w.push('Water temperature'); if (D.gearbox > 0.4) w.push('Gearbox'); if (D.turbo < 0.7) w.push('Turbo pressure low'); if (hot > 0.72) w.push('Brakes too hot'); if (sim.wheels.some((x) => x.press < 0.6)) w.push('Tyre pressure lost'); if (sim.fuel < 0.08) w.push('Fuel low'); return w }
  // round needles: speed, revs, boost, water and fuel. Drawn to `face`, the car's own list of dials { x, y, r, what }
  dials(sim, race, units) {
    const g = this.g, S = sim.spec, E = S.engine; for (const d of S.dials ?? []) {
      const mph = units === 'mph', K = { rev: [0, Math.ceil(E.red / 1000) + 1, this.rpm / 1000, 1, 'x1000'], speed: [0, mph ? 180 : 300, Math.abs(sim.vz) * (mph ? 2.23694 : 3.6), mph ? 20 : 40, mph ? 'mph' : 'km/h'], boost: [-1, 2, E.na < 1 ? -0.7 + 2 * sim.engine.boost : -0.8, 1, 'bar'], water: [40, 140, sim.damage.temp, 50, '°C'], fuel: [0, 1, clamp(sim.fuel), 1, 'fuel'], oil: [0, 8, clamp(this.rpm / 1400, 0, 5.4) * (1 - 0.7 * sim.damage.engine), 4, 'oil'] }[d.what], [lo, hi, v, step, name] = K, R = d.r, A = (x) => -Math.PI * 1.25 + clamp((x - lo) / (hi - lo), -0.03, 1.03) * Math.PI * 1.5
      g.setTransform(1, 0, 0, d.tall ?? 1, d.x, d.y); g.fillStyle = '#060606'; g.beginPath(); g.arc(0, 0, R, 0, 7); g.fill(); g.strokeStyle = '#38332a'; g.lineWidth = R * 0.03; g.stroke(); const big = R > 90; for (let x = lo, i = 0; x <= hi + 1e-6; x += step / (big ? 5 : 2), i++) { const a = A(x), m = i % (big ? 5 : 2) === 0, red = d.what === 'rev' && x * 1000 >= E.red; g.strokeStyle = red ? RED : AMBER; g.lineWidth = R * (m ? 0.032 : 0.014); g.beginPath(); g.moveTo(Math.cos(a) * R * 0.92, Math.sin(a) * R * 0.92); g.lineTo(Math.cos(a) * R * (m ? 0.76 : 0.83), Math.sin(a) * R * (m ? 0.76 : 0.83)); g.stroke(); if (m) this.text(d.what === 'fuel' ? (x ? 'F' : 'E') : `${Math.round(x)}`, Math.cos(a) * R * 0.6, Math.sin(a) * R * 0.6, R * (big ? 0.17 : 0.27), red ? RED : AMBER) }
      this.text(name, 0, R * 0.34, R * (big ? 0.11 : 0.2), '#a07030'); if (d.what === 'speed') this.text(lap(sim.begun ? race.time - sim.lapAt : null), 0, R * 0.62, R * 0.15, WHITE); if (d.what === 'rev') this.text(sim.gear < 0 ? 'R' : sim.gear === 0 ? 'N' : `${sim.gear}`, 0, R * 0.66, R * 0.26, WHITE)
      const a = A(v); g.strokeStyle = '#ff6a1e'; g.lineWidth = R * 0.04; g.lineCap = 'round'; g.beginPath(); g.moveTo(-Math.cos(a) * R * 0.14, -Math.sin(a) * R * 0.14); g.lineTo(Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86); g.stroke(); g.fillStyle = '#1c1a17'; g.beginPath(); g.arc(0, 0, R * 0.11, 0, 7); g.fill()
    }
    const w = this.warnings(sim); g.setTransform(1, 0, 0, 1, 0, 0); if (w.length && this.time % 1 < 0.6) { g.fillStyle = RED; const [x, y] = S.lampAt ?? [512, 40]; g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill() }
  }
  dispose() { this.tex.dispose() }
}

// One wide picture looking back, shared by the mirror glass and the door screens.
export class Mirror {
  constructor() { this.rt = new THREE.WebGLRenderTarget(704, 220, { type: THREE.HalfFloatType, samples: 0, generateMipmaps: false }); this.cam = new THREE.PerspectiveCamera(2 * Math.atan(Math.tan(0.88) * (220 / 704)) * (180 / Math.PI), 704 / 220, 0.6, 9000); this.cam.layers.set(1); this.cam.layers.enable(2); this.matrix = new THREE.Matrix4(); this.at = new THREE.Vector3(0, 1.02, -1.2); this.n = 0 }
  render(e, car) {
    if (this.n++ % 2) return; const c = this.cam, o = car.object, r = e.r, u = e.shared, old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, cp = (this.cp ??= new THREE.Vector3()).copy(u.uCamPos.value), sky = e.sky.mesh.position.clone(); c.position.copy(this.at).applyMatrix4(o.matrixWorld); c.quaternion.copy(o.quaternion); c.updateMatrixWorld(true); this.matrix.multiplyMatrices(c.projectionMatrix, new THREE.Matrix4().extractRotation(c.matrixWorldInverse))
    e.land.update(c, 2, 1); r.shadowMap.autoUpdate = false; u.uProbing.value = 1; u.uCamPos.value.copy(c.position); e.sky.mesh.position.copy(c.position); r.setRenderTarget(this.rt); r.clear(); r.render(e.scene, c); r.setRenderTarget(old); r.shadowMap.autoUpdate = auto; u.uProbing.value = 0; u.uCamPos.value.copy(cp); e.sky.mesh.position.copy(sky)
  }
}

const paintGeometry = (g, name, ao = 1) => { const n = g.attributes.position.count; g.setAttribute('_mat', new THREE.BufferAttribute(new Float32Array(n).fill(MAT_NAMES.indexOf(name)), 1)); g.setAttribute('_ao', new THREE.BufferAttribute(new Float32Array(n).fill(ao), 1)); return g }
// Small screens by the windscreen pillars that show the road behind, for cars whose door mirrors sit out of sight.
export function screens(list, eye) {
  const out = new THREE.Group(); for (const [x, y, z, w, h] of list) { const g = new THREE.Group(); g.position.set(x, y, z); g.lookAt(eye[0] + (x - eye[0]) * 0.15, eye[1], eye[2]); const box = new THREE.BoxGeometry(w + 0.014, h + 0.014, 0.012); box.translate(0, 0, -0.0075); const pic = new THREE.PlaneGeometry(w, h), uv = pic.attributes.uv, left = x > 0; for (let i = 0; i < uv.count; i++) uv.setXY(i, left ? lerp(1, 0.45, uv.getX(i)) : lerp(0.55, 0, uv.getX(i)), lerp(0.04, 0.96, uv.getY(i))); const stalk = new THREE.CylinderGeometry(0.008, 0.013, 0.07, 10); stalk.translate(0, -h / 2 - 0.035, -0.012); g.userData = [[box, 'plastic'], [pic, 'screen'], [stalk, 'plastic']]; out.add(g) }
  return out
}

// Height of the windscreen over the car's plan, read off the glass itself, so the blades can lie on it.
export class Wipers {
  // cfg: { pivots: [[x, z, length, spread, middle]], tandem } in car space
  constructor(glass, cfg, mat, depth) {
    this.cfg = cfg; this.phase = 0; this.idle = 9; this.rate = 0; const N = 64, box = (this.box = [-0.95, cfg.back, 0.95, cfg.front]), H = (this.H = new Float32Array(N * N).fill(-1)), p = glass.attributes.position, ix = glass.index?.array, n = ix ? ix.length : p.count; this.N = N
    for (let t = 0; t < n; t += 3) { const v = [0, 1, 2].map((k) => { const i = ix ? ix[t + k] : t + k; return [((p.getX(i) - box[0]) / (box[2] - box[0])) * (N - 1), ((p.getZ(i) - box[1]) / (box[3] - box[1])) * (N - 1), p.getY(i)] }), [a, b, c] = v, d = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (Math.abs(d) < 1e-9) continue; for (let y = Math.max(0, Math.ceil(Math.min(a[1], b[1], c[1]))); y <= Math.min(N - 1, Math.max(a[1], b[1], c[1])); y++) for (let x = Math.max(0, Math.ceil(Math.min(a[0], b[0], c[0]))); x <= Math.min(N - 1, Math.max(a[0], b[0], c[0])); x++) { const u = ((b[0] - a[0]) * (y - a[1]) - (b[1] - a[1]) * (x - a[0])) / d, w = ((x - a[0]) * (c[1] - a[1]) - (y - a[1]) * (c[0] - a[0])) / d; if (u >= -0.01 && w >= -0.01 && u + w <= 1.01) H[y * N + x] = Math.max(H[y * N + x], a[2] + (b[2] - a[2]) * w + (c[2] - a[2]) * u) } }
    for (let k = 0; k < 40; k++) { const S = H.slice(); let left = 0; for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (S[y * N + x] < 0) { let s = 0, w = 0; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const i = x + a, j = y + b; if (i >= 0 && j >= 0 && i < N && j < N && S[j * N + i] > 0) { s += S[j * N + i]; w++ } } if (w) H[y * N + x] = s / w; else left++ } if (!left) break }
    // each wiper is one strip of small boxes: rubber blade, its spine and the arm
    this.seg = 26; this.object = new THREE.Group(); this.arms = cfg.pivots.map(() => { const g = new THREE.BufferGeometry(), V = (this.seg + 1) * 4 * 2, I = []; for (let part = 0; part < 2; part++) for (let i = 0; i < this.seg; i++) for (let k = 0; k < 4; k++) { const o = part * (this.seg + 1) * 4, a = o + i * 4 + k, b = o + i * 4 + ((k + 1) % 4), c = a + 4, d = b + 4; I.push(a, c, b, b, c, d) } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(V * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(V * 2), 2)); g.setIndex(I); paintGeometry(g, 'plastic', 0.9); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.castShadow = true; m.customDepthMaterial = depth; m.renderOrder = 5; this.object.add(m); return g }); this.lay()
  }
  height(x, z) { const { box, N, H } = this, u = clamp((x - box[0]) / (box[2] - box[0])) * (N - 1.001), v = clamp((z - box[1]) / (box[3] - box[1])) * (N - 1.001), i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j; return lerp(lerp(H[j * N + i], H[j * N + i + 1], f), lerp(H[(j + 1) * N + i], H[(j + 1) * N + i + 1], f), g) }
  angle(spread) { return -Math.cos(this.phase) * spread }
  lay() {
    this.arms.forEach((g, w) => { const [px, pz, L, spread, mid] = this.cfg.pivots[w], a = mid + this.angle(spread), dx = Math.sin(a), dz = -Math.cos(a), P = g.attributes.position, Nn = g.attributes.normal, S = this.seg, r0 = L * (this.cfg.from ?? 0.3), sx = -dz, sz = dx
      for (let part = 0; part < 2; part++) for (let i = 0; i <= S; i++) { const k = i / S, r = part ? k * (r0 + (L - r0) * 0.55) : lerp(r0, L, k), x = px + dx * r, z = pz + dz * r, y = this.height(x, z) + (part ? 0.011 + 0.03 * Math.sin(Math.min(1, k * 1.15) * Math.PI) * 0.8 : 0.0008), hw = part ? lerp(0.008, 0.0045, k) : 0.0035 * (1 - 0.5 * smooth(0.9, 1, k)), hh = part ? 0.007 : 0.012, o = (part * (S + 1) + i) * 4; for (let c = 0; c < 4; c++) { const s = c === 0 || c === 3 ? -1 : 1, t = c > 1 ? 1 : 0; P.setXYZ(o + c, x + sx * hw * s, y + hh * t, z + sz * hw * s); Nn.setXYZ(o + c, sx * s * 0.7, t ? 0.7 : -0.7, sz * s * 0.7) } } P.needsUpdate = Nn.needsUpdate = true })
  }
  // rain sets the pace: single wipes in drizzle, flat out in a downpour
  update(dt, rain, wet, u) {
    const want = rain > 0.55 ? 6.6 : rain > 0.18 ? 4.6 : rain > 0.015 || wet > 0.25 ? 3.4 : 0, gap = rain > 0.18 ? 0 : 2.6 - rain * 8; this.wait = Math.max(0, (this.wait ?? 0) - dt); const parked = this.phase === 0
    if (!parked || (want && this.wait <= 0)) { this.rate = damp(this.rate, want || 3.4, 5, dt); if (parked) this.idle = 0; this.phase += this.rate * dt; if (this.phase >= Math.PI * 2) { if (want && gap <= 0) this.phase -= Math.PI * 2; else { this.phase = 0; this.wait = gap; this.idle = 0 } } this.lay() } else this.idle += dt
    u.uWipe.value.set(this.phase, Math.max(this.rate, 1), this.phase === 0 ? this.idle : 0, this.cfg.pivots.length); this.cfg.pivots.forEach((p, i) => { u.uPivot.value[i].set(p[0], p[1], p[2], p[3]); u.uPivotB.value[i].set(p[4], p[2] * (this.cfg.from ?? 0.3), 0, 0) })
  }
}
export { paintGeometry }
