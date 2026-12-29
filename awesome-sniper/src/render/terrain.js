// Ground drawn as a quadtree of one small grid. Each vertex slides onto its coarser neighbour before the switch, so there are no cracks or pops.
import * as THREE from 'three'
import { GROUND, LIGHT, NOISE } from './glsl.js'
const Q = 16, LEAF = 2, LEVELS = 15, ROOT = 32768, MAXN = 2600
export const LAYERS = ['forest', 'needles', 'grass', 'meadow', 'mud', 'road', 'gravel', 'scree', 'rock', 'cliff', 'moss', 'river']
// scans come from all over the world. Their measured average colour, the colour they should have in this valley, and how much of their own hue to keep
const TINT = [[0.298,0.255,0.119,0.098,0.082,0.046,0.75],[0.153,0.108,0.061,0.078,0.057,0.036,0.8],[0.326,0.241,0.105,0.108,0.118,0.044,0.55],[0.079,0.046,0.005,0.128,0.118,0.048,0.35],[0.14,0.099,0.035,0.092,0.073,0.05,0.5],[0.304,0.228,0.152,0.215,0.19,0.155,0.7],[0.431,0.411,0.355,0.175,0.163,0.142,0.8],[0.08,0.077,0.01,0.058,0.068,0.022,0.6],[0.236,0.147,0.082,0.2,0.186,0.168,0.5],[0.215,0.091,0.03,0.185,0.175,0.163,0.2],[0.165,0.16,0.102,0.15,0.152,0.126,0.8],[0.199,0.158,0.109,0.155,0.145,0.125,0.6]], V3 = (a) => `vec3(${a.map((v) => v.toFixed(3)).join(', ')})`
const FRAG = `
  varying vec3 vP; varying float vView; uniform highp sampler2DArray tCol, tNrm;
  ${NOISE} ${GROUND} ${LIGHT}
  vec2 gx, gy; // screen footprint, kept outside the branches
  const vec3 MEAN[12] = vec3[12](${TINT.map((t) => V3(t.slice(0, 3))).join(', ')}); const vec4 WANT[12] = vec4[12](${TINT.map((t) => `vec4(${t.slice(3).map((v) => v.toFixed(3)).join(', ')})`).join(', ')});
  vec3 tint(vec3 c, float l){ int i = int(l + 0.5); vec3 m = MEAN[i]; float k = dot(c, vec3(0.3, 0.55, 0.15)) / dot(m, vec3(0.3, 0.55, 0.15)); return WANT[i].rgb * mix(vec3(k), c / m, WANT[i].w); }
  struct S { vec3 c; float h; vec2 n; float r, o; };
  bool fine; S layer(float l, vec2 u, float s){ vec4 a = textureGrad(tCol, vec3(u * s, l), gx * s, gy * s), b = fine ? textureGrad(tNrm, vec3(u * s, l), gx * s, gy * s) : vec4(0.5, 0.5, 0.85, 0.85); return S(tint(a.rgb, l), a.a, vec2(b.x, 1.0 - b.y) * 2.0 - vec2(1.0), b.z, b.w); }
  // near and far copies at different sizes hide the tiling
  S rich(float l, vec2 u, float s, float k){ S a = layer(l, u, s); if (k > 0.05) { vec2 v = vec2(u.x * 0.8 - u.y * 0.6, u.x * 0.6 + u.y * 0.8); vec4 q = textureGrad(tCol, vec3(v * s * 0.17, l), gx * s * 0.17, gy * s * 0.17); a.c = mix(a.c, tint(q.rgb, l), k * 0.65); a.h = mix(a.h, q.a, k * 0.5); a.n *= 1.0 - k * 0.6; } return a; }
  S over(S a, S b, float w){ float k = clamp((w - 0.5) * 1.9 + (b.h - a.h) * 0.9 + 0.5, 0.0, 1.0) * smoothstep(0.0, 0.2, w); return S(mix(a.c, b.c, k), mix(a.h, b.h, k), mix(a.n, b.n, k), mix(a.r, b.r, k), mix(a.o, b.o, k)); }
  void main(){
    vec2 p = vP.xz; float dist = vView, eq = dist * uLod; vec3 V = normalize(uCamPos - vP); bool inside = max(abs(p.x), abs(p.y)) < 2036.0; gx = dFdx(p); gy = dFdy(p); vec3 dpx = dFdx(vP), dpy = dFdy(vP);
    vec4 m = vec4(0.0), nb = vec4(0.0, 0.0, 0.8, 0.0); vec2 g; if (inside) { m = textureGrad(tMat, matUv(p), gx / 4096.0, gy / 4096.0); nb = textureGrad(tNorm, matUv(p), gx / 4096.0, gy / 4096.0); g = nb.xy; } else { vec3 fn = normalize(cross(dpy, dpx)); fn *= sign(fn.y); g = -fn.xz / max(fn.y, 0.08); }
    vec4 n1 = texture2D(tSoft, p / 171.0), n2 = texture2D(tSoft, p / 37.0 + 0.37), sf = texture2D(tSoft, p / 32.0 + 0.001953125), cr = texture2D(tCrag, p / 96.0 + 0.001953125); float a1 = n1.r, a2 = n2.r;
    if (!inside) { // the land beyond: forest, alp, rock and old snow by height and steepness, painted broadly so no tile ever repeats
      vec4 c2 = texture2D(tCrag, p / 730.0 + 0.3), c3 = texture2D(tCrag, p / 197.0); float hi = smoothstep(900.0, 1500.0, vP.y), n = c2.r * 0.6 + c3.r * 0.4; g += (c2.gb * 3.4 * 0.7 + c3.gb * 3.4 * 0.45) * mix(0.25, 1.0, hi); float sl = length(g), y = vP.y + a1 * 150.0 + n * 170.0; vec3 N = normalize(vec3(-g.x, 1.0, -g.y));
      float rk = smoothstep(0.7, 1.05, sl + n * 0.5 + (y - 1600.0) * 0.0006), wd = smoothstep(1500.0, 1330.0, y) * smoothstep(1.35, 0.9, sl) * smoothstep(-0.55, -0.2, a1 + n * 0.8), sn = smoothstep(2150.0, 2500.0, y + 300.0 * dot(N.xz, vec2(0.0, -1.0))) * smoothstep(1.05, 0.6, sl);
      vec3 c = mix(vec3(0.105, 0.108, 0.045), vec3(0.13, 0.118, 0.07), smoothstep(1300.0, 1900.0, y)); c = mix(c, vec3(0.17, 0.162, 0.152) * (0.75 + 0.7 * (n + 0.2) + 0.15 * sin(vP.y * 0.06 + n * 6.0)), rk); float t = vn(p * 0.07) * 0.6 + vn(p * 0.19) * 0.4; c = mix(c, vec3(0.022, 0.032, 0.017) * (0.5 + 1.2 * t), wd); N = normalize(mix(N, normalize(N + vec3(t - 0.5, 0.0, vn(p.yx * 0.11) - 0.5)), wd)); c = mix(c, vec3(0.72, 0.75, 0.8), sn);
      vec2 fs = farShade(vP, 0.0); float self = smoothstep(-0.05, 0.25, dot(N, uSunDir)); gl_FragColor = vec4(lightUp(vP, c, N, V, 0.95, 0.85, fs.x * self, 0.0), 1.0); return; }
    float wood = m.r, gr = m.g, rk = m.b, pt = m.a, wet = nb.w; g += sf.gb * 0.2 * (1.0 - 0.88 * pt) + cr.gb * 3.4 * rk; vec3 Ng = normalize(vec3(-g.x, 1.0, -g.y)); float slope = length(g), far = smoothstep(9.0, 70.0, eq); fine = eq < 75.0;
    // open ground: grass and meadow in drifts, bare earth where it is thin
    float mw = smoothstep(-0.25, 0.3, a1 + a2 * 0.5); float ml = step(0.5, mw); S s = rich(2.0 + ml, p, mix(0.42, 0.36, ml), far); float fl = smoothstep(0.22, 0.6, wood);
    if (fl > 0.01) { float nd = a2 + a1 * 0.6, lo = step(nd, 0.11), fw = lo > 0.5 ? smoothstep(-0.22, 0.05, nd) : smoothstep(0.17, 0.42, nd); S f = rich(lo > 0.5 ? 0.0 : 1.0, p, 0.4, far); if (fw > 0.05) f = over(f, rich(lo > 0.5 ? 1.0 : 7.0, p, 0.4, far), fw); s = over(s, f, fl); }
    if (wet > 0.03) { s = over(s, rich(7.0, p, 0.45, far), smoothstep(0.05, 0.42, wet + a2 * 0.12) * 0.75); s = over(s, rich(11.0, p, 0.3, far), smoothstep(0.42, 0.72, wet + a2 * 0.12)); }
    float bare = smoothstep(0.34, 0.08, gr + a2 * 0.2) * (1.0 - fl) * (1.0 - rk) * (1.0 - wet); if (bare > 0.02) { float gv = smoothstep(0.05, 0.42, a1 + a2 * 0.25); S e = rich(gv > 0.9 ? 6.0 : 4.0, p, 0.4, far); if (gv > 0.05 && gv <= 0.9) e = over(e, rich(6.0, p, 0.4, far), gv); s = over(s, e, bare * 0.72); }
    if (pt > 0.02) { S r1 = rich(5.0, p, 0.38, far); float mud = smoothstep(-0.1, 0.35, a2 + uWetness * 0.3); if (mud > 0.02) r1 = over(r1, rich(4.0, p, 0.4, far), mud * 0.62); s = over(s, r1, smoothstep(0.12, 0.75, pt)); }
    float sc = smoothstep(0.1, 0.4, rk + a2 * 0.1) * (1.0 - smoothstep(0.75, 1.0, rk)); if (sc > 0.02) s = over(s, rich(11.0, p, 0.27, far), sc);
    vec3 N = normalize(vec3(-g.x + s.n.x * 0.9, 1.0, -g.y + s.n.y * 0.9)), c = s.c; float ro = s.r, ao = s.o;
    // hard rock, projected from the side so cliffs keep their grain
    float rw = smoothstep(0.4, 0.72, rk + (cr.r + 0.12) * 0.35 + (slope - 0.9) * 0.18);
    if (rw > 0.01) { vec3 bl = pow(abs(Ng), vec3(6.0)); bl /= bl.x + bl.y + bl.z; vec3 col = vec3(0.0); vec2 nn = vec2(0.0); float hh = 0.0, rr = 0.0; vec3 dn = vec3(0.0); float s1 = 0.19, s2 = 0.031, kf = mix(0.35, 0.8, far);
      if (bl.x > 0.03) { vec2 u = vP.zy * vec2(1.0, -1.0), a = dpx.zy * vec2(1.0, -1.0), b = dpy.zy * vec2(1.0, -1.0); vec4 q = textureGrad(tCol, vec3(u * s1, 9.0), a * s1, b * s1), q2 = textureGrad(tCol, vec3(u * s2, 9.0), a * s2, b * s2), t = textureGrad(tNrm, vec3(u * s1, 9.0), a * s1, b * s1); col += tint(mix(q.rgb, q2.rgb, kf), 9.0) * bl.x; dn += vec3(0.0, t.y * 2.0 - 1.0, t.x * 2.0 - 1.0) * bl.x; rr += t.z * bl.x; hh += q.a * bl.x; }
      if (bl.z > 0.03) { vec2 u = vP.xy * vec2(1.0, -1.0), a = dpx.xy * vec2(1.0, -1.0), b = dpy.xy * vec2(1.0, -1.0); vec4 q = textureGrad(tCol, vec3(u * s1, 9.0), a * s1, b * s1), q2 = textureGrad(tCol, vec3(u * s2, 9.0), a * s2, b * s2), t = textureGrad(tNrm, vec3(u * s1, 9.0), a * s1, b * s1); col += tint(mix(q.rgb, q2.rgb, kf), 9.0) * bl.z; dn += vec3(t.x * 2.0 - 1.0, t.y * 2.0 - 1.0, 0.0) * bl.z; rr += t.z * bl.z; hh += q.a * bl.z; }
      if (bl.y > 0.03) { float rl = a2 > 0.0 ? 10.0 : 8.0; vec4 q = textureGrad(tCol, vec3(p * s1, rl), gx * s1, gy * s1), q2 = textureGrad(tCol, vec3(p * s2, rl), gx * s2, gy * s2), t = textureGrad(tNrm, vec3(p * s1, rl), gx * s1, gy * s1); col += tint(mix(q.rgb, q2.rgb, kf), rl) * bl.y; dn += vec3(t.x * 2.0 - 1.0, 0.0, 1.0 - t.y * 2.0) * bl.y; rr += t.z * bl.y; hh += q.a * bl.y; }
      float strata = 0.88 + 0.24 * sin(vP.y * 0.42 + cr.r * 7.0 + a1 * 5.0); col *= strata * mix(vec3(0.97, 0.985, 1.01), vec3(1.05, 1.0, 0.93), smoothstep(-0.3, 0.4, a1)); float ledge = smoothstep(0.72, 0.9, Ng.y + (hh - 0.5) * 0.3 + a2 * 0.12) * 0.75; float k = clamp(rw * 1.6 + (hh - s.h) * 0.6 - ledge * 0.9, 0.0, 1.0); c = mix(c, col, k); N = normalize(mix(N, normalize(Ng + dn * 0.9), k)); ro = mix(ro, rr, k); ao = mix(ao, mix(0.55, 1.0, hh), k); }
    c *= 0.86 + 0.22 * smoothstep(-0.5, 0.5, a1) + 0.12 * a2; c = mix(c, c * vec3(1.12, 1.03, 0.78), smoothstep(0.1, 0.5, a1) * (1.0 - fl) * 0.7);
    float w = clamp(uWetness + smoothstep(0.35, 0.7, wet) * 0.7, 0.0, 1.0) * (1.0 - 0.5 * fl); c *= mix(vec3(1.0), vec3(0.52, 0.5, 0.48), w); ro = mix(ro, 0.35, w * 0.75); float pud = uWetness * smoothstep(0.35, 0.8, pt) * smoothstep(0.1, -0.35, sf.r + s.h * 0.5 - 0.35) * smoothstep(0.35, 0.1, slope); N = normalize(mix(N, vec3(0.0, 1.0, 0.0), pud)); ro = mix(ro, 0.06, pud);
    float vis = sunVis(vP, Ng, 0.0); ao *= inside ? nb.z : 0.75; gl_FragColor = vec4(max(lightUp(vP, c, N, V, ro, ao, vis, 0.0), 0.0), 1.0);
  }`
