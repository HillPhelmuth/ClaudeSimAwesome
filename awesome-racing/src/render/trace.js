// Ray-traced reflections. Rays leave wet road and car paint, and look for: car shapes, walls and buildings (a tree of
// triangles held in one texture), then whatever the last frame already drew (a short march through its depth), then the sky cube.
import * as THREE from 'three'
import { CARS, LIGHT } from './light.js'
import { WATER_GLSL } from './road.js'

const W = 1024
// Triangles in, a flat tree out. Each node knows where to go on a miss, so the shader needs no stack.
export function buildTree(tris, tone, nodeBase, triBase) {
  const n = tris.length / 9, order = Uint32Array.from({ length: n }, (_, i) => i), mid = new Float32Array(n * 3), nodes = [], outT = []
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) mid[i * 3 + c] = (tris[i * 9 + c] + tris[i * 9 + 3 + c] + tris[i * 9 + 6 + c]) / 3
  const make = (a, b) => {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], cl = [1e9, 1e9, 1e9], ch = [-1e9, -1e9, -1e9], me = nodes.length
    for (let k = a; k < b; k++) { const i = order[k]; for (let c = 0; c < 3; c++) { for (let v = 0; v < 3; v++) { const q = tris[i * 9 + v * 3 + c]; lo[c] = Math.min(lo[c], q); hi[c] = Math.max(hi[c], q) } cl[c] = Math.min(cl[c], mid[i * 3 + c]); ch[c] = Math.max(ch[c], mid[i * 3 + c]) } }
    const node = { lo, hi, leaf: 0, miss: 0 }; nodes.push(node)
    if (b - a <= 4) { node.leaf = (triBase + outT.length) * 8 + (b - a); for (let k = a; k < b; k++) outT.push(order[k]) }
    else {
      const ax = [0, 1, 2].reduce((p, c) => (ch[c] - cl[c] > ch[p] - cl[p] ? c : p), 0), part = Array.from(order.subarray(a, b)).sort((p, q) => mid[p * 3 + ax] - mid[q * 3 + ax]); order.set(part, a)
      const m = (a + b) >> 1; make(a, m); make(m, b)
    }
    node.miss = nodeBase + nodes.length; return me
  }
  if (n) make(0, n)
  return { nodes, tris: outT.map((i) => ({ v: tris.subarray(i * 9, i * 9 + 9), tone: tone[i] ?? 0 })) }
}

