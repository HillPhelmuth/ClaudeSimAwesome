// Fixed things around the track: walls, catch fences, bridges, buildings, tyre stacks and marker boards. Positions come from the survey and the map.
import * as THREE from 'three'
import { LIGHT, LIT_PARS, LIT_VERT, SHADOW_OUT, lightUniforms } from './light.js'
import { lerp, rng } from '../sim/noise.js'
import { buildBridge } from './spans.js'

export const TONE = { concrete: 0, white: 1, red: 2, blue: 3, metal: 4, glass: 5, steel: 6, tyre: 7, roof: 8, sign: 9, facade: 10, yellow: 11, shed: 12 }
export const PALETTE = [[0.36, 0.35, 0.33], [0.62, 0.61, 0.58], [0.4, 0.025, 0.02], [0.03, 0.09, 0.26], [0.36, 0.37, 0.38], [0.02, 0.025, 0.03], [0.09, 0.095, 0.1], [0.018, 0.018, 0.018], [0.4, 0.39, 0.37], [0.3, 0.3, 0.3], [0.42, 0.4, 0.36], [0.62, 0.4, 0.03], [0.42, 0.4, 0.36]]

// invented sponsors, painted at start-up
const SPONSORS = [['KESTRA OIL', '#d8261c', '#fff'], ['VOLTANE', '#10151c', '#ffd400'], ['OREN TYRES', '#f4f2ec', '#141414'], ['TIDEWELL', '#0b4f8a', '#fff'], ['BRACKEN TOOLS', '#e07a10', '#141414'], ['SOLENNE', '#f4f2ec', '#8a1030'], ['NINEFOLD AUDIO', '#141414', '#e8e6e0'], ['HARROW & PIKE', '#0f3d2b', '#efe6c8']]
const ROWS = 8
function signs() {
  const c = new OffscreenCanvas(2048, 256 * ROWS), g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle'
  SPONSORS.forEach(([n, bg, fg], i) => { const x = (i % 2) * 1024, y = Math.floor(i / 2) * 256; g.fillStyle = bg; g.fillRect(x, y, 1024, 256); g.fillStyle = fg; let s = 170; do g.font = `italic 900 ${(s -= 4)}px "Arial Narrow", Arial, sans-serif`; while (g.measureText(n).width > 900); g.fillText(n, x + 512, y + 136); if (i % 3 === 0) { g.fillRect(x + 40, y + 226, 944, 8) } })
  // boards for the coast road: start and finish, place names, and arrows for the tight bends
  const slot = (i) => [(i % 2) * 1024, Math.floor(i / 2) * 256], text = (i, bg, fg, s, size = 150, font = '700') => { const [x, y] = slot(i); g.fillStyle = bg; g.fillRect(x, y, 1024, 256); g.fillStyle = fg; let z = size + 4; do g.font = `${font} ${(z -= 4)}px "Bahnschrift", Arial, sans-serif`; while (g.measureText(s).width > 930); g.fillText(s, x + 512, y + 136) }
  text(8, '#101418', '#f1ece0', 'START', 190); text(9, '#101418', '#f1ece0', 'FINISH', 190); for (const i of [8, 9]) { const [x, y] = slot(i); for (let k = 0; k < 32; k++) for (let j = 0; j < 2; j++) { g.fillStyle = (k + j) % 2 ? '#f1ece0' : '#101418'; g.fillRect(x + k * 32, y + j * 20, 32, 20); g.fillRect(x + k * 32, y + 216 + j * 20, 32, 20) } }
  ;['ROCKY CREEK BRIDGE', 'BIXBY CREEK BRIDGE', 'LITTLE SUR RIVER'].forEach((n, i) => { text(10 + i, '#0b5138', '#eef2ea', n, 110); const [x, y] = slot(10 + i); g.strokeStyle = '#eef2ea'; g.lineWidth = 7; g.strokeRect(x + 14, y + 14, 996, 228) })
  for (const [i, k] of [[13, 1], [14, -1]]) { const [x, y] = slot(i); g.fillStyle = '#e2a80c'; g.fillRect(x, y, 1024, 256); g.fillStyle = '#111'; for (let j = 0; j < 4; j++) { const X = x + 128 + j * 256; g.beginPath(); for (const [a, b] of [[-60, -100], [10, -100], [70, 0], [10, 100], [-60, 100], [0, 0]]) g.lineTo(X + a * k, y + 128 + b); g.fill() } }
  const t = new THREE.CanvasTexture(c); t.anisotropy = 8; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.flipY = false; return t
}
function mesh() {
  const N = 128, d = new Uint8Array(N * N * 4), t = 7 // diamond wire
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = (((i + j) % 64) + 64) % 64, b = (((i - j) % 64) + 64) % 64, w = Math.min(Math.min(a, 64 - a), Math.min(b, 64 - b)); d.set([160, 160, 165, w < t / 2 ? 255 : 0], (i + j * N) * 4) }
  const x = new THREE.DataTexture(d, N, N); x.wrapS = x.wrapT = THREE.RepeatWrapping; x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.anisotropy = 8; x.needsUpdate = true; return x
}

