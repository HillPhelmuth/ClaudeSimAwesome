import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { shape } from './geo.js'
import { masonry, toonMat, U } from './materials.js'

const DIRS = Array.from({ length: 11 }, (_, i) => { const y = 1 - (i + 0.5) / 11, r = Math.sqrt(1 - y * y), a = i * 2.39996; return [Math.cos(a) * r, y, Math.sin(a) * r] })
// Ambient occlusion baked into the vertices with rays against the collision world.
function occlusion(coll, p, n, reach = 3.2) {
  const t = Math.abs(n[1]) > 0.7 ? [1, 0, 0] : [0, 1, 0], b = [n[1] * t[2] - n[2] * t[1], n[2] * t[0] - n[0] * t[2], n[0] * t[1] - n[1] * t[0]], o = [p[0] + n[0] * 0.06, p[1] + n[1] * 0.06, p[2] + n[2] * 0.06]
  let sum = 0, w = 0
  for (const d of DIRS) { const r = [0, 1, 2].map((a) => t[a] * d[0] + n[a] * d[1] + b[a] * d[2]), h = coll.raycast(o, r, reach); sum += d[1] * (h ? Math.min(1, h.t / reach) ** 0.7 : 1); w += d[1] }
  return sum / w
}
// One solid as a grid of quads per face, fine enough for the baked shading.
function solidGeo(s, coll, bounds, step = 1.7) {
  const pos = [], nor = [], ao = [], idx = []
  const face = (o, u, v, n) => {
    const lu = Math.hypot(...u), lv = Math.hypot(...v)
    if (lu < 0.01 || lv < 0.01) return
    const c = [0, 1, 2].map((a) => o[a] + (u[a] + v[a]) / 2 + n[a] * 0.3)
    if (bounds && [0, 2].some((a) => c[a] < bounds.min[a] || c[a] > bounds.max[a])) return
    const big = lu * lv > 700 ? 2.1 : 1, nu = Math.max(1, Math.min(60, Math.ceil(lu / (step * big)))), nv = Math.max(1, Math.min(60, Math.ceil(lv / (step * big)))), base = pos.length / 3
    for (let i = 0; i <= nu; i++) for (let j = 0; j <= nv; j++) { const p = [0, 1, 2].map((a) => o[a] + u[a] * i / nu + v[a] * j / nv), q = [0, 1, 2].map((a) => o[a] + u[a] * Math.min(0.985, Math.max(0.015, i / nu)) + v[a] * Math.min(0.985, Math.max(0.015, j / nv))); pos.push(...p); nor.push(...n); ao.push(coll ? occlusion(coll, q, n) : 1) }
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = base + i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1) }
  }
  const [x0, y0, z0] = s.min, [x1, y1, z1] = s.max, X = x1 - x0, Y = y1 - y0, Z = z1 - z0
  if (s.kind === 'ramp') {
    const n = s.n, L = Math.hypot(...n), N = n.map((v) => v / L)
    if (s.axis === 2) { if (s.dir > 0) face([x0, y0, z0], [0, Y, Z], [X, 0, 0], N); else face([x0, y1, z0], [0, -Y, Z], [X, 0, 0], N) } else if (s.dir > 0) face([x0, y0, z0], [0, 0, Z], [X, Y, 0], N); else face([x0, y1, z0], [0, 0, Z], [X, -Y, 0], N)
    const tri = (a, b, c, m) => { const k = pos.length / 3; for (const p of [a, b, c]) { pos.push(...p); nor.push(...m); ao.push(0.75) } const cr = (b[1] - a[1]) * (c[2] - a[2]) - (b[2] - a[2]) * (c[1] - a[1]), cz = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); if (cr * m[0] + cz * m[2] > 0) idx.push(k, k + 1, k + 2); else idx.push(k, k + 2, k + 1) }
    if (s.axis === 2) { const h = s.dir > 0 ? z1 : z0; for (const [x, m] of [[x0, [-1, 0, 0]], [x1, [1, 0, 0]]]) tri([x, y0, z0], [x, y0, z1], [x, y1, h], m); face(s.dir > 0 ? [x0, y0, z1] : [x1, y0, z0], [s.dir > 0 ? X : -X, 0, 0], [0, Y, 0], [0, 0, s.dir]) } else { const h = s.dir > 0 ? x1 : x0; for (const [z, m] of [[z0, [0, 0, -1]], [z1, [0, 0, 1]]]) tri([x0, y0, z], [x1, y0, z], [h, y1, z], m); face(s.dir > 0 ? [x1, y0, z1] : [x0, y0, z0], [0, 0, s.dir > 0 ? -Z : Z], [0, Y, 0], [s.dir, 0, 0]) }
  } else {
    face([x0, y1, z0], [0, 0, Z], [X, 0, 0], [0, 1, 0]); face([x0, y0, z0], [X, 0, 0], [0, 0, Z], [0, -1, 0])
    face([x0, y0, z1], [X, 0, 0], [0, Y, 0], [0, 0, 1]); face([x1, y0, z0], [-X, 0, 0], [0, Y, 0], [0, 0, -1])
    face([x1, y0, z1], [0, 0, -Z], [0, Y, 0], [1, 0, 0]); face([x0, y0, z0], [0, 0, Z], [0, Y, 0], [-1, 0, 0])
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('ao', new THREE.Float32BufferAttribute(ao, 1)); g.setIndex(idx)
  return g
}
const N3 = { n: [0, 0, -1], s: [0, 0, 1], e: [1, 0, 0], w: [-1, 0, 0], u: [0, 1, 0], d: [0, -1, 0] }
const yawN = (n) => ({ n: Math.PI, s: 0, e: Math.PI / 2, w: -Math.PI / 2 })[n] ?? 0