export class Trees {
  constructor() { this.parts = []; this.tex = { value: null } }
  add(tris, tone) { this.parts.push({ tris, tone }); return this.parts.length - 1 }
  // everything in one float texture: nodes first (2 texels each), triangles after (3 texels each)
  pack() {
    let nodes = 0, tri = 0; const built = this.parts.map((p) => { const b = buildTree(p.tris, p.tone, nodes, tri); p.root = [nodes, nodes + b.nodes.length]; nodes += b.nodes.length; tri += b.tris.length; return b })
    const texels = nodes * 2 + tri * 3, h = Math.max(1, Math.ceil(texels / W)), d = new Float32Array(W * h * 4); let k = 0
    for (const b of built) for (const n of b.nodes) { d.set([...n.lo, n.miss, ...n.hi, n.leaf], k); k += 8 }
    for (const b of built) for (const t of b.tris) { const v = t.v; d.set([v[0], v[1], v[2], t.tone, v[3] - v[0], v[4] - v[1], v[5] - v[2], 0, v[6] - v[0], v[7] - v[1], v[8] - v[2], 0], k); k += 12 }
    this.tex.value?.dispose(); const t = new THREE.DataTexture(d, W, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; this.tex.value = t; this.nodes = nodes; this.tris = tri
  }
}

const TRACE = (steps) => /* glsl */ `
  uniform highp sampler2D tBvh, tPrevD; uniform sampler2D tPrev, tHist; uniform ivec2 uRoots[${CARS}]; uniform ivec2 uWorld; uniform int uNodes, uFrame; uniform mat4 uCarM[${CARS}], uCarP[${CARS}], uPrevVP; uniform vec3 uTint[${CARS}], uPal[13]; uniform vec4 uZ; uniform vec2 uHalf; uniform float uHistOn;
  vec4 bt(int i){ return texelFetch(tBvh, ivec2(i & ${W - 1}, i >> 10), 0); }
  bool walk(int i, int end, vec3 o, vec3 d, inout float tm, inout vec3 n, inout float tone){
    vec3 inv = 1.0 / (d + vec3(equal(d, vec3(0.0))) * 1e-6); bool hit = false;
    for (int k = 0; k < 110; k++) { if (i >= end) break; vec4 a = bt(i * 2), b = bt(i * 2 + 1); vec3 t0 = (a.xyz - o) * inv, t1 = (b.xyz - o) * inv, lo = min(t0, t1), hi = max(t0, t1); float tn = max(max(lo.x, lo.y), max(lo.z, 0.0)), tf = min(min(hi.x, hi.y), min(hi.z, tm));
      if (tn > tf) { i = int(a.w); continue; }
      if (b.w < 0.5) { i++; continue; }
      int q = int(b.w), m = q & 7, f = uNodes * 2 + (q >> 3) * 3;
      for (int j = 0; j < m; j++) { vec4 v = bt(f + j * 3); vec3 e1 = bt(f + j * 3 + 1).xyz, e2 = bt(f + j * 3 + 2).xyz, p = cross(d, e2); float det = dot(e1, p); if (abs(det) < 1e-9) continue; float iv = 1.0 / det; vec3 s = o - v.xyz; float u = dot(s, p) * iv; if (u < 0.0 || u > 1.0) continue; vec3 r = cross(s, e1); float w = dot(d, r) * iv; if (w < 0.0 || u + w > 1.0) continue; float t = dot(e2, r) * iv; if (t > 0.02 && t < tm) { tm = t; n = cross(e1, e2); tone = v.w; hit = true; } }
      i = int(a.w); }
    return hit; }
  float viewZ(float d){ return uZ.x / (uZ.y + d * uZ.z); }
  // the last frame's colour at a world point, if that point was in plain view
  bool seen(vec3 p, float slack, float still, out vec3 c){ vec4 q = uPrevVP * vec4(p, 1.0); if (q.w < 0.1) return false; vec2 u = q.xy / q.w * 0.5 + 0.5; if (any(greaterThan(abs(u - 0.5), vec2(0.497)))) return false; float z = viewZ(textureLod(tPrevD, u, 0.0).x); if (abs(z - q.w) > slack + q.w * 0.012) return false; vec4 k = textureLod(tPrev, u, 0.0); if (still > 0.5 && k.a < 0.5) return false; c = unpack(k.rgb); return true; }
  int gHit = -1; // which car the last ray met
  vec3 shadeCar(int i, vec3 o, vec3 d, float tm, vec3 nl, float tone){
    vec3 p = o + d * tm, n = normalize(mat3(uCarM[i]) * nl), c; if (dot(n, d) > 0.0) n = -n; vec3 lp = (uCarInv[i] * vec4(p, 1.0)).xyz; if (seen((uCarP[i] * vec4(lp, 1.0)).xyz, 0.22, 0.0, c)) return c;
    bool glass = tone > 2.5 && tone < 3.5; vec3 al = glass ? vec3(0.01) : lp.y < 0.32 || tone > 1.5 ? vec3(0.02) : uTint[i]; return al * (uSunCol * max(dot(n, uSunDir), 0.0) * 0.3183 * hillShade(p) + skyLight(n) * 0.8) + probe(reflect(d, n), glass ? 0.1 : 0.3) * (0.06 + 0.5 * pow(1.0 - abs(dot(n, d)), 4.0)); }
  vec3 traceScene(vec3 o, vec3 d, float rough, float seed, int self){
    vec3 res = probe(d, rough); if (rough > 0.55) return res;
    // cars first: they are close, few, and move
    float tm = 60.0, tone = 0.0; int id = -1; vec3 n = vec3(0.0, 1.0, 0.0);
    for (int i = 0; i < uCarN; i++) { if (i == self) continue; mat4 M = uCarInv[i]; vec3 ro = (M * vec4(o, 1.0)).xyz, m = ro - vec3(0.0, 0.6, 0.25); float mm = dot(m, m); if (mm > 3600.0) continue; vec3 rd = mat3(M) * d; float b = dot(m, rd), q = b * b - mm + 6.6; if (q < 0.0 || (b > 0.0 && mm > 6.6)) continue; vec3 nl; if (walk(uRoots[i].x, uRoots[i].y, ro, rd, tm, nl, tone)) { id = i; n = nl; } }
    gHit = id; if (id >= 0) return shadeCar(id, o, d, tm, n, tone);
    // then march through the last picture: walls, trees, land and signs that are already on screen
    float t = 0.35, st = 0.4, pt = 0.0; vec4 a = uPrevVP * vec4(o, 1.0), b = uPrevVP * vec4(d, 0.0); t += st * seed; float left = 1.0;
    for (int i = 0; i < ${steps}; i++) {
      vec4 q = a + b * t; if (q.w < 0.1) { left = 0.0; break; } vec2 u = q.xy / q.w * 0.5 + 0.5; if (any(greaterThan(abs(u - 0.5), vec2(0.5)))) { left = 0.0; break; } float z = viewZ(textureLod(tPrevD, u, 0.0).x), dz = q.w - z;
      if (dz > 0.0 && dz < 0.5 + st * 1.6 && z < 900.0) { float l = pt, r = t; for (int k = 0; k < 4; k++) { float m = (l + r) * 0.5; vec4 w = a + b * m; vec2 y = w.xy / w.w * 0.5 + 0.5; if (w.w - viewZ(textureLod(tPrevD, y, 0.0).x) > 0.0) r = m; else l = m; } vec4 w = a + b * r; u = w.xy / w.w * 0.5 + 0.5; vec4 k = textureLod(tPrev, u, 0.0); vec2 e = smoothstep(vec2(0.5), vec2(0.42), abs(u - 0.5)); if (k.a > 0.5) return mix(res, unpack(k.rgb), e.x * e.y); break; }
      pt = t; st *= 1.42; t += st; }
    // the ray left the picture: ask the tree of walls and buildings what is out there
    if (left < 0.5 && d.y < 0.75 && rough < 0.4) { tm = 90.0; vec3 nl; if (walk(uWorld.x, uWorld.y, o, d, tm, nl, tone)) { vec3 p = o + d * tm, sp; n = normalize(nl); if (dot(n, d) > 0.0) n = -n; return uPal[int(tone)] * (uSunCol * max(dot(n, uSunDir), 0.0) * 0.3183 * hillShade(p) + skyLight(n) * 0.85 + lampLight(p, n, -d, 0.5, sp)); } }
    return res; }
  // spread rays over the gloss lobe of a slightly rough surface
  vec3 lobe(vec3 V, vec3 N, float rough, vec2 x){ float a = rough * rough * 0.6; if (a < 0.002) return reflect(-V, N); float ph = 6.2832 * x.x, ct = sqrt((1.0 - x.y) / (1.0 + (a * a - 1.0) * x.y)), sn = sqrt(1.0 - ct * ct); vec3 t = normalize(cross(abs(N.y) < 0.9 ? vec3(0, 1, 0) : vec3(1, 0, 0), N)), b = cross(N, t); vec3 h = normalize(t * cos(ph) * sn + b * sin(ph) * sn + N * ct); return reflect(-V, h); }
  vec2 noise2(){ vec2 p = gl_FragCoord.xy + float(uFrame & 15) * vec2(5.588238, 3.17); return fract(vec2(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))), 41.71 * fract(dot(p, vec2(0.0093, 0.0731))))); }
  // keep most of the last few frames when this point was visible in them
  vec4 settle(vec3 col, vec3 was, float id, float rough, float keep){ vec4 q = uPrevVP * vec4(was, 1.0); vec2 u = q.xy / q.w * 0.5 + 0.5; col = pack(col); if (uHistOn > 0.5 && all(lessThan(abs(u - 0.5), vec2(0.498)))) { vec4 h = textureLod(tHist, u, 0.0); if (floor(h.a) == id) { col = mix(col, h.rgb, keep); } } return vec4(col, id + clamp(rough, 0.0, 1.0) * 0.98); }`

export class Tracer {
  constructor(renderer, shared, q, road) {
    this.r = renderer; this.shared = shared; this.q = q; this.trees = new Trees(); this.scene = new THREE.Scene(); this.frame = 0
    const rt = () => new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: true })
    this.a = rt(); this.b = rt(); this.out = rt(); this.out.depthBuffer = false
    const v = (value) => ({ value }), many = (f) => Array.from({ length: CARS }, f)
    this.u = { tBvh: this.trees.tex, tPrev: v(null), tPrevD: v(null), tHist: v(null), uRoots: v(new Int32Array(CARS * 2)), uWorld: v(new THREE.Vector2()), uNodes: v(0), uFrame: v(0), uCarM: v(many(() => new THREE.Matrix4())), uCarP: v(many(() => new THREE.Matrix4())), uPrevVP: v(new THREE.Matrix4()), uTint: v(many(() => new THREE.Color(0.4, 0.02, 0.02))), uPal: v(Array.from({ length: 13 }, () => new THREE.Color(0.2, 0.2, 0.2))), uZ: v(new THREE.Vector4()), uHalf: v(new THREE.Vector2()), uHistOn: v(0) }
    this.head = `${LIGHT} ${TRACE(q.march)}`
    this.roadMat = new THREE.ShaderMaterial({
      uniforms: { ...shared, ...road.u, ...this.u }, vertexShader: 'attribute vec3 tangent3; attribute vec4 sd; varying vec3 vP, vN, vT; varying vec4 vS; varying float vZ; void main(){ vP = position; vN = normal; vT = tangent3; vS = sd; vec4 mv = viewMatrix * vec4(position, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: `${this.head} ${WATER_GLSL} varying float vZ; void main(){ float dist = vZ; if (dist > 260.0) { gl_FragColor = vec4(0.0); return; } Surf o = surface(dist); if (o.film < 0.02) { gl_FragColor = vec4(0.0); return; } vec3 V = normalize(uCamPos - vP); vec2 x = noise2(); if (dot(o.N, V) > 0.8) { gl_FragColor = vec4(pack(probe(reflect(-V, o.N), o.rough)), 1.0 + o.rough * 0.98); return; } vec3 R = lobe(V, o.N, o.rough, x); if (R.y < 0.02) R.y = 0.02 + abs(R.y) * 0.3; R = normalize(R); vec3 c = traceScene(vP + vec3(0.0, 0.03, 0.0), R, o.rough, x.y, -1); vec3 was = gHit >= 0 ? (uCarP[gHit] * (uCarInv[gHit] * vec4(vP, 1.0))).xyz : vP; gl_FragColor = settle(c, was, 1.0, o.rough, mix(0.7, 0.93, smoothstep(0.05, 0.3, o.rough))); }`,
    })
    for (const m of road.chunks) { const c = new THREE.Mesh(m.geometry, this.roadMat); c.renderOrder = 10; this.scene.add(c) }
    // smooth the noise along the streak direction: rough wet road smears reflections up and down, not sideways
    this.blur = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: v(null) }, vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: `uniform sampler2D t; void main(){ ivec2 p = ivec2(gl_FragCoord.xy), m = textureSize(t, 0) - 1; vec4 c = texelFetch(t, p, 0); float id = floor(c.a), ro = fract(c.a); if (id < 0.5) { for (int i = 0; i < 8; i++) { vec4 k = texelFetch(t, clamp(p + ivec2(i < 3 ? i - 1 : i == 3 ? -1 : i == 4 ? 1 : i - 6, i < 3 ? -1 : i < 5 ? 0 : 1), ivec2(0), m), 0); if (floor(k.a) > 1.5) { c = k; break; } } gl_FragColor = c; return; } if (id > 1.5 || ro < 0.06) { gl_FragColor = c; return; } vec3 s = c.rgb; float w = 1.0, sy = id > 1.5 ? 1.0 : 1.0 + ro * 7.0, sx = 0.6 + ro * 1.6;
      for (int j = -3; j <= 3; j++) for (int i = -1; i <= 1; i++) { if (i == 0 && j == 0) continue; ivec2 q = clamp(p + ivec2(round(float(i) * sx), round(float(j) * sy * 0.6)), ivec2(0), m); vec4 k = texelFetch(t, q, 0); if (floor(k.a) != id) continue; float g = exp(-float(j * j) * 0.13 - float(i * i) * 0.4); s += k.rgb * g; w += g; } gl_FragColor = vec4(s / w, c.a); }` })
    this.quad = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)), this.blur); this.quad.frustumCulled = false; this.qs = new THREE.Scene(); this.qs.add(this.quad); this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
    this.road = road; this.vp = new THREE.Matrix4()
  }
  finish(palette) {
    this.trees.pack(); this.u.uNodes.value = this.trees.nodes; const w = this.trees.parts[this.world]?.root ?? [0, 0]; this.u.uWorld.value.set(...w); palette.forEach((c, i) => this.u.uPal.value[i].setRGB(...c))
  }
  // cars: [{ m: Matrix4 world, type, tint }], the player first
  setCars(cars) {
    const s = this.shared, u = this.u, n = Math.min(CARS, cars.length); s.uCarN.value = n
    for (let i = 0; i < n; i++) { const c = cars[i]; u.uCarP.value[i].copy(c.fresh ? c.m : u.uCarM.value[i]); c.fresh = false; u.uCarM.value[i].copy(c.m); s.uCarInv.value[i].copy(c.m).invert(); const r = this.trees.parts[c.type]?.root ?? [0, 0]; u.uRoots.value.set(r, i * 2); u.uTint.value[i].copy(c.tint) }
  }
  resize(w, h) { const a = Math.max(8, Math.round(w * this.q.trace)), b = Math.max(8, Math.round(h * this.q.trace)); if (a === this.w && b === this.h) return; this.w = a; this.h = b; for (const t of [this.a, this.b, this.out]) t.setSize(a, b); this.road.u.uReflPx.value.set(a, b, 1 / w, 1 / h); this.fresh = true }
  render(cam, prev, prevVP) {
    const r = this.r, u = this.u, n = cam.near, f = cam.far; u.tPrev.value = prev.texture; u.tPrevD.value = prev.depthTexture; u.tHist.value = this.b.texture; u.uPrevVP.value.copy(prevVP); u.uHistOn.value = this.fresh ? 0 : 1; this.fresh = false; u.uFrame.value = ++this.frame; u.uHalf.value.set(this.w, this.h)
    if (r.capabilities.reversedDepthBuffer) u.uZ.value.set(n * f, n, f - n, 0); else u.uZ.value.set(n * f, f, n - f, 0)
    const old = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, ca = r.getClearAlpha(); r.shadowMap.autoUpdate = false; r.setClearAlpha(0); r.setRenderTarget(this.a); r.clear(); r.render(this.scene, cam); this.blur.uniforms.t.value = this.a.texture; r.setRenderTarget(this.out); r.render(this.qs, this.qc); r.setRenderTarget(old); r.setClearAlpha(ca); r.shadowMap.autoUpdate = auto
    this.road.u.tRefl.value = this.out.texture;[this.a, this.b] = [this.b, this.a]
  }
}