class Mesher {
  constructor() { this.p = []; this.n = []; this.u = []; this.t = []; this.i = []; this.solid = []; this.solidTone = [] }
  quad(a, b, c, d, tone, uv = [0, 0, 1, 1], trace = true) { // corners in order round the face, seen from outside
    const x = b[0] - a[0], y = b[1] - a[1], z = b[2] - a[2], u = d[0] - a[0], v = d[1] - a[1], w = d[2] - a[2], n = [y * w - z * v, z * u - x * w, x * v - y * u], l = Math.hypot(...n) || 1, k = this.p.length / 3
    for (const [q, s, t] of [[a, uv[0], uv[1]], [b, uv[2], uv[1]], [c, uv[2], uv[3]], [d, uv[0], uv[3]]]) { this.p.push(...q); this.n.push(n[0] / l, n[1] / l, n[2] / l); this.u.push(s, t); this.t.push(tone) }
    this.i.push(k, k + 1, k + 2, k, k + 2, k + 3); if (trace) { this.solid.push(...a, ...b, ...c, ...a, ...c, ...d); this.solidTone.push(tone, tone) }
  }
  // a box from a frame: centre c, half axes x, y, z (vectors)
  box(c, x, y, z, tone, trace = true, uvm = 1) {
    const P = (a, b, d) => [c[0] + x[0] * a + y[0] * b + z[0] * d, c[1] + x[1] * a + y[1] * b + z[1] * d, c[2] + x[2] * a + y[2] * b + z[2] * d], L = (v) => Math.hypot(...v) * 2 * uvm, lx = L(x), ly = L(y), lz = L(z)
    this.quad(P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), tone, [0, 0, lx, ly], trace); this.quad(P(1, -1, -1), P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), tone, [0, 0, lx, ly], trace)
    this.quad(P(1, -1, 1), P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), tone, [0, 0, lz, ly], trace); this.quad(P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), tone, [0, 0, lz, ly], trace)
    this.quad(P(-1, 1, 1), P(1, 1, 1), P(1, 1, -1), P(-1, 1, -1), tone, [0, 0, lx, lz], trace); this.quad(P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1), tone, [0, 0, lx, lz], trace)
  }
  geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.u, 2)); g.setAttribute('tone', new THREE.Float32BufferAttribute(this.t, 1)); g.setIndex(this.i); return g }
}