export class MapMesh {
  constructor(scene, w) {
    this.w = w; this.group = new THREE.Group(); scene.add(this.group); this.torches = []; this.gears = []; this.banners = []; this.portals = []
    const T = w.map.def.theme, mats = {}
    this.mat = (k) => (mats[k] ??= masonry(k, T[k] ?? T.stone)); this.mats = mats
    const by = {}
    for (const s of w.map.solids) (by[s.mat] ??= []).push(solidGeo(s, w.coll, w.map.def.id === 'clockwork' ? null : w.map.bounds))
    for (const k in by) { const m = new THREE.Mesh(mergeGeometries(by[k]), this.mat(k)); m.receiveShadow = m.castShadow = true; this.group.add(m) }
    this.movers = w.map.movers.map((mv) => { const g = new THREE.Group(); for (const s of mv.solids) { const b = { ...s, min: s.min.map((v, a) => v - mv.off[a]), max: s.max.map((v, a) => v - mv.off[a]) }; if (mv.look === 'portcullis') g.add(this.portcullis(b)); else { const m = new THREE.Mesh(solidGeo(b, null, null, 3), this.mat(s.mat)); m.castShadow = m.receiveShadow = true; g.add(m); g.add(this.edging(b)) } } this.group.add(g); return { mv, g } })
    this.bridges = w.map.hazards.filter((z) => z.solids).map((z) => { const g = new THREE.Group(); for (const s of z.solids) { const m = new THREE.Mesh(solidGeo(s, null, null, 3), this.mat(s.mat)); m.castShadow = m.receiveShadow = true; g.add(m) } g.add(this.ropes(z)); this.group.add(g); return { z, g } })
    this.toon = toonMat()
    this.decor(w.map.def.decor)
    this.sky(T)
    if (w.map.def.water !== undefined) this.waterPlane()
  }
  edging(b) { const y = b.max[1] + 0.02, X = b.max[0] - b.min[0], Z = b.max[2] - b.min[2], cx = (b.min[0] + b.max[0]) / 2, cz = (b.min[2] + b.max[2]) / 2; const g = shape((s) => { for (const q of [-1, 1]) { s.box(X, 0.06, 0.16, '#ffc860', { at: [cx, y, cz + q * (Z / 2 - 0.1)] }); s.box(0.16, 0.06, Z, '#ffc860', { at: [cx + q * (X / 2 - 0.1), y, cz] }) } }); return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })) }
  portcullis(b) {
    const wide = b.max[0] - b.min[0] > b.max[2] - b.min[2], L = wide ? b.max[0] - b.min[0] : b.max[2] - b.min[2], H = b.max[1] - b.min[1], g = shape((s) => { const n = Math.round(L / 0.8); for (let i = 0; i <= n; i++) { s.box(0.2, H, 0.24, '#59607a', { at: [-L / 2 + i * L / n, H / 2, 0] }); s.cone(0.16, 0.4, '#8d95ad', { at: [-L / 2 + i * L / n, -0.1, 0], rot: [Math.PI, 0, 0], n: 4 }) } for (let y = 0.8; y < H; y += 1.3) s.box(L, 0.18, 0.18, '#474d63', { at: [0, y, 0] }) })
    const m = new THREE.Mesh(g, toonMat()); m.castShadow = true; m.position.set((b.min[0] + b.max[0]) / 2, b.min[1], (b.min[2] + b.max[2]) / 2); if (!wide) m.rotation.y = Math.PI / 2; return m
  }
  ropes(z) { const s0 = z.solids[0], s1 = z.solids[z.solids.length - 1]; const g = shape((s) => { for (const x of [s0.min[0] + 0.15, s1.max[0] - 0.15]) for (let i = 0; i <= 5; i++) { const zz = s0.min[2] + (s0.max[2] - s0.min[2]) * i / 5; s.cyl(0.09, 0.07, 1, '#6e4a2e', { at: [x, s0.max[1] + 0.5, zz], n: 6 }); if (i < 5) s.box(0.06, 0.06, (s0.max[2] - s0.min[2]) / 5, '#cbb089', { at: [x, s0.max[1] + 0.85, zz + (s0.max[2] - s0.min[2]) / 10] }) } }); const m = new THREE.Mesh(g, toonMat()); m.castShadow = true; return m }

  decor(list) {
    const S = [], G = [], add = (arr, g, p, ry = 0) => { g.applyMatrix4(new THREE.Matrix4().makeRotationY(ry)); g.translate(...p); arr.push(g) }
    for (const [type, p, a, b, c] of list) {
      const n = N3[a] ?? [0, 0, 1]
      if (type === 'torch') { add(S, shape((s) => s.box(0.24, 0.5, 0.1, '#3b3344').box(0.1, 0.1, 0.5, '#3b3344', { at: [0, 0, 0.25] }).cyl(0.08, 0.2, 0.36, '#6b5138', { at: [0, 0.14, 0.46] })), p, yawN(a)); this.torches.push([p[0] + n[0] * 0.46, p[1] + 0.42, p[2] + n[2] * 0.46]) } else if (type === 'lamp') { add(S, shape((s) => s.cyl(0.3, 0.2, 0.25, '#4b4038', { at: [0, 0.12, 0] }).cyl(0.07, 0.06, 1.9, '#4b4038', { at: [0, 1.1, 0], n: 6 }).ring(0.24, 0.04, '#d9a94c', { at: [0, 2.2, 0], rot: [Math.PI / 2, 0, 0] }).cone(0.26, 0.24, '#4b4038', { at: [0, 2.6, 0] })), p); add(G, shape((s) => s.ball(0.19, '#ffcf7a', { at: [0, 2.28, 0], glow: 2.2 })), p) } else if (type === 'crenel') {
        const [x0, y, z0, x1, , z1] = p, L = Math.max(x1 - x0, z1 - z0), along = x1 - x0 > z1 - z0, k = Math.floor(L / 1.6)
        add(S, shape((s) => { for (let i = 0; i < k; i++) { const t = (i + 0.5) * L / k; s.box(along ? 0.95 : 0.5, 0.8, along ? 0.5 : 0.95, '#a89a9e', { at: [along ? x0 + t : (x0 + x1) / 2, y + 0.4, along ? (z0 + z1) / 2 : z0 + t] }) } }), [0, 0, 0])
      } else if (type === 'gate') {
        const [W, H] = [b, c]
        add(S, shape((s) => { s.box(0.9, H + 0.8, 0.9, '#584d60', { at: [-W / 2 - 0.2, H / 2, 0.2] }).box(0.9, H + 0.8, 0.9, '#584d60', { at: [W / 2 + 0.2, H / 2, 0.2] }).box(W + 2, 0.9, 1.1, '#6d5f74', { at: [0, H + 0.3, 0.2] }); for (const q of [-1, 1]) s.cone(0.4, 1.3, '#c9b48e', { at: [q * (W / 2 + 0.3), H + 1.3, 0.2], rot: [0, 0, -q * 0.35], n: 6 }) }), p, yawN(a))
        const m = new THREE.Mesh(new THREE.PlaneGeometry(W, H), this.portalMat ??= portalMaterial()); m.position.set(p[0] + n[0] * 0.25, p[1] + H / 2, p[2] + n[2] * 0.25); m.rotation.y = yawN(a); this.group.add(m)
      } else if (type === 'banner') { const g = new THREE.PlaneGeometry(1.7, 4.2, 6, 14); const m = new THREE.Mesh(g, bannerMaterial(b)); m.position.set(p[0] + n[0] * 0.18, p[1] - 2.1, p[2] + n[2] * 0.18); m.rotation.y = yawN(a); this.group.add(m); add(S, shape((s) => s.cyl(0.05, 0.05, 2.1, '#d9b45c', { rot: [0, 0, Math.PI / 2], n: 6 }).ball(0.1, '#d9b45c', { at: [1.05, 0, 0] }).ball(0.1, '#d9b45c', { at: [-1.05, 0, 0] })), [p[0] + n[0] * 0.18, p[1], p[2] + n[2] * 0.18], yawN(a)) } else if (type === 'pipe') add(S, shape((s) => s.cyl(b * 0.5, b * 0.5, 1.2, '#7b8f7a', { rot: [Math.PI / 2, 0, 0], at: [0, 0, 0.5], n: 14 }).ring(b * 0.52, 0.13, '#a9b58f', { at: [0, 0, 1.05] }).cyl(b * 0.42, b * 0.42, 0.1, '#0b1a1d', { rot: [Math.PI / 2, 0, 0], at: [0, 0, 1.08], n: 14 })), p, yawN(a)); else if (type === 'mush') { add(S, shape((s) => { for (const [x, z, h] of [[0, 0, 1.3], [0.7, 0.3, 0.8], [-0.5, 0.6, 0.6]]) s.cyl(0.13 * h, 0.1 * h, h, '#cfe4d0', { at: [x, h / 2, z], bend: 0.05 }) }), p); add(G, shape((s) => { for (const [x, z, h] of [[0, 0, 1.3], [0.7, 0.3, 0.8], [-0.5, 0.6, 0.6]]) s.ball(0.42 * h, '#39e0c4', { at: [x, h, z], scale: [1, 0.5, 1], glow: 1.15 }) }), p) } else if (type === 'gear') { const m = new THREE.Mesh(gearGeo(a), this.toon); m.position.set(...p); m.castShadow = true; this.group.add(m); this.gears.push({ m, axis: b, s: c }) } else if (type === 'rail') { const [x0, y, z0, x1, , z1] = p, L = Math.hypot(x1 - x0, z1 - z0), k = Math.max(1, Math.round(L / 1.8)); add(S, shape((s) => { for (let i = 0; i <= k; i++) { const x = x0 + (x1 - x0) * i / k, z = z0 + (z1 - z0) * i / k; s.cyl(0.08, 0.06, 0.95, '#d8a85a', { at: [x, y + 0.47, z], n: 6 }).ball(0.12, '#ffd98a', { at: [x, y + 1, z], d: 1 }) } s.box(x1 === x0 ? 0.08 : L, 0.08, x1 === x0 ? L : 0.08, '#d8a85a', { at: [(x0 + x1) / 2, y + 0.85, (z0 + z1) / 2] }) }), [0, 0, 0]) } else if (type === 'rocks') { const [x0, y0, z0, x1, , z1] = p; let q = 5; const r = () => { q = (q * 16807) % 2147483647; return q / 2147483647 }; add(S, shape((s) => { for (let i = 0; i < 34; i++) s.rock(0.7 + r() * 1.5, r() > 0.5 ? '#3d3450' : '#4a3f5c', { at: [x0 + r() * (x1 - x0), y0 + r() * 3.2, z0 + r() * (z1 - z0)], rot: [r() * 3, r() * 3, 0] }) }), [0, 0, 0]) }
    }
    if (S.length) { const m = new THREE.Mesh(mergeGeometries(S), this.toon); m.castShadow = m.receiveShadow = true; this.group.add(m) }
    if (G.length) this.group.add(new THREE.Mesh(mergeGeometries(G), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })))
  }
  sky(T) {
    const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { a: { value: new THREE.Color(T.sky[0]) }, b: { value: new THREE.Color(T.sky[1]) }, c: { value: new THREE.Color(T.sky[2]) }, t: U.time, sd: { value: new THREE.Vector3(...T.sunDir).normalize() }, sc: { value: new THREE.Color(T.sun) }, k: { value: T.clouds ? 1 : 0 } },
      vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
      fragmentShader: `varying vec3 d; uniform vec3 a, b, c, sd, sc; uniform float t, k;
        float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.), f.x), f.y); }
        void main(){ vec3 v = normalize(d); float y = v.y; vec3 col = mix(c, b, smoothstep(-0.05, 0.22, y)); col = mix(col, a, smoothstep(0.15, 0.75, y));
          float s = max(dot(v, sd), 0.0); col += sc * (pow(s, 6.0) * 0.18 + pow(s, 60.0) * 0.35 + smoothstep(0.9985, 0.9992, s) * 3.0);
          vec2 p = v.xz / (abs(y) + 0.25); float f = n(p * 2.0 + t * 0.012) * 0.55 + n(p * 5.0 - t * 0.02) * 0.3 + n(p * 11.0) * 0.15; float band = smoothstep(0.5, 0.56, f + (k - 0.5) * 0.06) * smoothstep(-0.25, 0.1, y);
          col = mix(col, mix(b, c, 0.65) * (1.0 + 0.25 * k) + sc * 0.08, band * (0.35 + 0.4 * k));
          if (y < -0.02) col = mix(col, mix(c, b, 0.4) * (0.75 + 0.25 * k), smoothstep(-0.02, -0.5, y));
          vec2 g = floor(v.xy * 190.0 + v.z * 60.0); col += (1.0 - k) * step(0.9975, h(g)) * smoothstep(0.2, 0.6, y) * (0.6 + 0.4 * sin(t * 2.0 + h(g + 3.0) * 40.0)); gl_FragColor = vec4(col, 1.0); }` })
    this.skyMesh = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 20), m); this.skyMesh.frustumCulled = false; this.skyMesh.renderOrder = -10; this.group.add(this.skyMesh)
  }
  waterPlane() {
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, uniforms: { t: U.time }, vertexShader: 'varying vec3 w; varying vec3 v; uniform float t; void main(){ vec3 p = position; w = (modelMatrix * vec4(p, 1.0)).xyz; w.y += sin(w.x * 0.7 + t * 1.3) * 0.05 + sin(w.z * 0.9 - t) * 0.05; v = cameraPosition - w; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }',
      fragmentShader: `varying vec3 w; varying vec3 v; uniform float t; float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
        float c(vec2 p){ vec2 i = floor(p), f = fract(p); float d = 9.0, e = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = 0.5 + 0.4 * sin(t * 0.8 + 6.28 * vec2(h(i + g), h(i + g + 9.0))); float q = length(g + o - f); if (q < d) { e = d; d = q; } else if (q < e) e = q; } return e - d; }
        void main(){ float a = 1.0 - smoothstep(0.02, 0.09, c(w.xz * 0.45)); float b = 1.0 - smoothstep(0.0, 0.05, c(w.xz * 0.9 + 4.0)); float f = pow(1.0 - abs(normalize(v).y), 3.0); vec3 col = mix(vec3(0.02, 0.2, 0.25), vec3(0.1, 0.5, 0.52), f + 0.15); col += vec3(0.4, 0.85, 0.8) * (a * 0.55 + b * 0.16); gl_FragColor = vec4(col, 0.72 + 0.2 * f + a * 0.1); }` })
    this.water = new THREE.Mesh(new THREE.PlaneGeometry(66, 66, 40, 40).rotateX(-Math.PI / 2), m); this.water.renderOrder = 2; this.group.add(this.water)
  }
  update(dt, cam) {
    const w = this.w
    for (const { mv, g } of this.movers) g.position.set(...mv.off)
    for (const { z, g } of this.bridges) { g.visible = z.solids[0].active; g.position.set(0, z.state === 'active' ? -z.t * 0.4 + Math.sin(z.t * 60) * 0.05 : 0, 0) }
    for (const g of this.gears) g.m.rotation[g.axis] += g.s * dt * (w.map.shifting ? 9 : 1)
    if (this.water) { this.water.position.y = w.map.water; this.water.visible = w.map.water > -1.15; U.water.value = w.map.water }
    this.skyMesh.position.copy(cam.position)
  }
  dispose() { this.group.traverse((o) => { o.geometry?.dispose(); if (o.material) o.material.dispose() }); this.group.removeFromParent() }
}
function gearGeo(R) {
  const n = Math.round(R * 2.4)
  return shape((s) => { s.ring(R * 0.82, R * 0.1, '#c08a42', { k: 5, n: 30, scale: [1, 1, 0.9] }).cyl(R * 0.2, R * 0.2, R * 0.22, '#8f6430', { rot: [Math.PI / 2, 0, 0], n: 12 }); for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2; s.box(R * 0.72, R * 0.1, R * 0.1, '#a87538', { at: [Math.cos(a) * R * 0.46, Math.sin(a) * R * 0.46, 0], rot: [0, 0, a] }) } for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; s.box(R * 0.17, R * 0.13, R * 0.17, '#d69c4e', { at: [Math.cos(a) * R * 0.97, Math.sin(a) * R * 0.97, 0], rot: [0, 0, a] }) } })
}
const portalMaterial = () => new THREE.ShaderMaterial({ uniforms: { t: U.time }, vertexShader: 'varying vec2 u; void main(){ u = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: `varying vec2 u; uniform float t; float h(vec2 p){ return fract(sin(dot(p, vec2(12.98, 78.23))) * 43758.5); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+1.), f.x), f.y); }
  void main(){ vec2 p = (u - 0.5) * 2.0; float r = length(p), w = 3.2 * (1.0 - r) + t * 0.5, v = w * 1.5 - t * 0.2; vec2 q = mat2(cos(w), sin(w), -sin(w), cos(w)) * p, k = mat2(cos(v), sin(v), -sin(v), cos(v)) * p; float s = n(q * 2.6 + 9.0) * 0.6 + n(k * 6.0 + 23.0) * 0.4; vec3 c = mix(vec3(0.03, 0.01, 0.07), vec3(0.62, 0.14, 0.85), smoothstep(0.45, 0.85, s) * (1.1 - r * 0.5)); c += vec3(1.2, 0.5, 1.6) * smoothstep(0.75, 0.95, s) * 0.8; gl_FragColor = vec4(c, 1.0); }` })
const bannerMaterial = (color) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { t: U.time, c: { value: new THREE.Color(color) } }, vertexShader: 'varying vec2 u; varying float s; uniform float t; void main(){ u = uv; vec3 p = position; float k = 1.0 - uv.y; float a = sin(p.y * 1.7 + t * 1.9 + modelMatrix[3][0]) * 0.13 * k; p.z += a + 0.05; s = cos(p.y * 1.7 + t * 1.9 + modelMatrix[3][0]) * k; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }', fragmentShader: `varying vec2 u; varying float s; uniform vec3 c; void main(){ if (u.y < 0.13 * (1.0 - abs(u.x - 0.5) * 2.0)) discard; vec3 g = vec3(1.0, 0.76, 0.34); vec3 o = c * (0.6 + s * 0.12); if (abs(u.x - 0.5) > 0.42) o = g * 0.55; vec2 p = (u - vec2(0.5, 0.62)) * vec2(1.7, 4.2); float d = abs(p.x) + abs(p.y); if (abs(d - 0.5) < 0.07 || d < 0.2) o = g * 0.75; gl_FragColor = vec4(o * 0.8, 1.0); }` })