export class TerrainMesh {
  constructor(ground, G, q) {
    this.ground = ground; this.r0 = q.lod; const n = Q + 1, pos = new Float32Array(n * n * 3), idx = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.set([i, 0, j], (i + j * n) * 3); for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = i + j * n, b = a + 1, c = a + n, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b) }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); this.inst = new Float32Array(MAXN * 4); this.attr = new THREE.InstancedBufferAttribute(this.inst, 4); this.attr.usage = THREE.DynamicDrawUsage; g.setAttribute('node', this.attr); this.geo = g
    this.u = { ...ground.u, ...G, uEye: { value: new THREE.Vector4() }, uR0: { value: q.lod } }
    const vert = `attribute vec4 node; uniform vec4 uEye; uniform float uR0; varying vec3 vP; varying float vView; ${GROUND}
      void main(){ float sp = node.z / ${Q}.0; vec2 q = position.xz, p = node.xy + q * sp; float d = length(vec3(p - uEye.xz, uEye.w)), r = uR0 * node.z / ${LEAF.toFixed(1)}, k = clamp((d - r * 0.62) / (r * 0.34), 0.0, 1.0); q -= fract(q * 0.5) * 2.0 * k; p = node.xy + q * sp;
        float y = groundHeight(p, sp * (1.0 + k)); vP = vec3(p.x, y, p.y); vec4 e = viewMatrix * vec4(vP, 1.0); vView = -e.z; gl_Position = projectionMatrix * e; }`
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert, fragmentShader: FRAG }); this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 50; this.fr = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.box = new THREE.Box3()
  }
  // zoom > 1 brings distant ground up to the detail it deserves through glass
  view(v) {
    const cam = v.cam, e = this.u.uEye.value, x = cam.position.x, z = cam.position.z, T = this.ground.T, gy = T.inside(x, z) ? T.base(x, z) : cam.position.y - 200, agl = Math.max(0, cam.position.y - gy - 4) * 0.8; e.set(x, cam.position.y, z, agl)
    this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m4, cam.coordinateSystem, cam.reversedDepth); let n = 0; const A = this.inst, mm = this.ground.mm, r0 = this.r0 * Math.max(1, Math.min(9, v.zoom * 0.42)), box = this.box, fr = this.fr; this.u.uR0.value = r0
    const visit = (nx, nz, size, lv) => {
      const k = Math.min(10, Math.max(0, lv - 4)), M = mm[k], cell = 32 * 2 ** k, i = Math.min(M.n - 1, Math.max(0, Math.floor((nx + 16384) / cell))), j = Math.min(M.n - 1, Math.max(0, Math.floor((nz + 16384) / cell))), q = i + j * M.n; box.min.set(nx, M.lo[q], nz); box.max.set(nx + size, M.hi[q], nz + size); if (!fr.intersectsBox(box)) return
      const dx = Math.max(nx - x, 0, x - nx - size), dz = Math.max(nz - z, 0, z - nz - size), d = Math.sqrt(dx * dx + dz * dz + agl * agl); if (lv === 0 || d > r0 * 2 ** (lv - 1)) { if (n < MAXN) { A[n * 4] = nx; A[n * 4 + 1] = nz; A[n * 4 + 2] = size; A[n * 4 + 3] = lv; n++ } return }
      const h = size / 2, a = x < nx + h ? 0 : h, b = z < nz + h ? 0 : h; visit(nx + a, nz + b, h, lv - 1); visit(nx + h - a, nz + b, h, lv - 1); visit(nx + a, nz + h - b, h, lv - 1); visit(nx + h - a, nz + h - b, h, lv - 1) } // nearest first, so hidden ground is never shaded
    visit(-ROOT / 2, -ROOT / 2, ROOT, LEVELS - 1); this.geo.instanceCount = n; this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, n * 4); this.attr.needsUpdate = true; this.nodes = n
  }
}