export class Props {
  constructor(track, shared, detail, solids) {
    this.track = track; this.object = new THREE.Group(); const B = (this.b = new Mesher()), F = new Mesher(), T = track, R = rng(41)
    // concrete walls with a sloped foot, and wire fences above the ones people stand behind
    for (const w of solids.walls) {
      if (w.hidden) continue; const p = w.a, q = w.b, { H, l0, l1 } = w, L = Math.hypot(q[0] - p[0], q[2] - p[2]), nx = -(q[2] - p[2]) / L, nz = (q[0] - p[0]) / L, at = (o, s, y) => [o[0] + nx * s, o[1] + y, o[2] + nz * s]
      if (w.kind === 'rail') { // steel guard rail on posts
        for (const s of [1, -1]) { const a = s > 0 ? p : q, b = s > 0 ? q : p; B.quad(at(a, 0.06 * s, 0.42), at(b, 0.06 * s, 0.42), at(b, 0.1 * s, 0.57), at(a, 0.1 * s, 0.57), TONE.metal, [l0, 0, l1, 0.15]); B.quad(at(a, 0.1 * s, 0.57), at(b, 0.1 * s, 0.57), at(b, 0.06 * s, 0.73), at(a, 0.06 * s, 0.73), TONE.metal, [l0, 0.15, l1, 0.3]) }
        B.box([p[0], p[1] + 0.3, p[2]], [0.05, 0, 0], [0, 0.42, 0], [0, 0, 0.05], TONE.steel, false); continue
      }
      if (w.kind === 'parapet') { // open concrete railing: posts, balusters and a cap
        const dx = [(q[0] - p[0]) / 2, (q[1] - p[1]) / 2, (q[2] - p[2]) / 2], m = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2], o = (y, t, h) => B.box([m[0], m[1] + y, m[2]], [nx * t, 0, nz * t], [0, h, 0], dx, TONE.concrete); o(0.87, 0.17, 0.09); o(0.2, 0.15, 0.12)
        const n = Math.max(1, Math.round(L / 0.55)); for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, a = i % 4 === 0 ? 0.16 : 0.075; B.box([lerp(p[0], q[0], t), lerp(p[1], q[1], t) + 0.55, lerp(p[2], q[2], t)], [nx * 0.11, 0, nz * 0.11], [0, 0.24, 0], [(dx[0] * a * 2) / L, 0, (dx[2] * a * 2) / L], TONE.concrete, false) } continue
      }
      if (H) {
        const tone = TONE.concrete; for (const s of [1, -1]) { const a = s > 0 ? p : q, b = s > 0 ? q : p, u = s > 0 ? [l0, l1] : [l1, l0]; B.quad(at(a, 0.3 * s, -0.3), at(b, 0.3 * s, -0.3), at(b, 0.24 * s, 0.25), at(a, 0.24 * s, 0.25), tone, [u[0], 0, u[1], 0.25]); B.quad(at(a, 0.24 * s, 0.25), at(b, 0.24 * s, 0.25), at(b, 0.11 * s, H), at(a, 0.11 * s, H), tone, [u[0], 0.25, u[1], H]) }
        B.quad(at(p, 0.11, H), at(q, 0.11, H), at(q, -0.11, H), at(p, -0.11, H), tone, [l0, 0, l1, 0.22])
      }
      if (w.near < 34 && T.loop) { const top = H ? 3.1 : 1.8; B.box([p[0], p[1] + top / 2, p[2]], [0.035, 0, 0], [0, top / 2, 0], [0, 0, 0.035], TONE.steel, false); F.quad(at(p, 0, H), at(q, 0, H), at(q, 0, top), at(p, 0, top), 0, [l0 / 0.16, H / 0.16, l1 / 0.16, top / 0.16], false) }
    }
    const f = {}, base = (s, d) => T.point(s, d)
    // bridges and gantries where the scanner found them
    T.over.forEach((o, k) => {
      T.frame(o.s, f); const mid = T.point(o.s, 0), y = o.y, c = Math.hypot(1, o.slope), ax = [(f.nx + f.tx * o.slope) / c, 0, (f.nz + f.tz * o.slope) / c], fw = [-ax[2], 0, ax[0]], d0 = Math.min(-12, o.d0 - 1), d1 = Math.max(12, o.d1 + 1), len = (d1 - d0) / 2, cm = (d0 + d1) / 2, C = [mid[0] + ax[0] * cm, y - 0.45, mid[2] + ax[2] * cm], mul = (v, s) => v.map((q) => q * s), wide = o.half > 3.5
      B.box(C, mul(ax, len), [0, 0.42, 0], mul(fw, o.half), wide ? TONE.concrete : TONE.steel)
      for (const s of [1, -1]) { // parapet, and a banner facing the traffic
        const e = [C[0] + fw[0] * o.half * s, y + 0.55, C[2] + fw[2] * o.half * s]; B.box(e, mul(ax, len), [0, 0.6, 0], mul(fw, 0.06), wide ? TONE.white : TONE.metal)
        const h = o.half + 0.09, hw = Math.min(len - 1, 8.5), P = (a, b) => [C[0] - ax[0] * cm + ax[0] * a + fw[0] * h * s, y + b, C[2] - ax[2] * cm + ax[2] * a + fw[2] * h * s], g = (k * 2 + (s > 0 ? 0 : 1)) % 8, u0 = (g % 2) * 0.5, v0 = Math.floor(g / 2) / ROWS, a = s > 0 ? [-hw, hw] : [hw, -hw]
        const lr = Math.sign((f.nx * ax[0] + f.nz * ax[2]) || 1); void lr; B.quad(P(a[1], -0.55), P(a[0], -0.55), P(a[0], 1.2), P(a[1], 1.2), TONE.sign, [u0 + 0.499, v0 + 0.996 / ROWS, u0 + 0.001, v0 + 0.004 / ROWS])
      }
    })
    for (const o of solids.piers) B.box([o.x, o.g + o.h, o.z], o.ax.map((v) => v * (o.wide ? 0.45 : 0.16)), [0, o.h + 0.3, 0], o.fw.map((v) => v * (o.wide ? 0.45 : 0.16)), o.wide ? TONE.concrete : TONE.steel)
    if (!T.loop) this.coast(T, B)
    // buildings from their footprints, with measured heights
    for (const b of T.buildings) {
      const P = b.pts.slice(0, -1); let area = 0; for (let i = 0; i < P.length; i++) { const q = P[(i + 1) % P.length]; area += P[i][0] * q[1] - q[0] * P[i][1] } if (Math.abs(area) < 16) continue; if (area > 0) P.reverse()
      const lo = Math.min(...P.map((p) => T.landHeight(p[0], p[1]))) - 0.4, top = Math.max(...P.map((p) => T.landHeight(p[0], p[1]))) + b.h, tone = Math.abs(area) / 2 > 260 && b.h > 3.4 ? TONE.facade : TONE.shed; let run = Math.floor(R() * 60) * 1000
      P.forEach((p, i) => { const q = P[(i + 1) % P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); B.quad([p[0], lo, p[1]], [q[0], lo, q[1]], [q[0], top, q[1]], [p[0], top, p[1]], tone, [run, lo - top + b.h, run + l, b.h]); run += l })
      const tri = THREE.ShapeUtils.triangulateShape(P.map((p) => new THREE.Vector2(p[0], p[1])), []); for (const t of tri) { const [a, c, d] = t.map((i) => [P[i][0], top, P[i][1]]), k = B.p.length / 3, up = (c[2] - a[2]) * (d[0] - a[0]) - (c[0] - a[0]) * (d[2] - a[2]) > 0; for (const q of up ? [a, c, d] : [a, d, c]) { B.p.push(...q); B.n.push(0, 1, 0); B.u.push(q[0], q[2]); B.t.push(TONE.roof) } B.i.push(k, k + 1, k + 2); B.solid.push(...a, ...c, ...d); B.solidTone.push(TONE.roof) }
    }
    // tyre stacks on the outside of the tight corners, and braking boards before them
    this.tyres = solids.tyres
    let last = -1e9; for (let s = 0; s < T.n; s++) if (T.loop && Math.abs(T.raceBend(s)) > 0.011 && s - last > 260) { last = s; const side = T.raceBend(s) > 0 ? -1 : 1; [50, 100, 150].forEach((m, i) => { const w = T.wrap(s - 30 - m), p = base(w, side * (T.half(w, side) + 3.4)); T.frame(w, f); const g = [p[0], p[1] + 0.85, p[2]]; for (let j = 0; j <= i; j++) B.box([g[0], g[1] + 0.33 - j * 0.24, g[2]], [f.nx * 0.42, 0, f.nz * 0.42], [0, 0.075, 0], [f.tx * 0.025, 0, f.tz * 0.025], TONE.red, false); B.box([g[0] + f.tx * 0.03, g[1], g[2] + f.tz * 0.03], [f.nx * 0.48, 0, f.nz * 0.48], [0, 0.5, 0], [f.tx * 0.02, 0, f.tz * 0.02], TONE.white); B.box([g[0] + f.tx * 0.06, g[1] - 0.6, g[2] + f.tz * 0.06], [0.03, 0, 0], [0, 0.4, 0], [0, 0, 0.03], TONE.steel, false) }) }
    const u = { ...lightUniforms(shared), tSign: { value: signs() }, tDetail: { value: detail }, uPal: { value: PALETTE.map((c) => new THREE.Vector3(...c)) } }
    const vert = `${LIT_VERT} attribute float tone; varying vec3 vP, vN; varying vec2 vUv; varying float vTone, vZ; void main(){ vec4 q = vec4(position, 1.0); vec3 n = normal;\n#ifdef USE_INSTANCING\n q = instanceMatrix * q; n = mat3(instanceMatrix) * n;\n#endif\n vec3 w = q.xyz; vP = w; vN = n; vUv = uv; vTone = tone; vec4 mv = viewMatrix * vec4(w, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; ${SHADOW_OUT} }`
    this.mat = new THREE.ShaderMaterial({ uniforms: u, lights: true, vertexShader: vert, fragmentShader: `${LIT_PARS} ${LIGHT} uniform highp sampler2DArray tDetail; uniform sampler2D tSign; uniform vec3 uPal[13]; varying vec3 vP, vN; varying vec2 vUv; varying float vTone, vZ;
      void main(){ int t = int(vTone + 0.5); vec3 N = normalize(vN), V = normalize(uCamPos - vP), a = uPal[t], em = vec3(0.0); float rough = 0.8, metal = 0.0, ao = 1.0; vec2 q = abs(N.y) > 0.7 ? vP.xz : vec2(vP.x + vP.z, vP.y); float gn = 0.0;
        if (t == 0) { vec3 d = texture(tDetail, vec3(q * 0.4, 12.0)).rgb; a *= d * d / 0.22; float drip = vnoise(vec2(q.x * 3.0, q.y * 0.35)); a *= 0.72 + 0.4 * drip; float joint = smoothstep(0.03, 0.0, abs(fract(vUv.x / 4.0 + 0.5) - 0.5) * 4.0 - 0.012); a *= 1.0 - 0.6 * joint; a = mix(a, vec3(0.03), smoothstep(0.62, 0.9, vnoise(vec2(vUv.x * 0.35, vUv.y * 5.0))) * 0.55); ao = smoothstep(-0.3, 0.5, vUv.y) * 0.5 + 0.5; }
        else if (t == 9) { vec3 s = texture2D(tSign, vUv).rgb; a = s * s * 0.75; rough = 0.45; em = a * uNight * 0.02; }
        else if (t == 10) { vec2 g = vec2(vUv.x / 4.2, vUv.y / 3.4), f = fract(g); float win = step(0.05, f.x) * step(f.x, 0.95) * step(0.3, f.y) * step(f.y, 0.86) * step(0.0, vUv.y); float lit = step(0.72, hash(floor(g))); if (win > 0.5) { a = vec3(0.015, 0.02, 0.024); rough = 0.05; em = vec3(1.0, 0.7, 0.4) * lit * uNight * 0.22; } else { vec3 d = texture(tDetail, vec3(vUv * 0.3, 12.0)).rgb; a *= 0.7 + 0.6 * d.g; } }
        else if (t == 4) { float fold = vUv.y * 41.9; N = normalize(N + vec3(0.0, sin(fold) * 0.8 * smoothstep(70.0, 12.0, vZ), 0.0)); a *= 0.7 + 0.3 * cos(fold) * smoothstep(70.0, 12.0, vZ) + 0.25 * vnoise(vec2(vUv.x * 0.9, vUv.y * 9.0)); float lap = abs(fract(vUv.x / 4.0) - 0.5) * 4.0; a *= 1.0 - 0.45 * smoothstep(0.03, 0.0, abs(lap - 1.96)); a = mix(a, vec3(0.16, 0.075, 0.035), smoothstep(0.66, 0.85, vnoise(vec2(vUv.x * 2.3, vUv.y * 14.0))) * 0.5); rough = 0.5; } // W-shaped steel rail, dull zinc with a little rust
        else if (t == 8) { float r = sin(vUv.x * 40.0) * smoothstep(60.0, 15.0, vZ); if (abs(N.y) < 0.7) N = normalize(N + cross(N, vec3(0, 1, 0)) * r * 0.35); a *= 0.8 + 0.35 * vnoise(q * vec2(0.7, 0.2)); rough = 0.5; }
        else if (t == 12) { // sheds and garages: ribbed sheet walls, roller doors, small windows, a painted band and a splashed foot
          float who = floor(vUv.x / 1000.0), x = mod(vUv.x, 1000.0), y = vUv.y, k = hash(vec2(who, 3.0)), far = smoothstep(90.0, 20.0, vZ); a = k < 0.3 ? vec3(0.56, 0.54, 0.48) : k < 0.5 ? vec3(0.36, 0.38, 0.39) : k < 0.7 ? vec3(0.42, 0.33, 0.22) : k < 0.85 ? vec3(0.2, 0.27, 0.27) : vec3(0.27, 0.13, 0.09); vec3 S = cross(N, vec3(0.0, 1.0, 0.0)); float cell = floor(x / 5.2), fx = x - cell * 5.2 - 2.6, r = hash(vec2(cell, who)); 
          if (r < 0.5 && abs(fx) < 1.75 && y < 2.75) { float f = max(abs(fx) - 1.62, y - 2.62); if (f > 0.0) a = vec3(0.07); else { a = r < 0.1 ? vec3(0.018) : mix(vec3(0.3), vec3(0.42, 0.05, 0.03), step(0.42, r)); N = normalize(N + vec3(0.0, 1.0, 0.0) * sin(y * 52.0) * 0.4 * far); a *= 0.8 + 0.2 * sin(y * 52.0 + 1.5) * far; rough = 0.55; } }
          else if (r > 0.62 && abs(fx) < 1.2 && abs(y - 1.75) < 0.5) { float f = max(abs(fx) - 1.12, abs(y - 1.75) - 0.43); a = f > 0.0 || abs(fx) < 0.03 ? vec3(0.4) : vec3(0.016, 0.02, 0.024); if (f <= 0.0) { rough = 0.06; em = vec3(1.0, 0.72, 0.42) * step(0.86, r) * uNight * 0.25; } }
          else { N = normalize(N + S * sin(x * 31.0) * 0.32 * far); a *= 0.86 + 0.22 * vnoise(vec2(x * 0.6, y * 0.4)); a *= 1.0 - 0.3 * smoothstep(0.55, 0.9, vnoise(vec2(x * 5.0, y * 0.35))); if (y > 3.0 && y < 3.35) a = mix(vec3(0.03, 0.09, 0.2), vec3(0.4, 0.07, 0.03), step(0.5, hash(vec2(who, 8.0)))); }
          a *= 0.62 + 0.38 * smoothstep(-0.2, 0.9, y); ao = 0.6 + 0.4 * smoothstep(-0.3, 1.5, y); }
        else if (t == 7) rough = 0.85; else a *= 0.85 + 0.25 * vnoise(q * 1.3);
        a *= mix(1.0, 0.62, uWet * step(0.3, rough)); rough = mix(rough, min(rough, 0.35), uWet); float vis = sunVis(vP), ndl = max(dot(N, uSunDir), 0.0), ndv = max(dot(N, V), 0.02), r2 = max(rough * rough, 0.004); vec3 sp, lamp = lampLight(vP, N, V, max(r2, 0.03), sp), H = normalize(uSunDir + V);
        vec3 c = a * (uSunCol * ndl * vis * 0.3183 + skyLight(N) * ao + lamp) + sp * 0.5 + em; c += uSunCol * vis * ndl * min(ggx(max(dot(N, H), 0.0), ndv, ndl, r2), 50.0) * fresnel(max(dot(V, H), 0.0), 0.04); if (rough < 0.6 && uProbing < 0.5) c += probe(reflect(-V, N), rough) * fresnel(ndv, 0.04) * (1.0 - rough * 0.7) * ao; gl_FragColor = vec4(outc(c), 1.0); }` })
    const m = new THREE.Mesh(B.geometry(), this.mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; m.renderOrder = 6; m.layers.enable(1); this.object.add(m)
    if (this.tyres.length) {
      const pro = []; for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI * 2; pro.push(new THREE.Vector2(0.24 + Math.cos(a) * 0.085, Math.sin(a) * 0.1)) } const g = new THREE.LatheGeometry(pro, 14); g.setAttribute('tone', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count).fill(TONE.tyre), 1)); const im = new THREE.InstancedMesh(g, this.mat, this.tyres.length * 4), M = new THREE.Matrix4(); let n = 0; for (const [x, y, z, r] of this.tyres) for (let k = 0; k < 4; k++) im.setMatrixAt(n++, M.makeRotationY(r + k).setPosition(x + Math.sin(r + k) * 0.02, y + 0.1 + k * 0.2, z)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.renderOrder = 6; this.object.add(im)
    }
    const fm = new THREE.ShaderMaterial({ uniforms: { ...lightUniforms(shared), tWire: { value: mesh() } }, lights: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, vertexShader: vert, fragmentShader: `${LIT_PARS} ${LIGHT} uniform sampler2D tWire; varying vec3 vP, vN; varying vec2 vUv; varying float vTone, vZ; void main(){ vec4 t = texture2D(tWire, vUv * 0.5); if (t.a < 0.02) discard; vec3 sp; gl_FragColor = vec4(outc(vec3(0.3) * (uSunCol * 0.2 * sunVis(vP) + uAmb + lampLight(vP, vec3(0, 1, 0), vec3(0, 1, 0), 0.5, sp))), t.a * 0.75); }` })
    const fe = new THREE.Mesh(F.geometry(), fm); fe.frustumCulled = false; fe.renderOrder = 920; this.object.add(fe)
    this.solid = new Float32Array(B.solid); this.solidTone = B.solidTone
  }
  // bridges, the start and finish arches, and road signs for an open road
  coast(T, B) {
    const f = {}, board = (g, a, b, c, d) => { const u = (g % 2) * 0.5, v = Math.floor(g / 2) / ROWS; B.quad(a, b, c, d, TONE.sign, [u + 0.001, v + 0.996 / ROWS, u + 0.499, v + 0.004 / ROWS]) }
    for (const b of T.bridges) buildBridge(T, b, B, TONE)
    for (const [s, g] of [[40, 8], [T.finish, 9]]) {
      T.frame(s, f); const m = T.point(s, 0), w = Math.max(T.half(s, 1), T.half(s, -1)) + 1.1, X = [f.nx, 0, f.nz], Z = [f.tx, 0, f.tz], P = (d, y, z) => [m[0] + X[0] * d + Z[0] * z, m[1] + y, m[2] + X[2] * d + Z[2] * z], v = (a, k) => a.map((q) => q * k)
      for (const k of [1, -1]) { B.box(P(k * w, 2.6, 0), v(X, 0.24), [0, 3, 0], v(Z, 0.24), TONE.steel); B.box(P(k * w, 0.1, 0), v(X, 0.6), [0, 0.35, 0], v(Z, 0.9), TONE.concrete) } B.box(P(0, 5.55, 0), v(X, w + 0.24), [0, 0.62, 0], v(Z, 0.22), TONE.steel)
      for (const k of [1, -1]) { const z = -0.24 * k, r = 2.6 * k; board(g, P(r, 4.98, z), P(-r, 4.98, z), P(-r, 6.12, z), P(r, 6.12, z)); const c = (g + (k > 0 ? 0 : 3)) % 8; for (const o of [1, -1]) { const e = o * (w - 1.3); if (w > 4.4) board((c + o + 8) % 8, P(e + k, 5.2, z), P(e - k, 5.2, z), P(e - k, 5.75, z), P(e + k, 5.75, z)) } }
    }
    const sign = (s, side, g, w, h, y, part = 1) => { const d = side * (T.half(s, side) + 1.9), p = T.point(s, d); T.frame(s, f); if (T.deck[Math.floor(s)]) return; const P = (a, b, z) => [p[0] + f.nx * a - f.tx * z, p[1] + b, p[2] + f.nz * a - f.tz * z]; for (const k of w > 1 ? [0.7, -0.7] : [0]) B.box(P(k * w * 0.5, y / 2 + h / 4 - 0.2, 0), [f.nx * 0.045, 0, f.nz * 0.045], [0, y / 2 + h / 4 + 0.2, 0], [f.tx * 0.045, 0, f.tz * 0.045], TONE.steel, false); const u = (g % 2) * 0.5, v = Math.floor(g / 2) / ROWS, q = [P(w / 2, y, 0.06), P(-w / 2, y, 0.06), P(-w / 2, y + h, 0.06), P(w / 2, y + h, 0.06)]; B.quad(...q, TONE.sign, [u + 0.001, v + 0.996 / ROWS, u + 0.499 * part, v + 0.004 / ROWS]); B.quad(P(-w / 2, y, 0.03), P(w / 2, y, 0.03), P(w / 2, y + h, 0.03), P(-w / 2, y + h, 0.03), TONE.metal, [0, 0, w, h]) }
    T.bridges.forEach((b, i) => sign(Math.max(4, b.s0 - 45), -1, 10 + Math.min(i, 2), 2.9, 0.72, 1.7))
    // arrows round the outside of every tight bend
    let last = -1e9; for (let s = 60; s < T.n - 160; s++) { const k = T.raceBend(s), side = k > 0 ? -1 : 1; if (Math.abs(k) < 0.0125 || s - last < 14) continue; last = s; sign(s, side, k > 0 ? 14 : 13, 0.75, 0.75, 1.25, 0.25) }
  }
}
