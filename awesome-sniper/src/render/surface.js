// One material for everything built by people: walls, roofs, machines, rifles. Scanned surfaces from a stack, tinted, worn and wetted.
import * as THREE from 'three'
import { stack } from './assets.js'
import { GROUND, LIGHT, NOISE } from './glsl.js'
import { MATS, PLAIN } from './shapes.js'

// mean colour of each scan, so a tint means the colour you get
export const SCAN = `
  uniform sampler2DArray tWall, tWallN;
  struct Surf { vec3 c; float h, ro, ao; vec2 n; };
  Surf scan(float l, vec2 u, float s){ vec4 a = texture(tWall, vec3(u / s, l)), b = texture(tWallN, vec3(u / s, l)); Surf o; o.c = a.rgb; o.h = a.a; o.n = b.xy * 2.0 - 1.0; o.ro = b.z; o.ao = b.w; return o; }`
// brightness and how much of the scan's own hue to keep, so a tint gives a believable colour
const GAIN = [1, 1, 2.3, 1, 0.85, 1, 0.8, 2.6, 1, 1, 1, 1.5, 1, 1.7], KEEP = [1, 1, 0.42, 1, 0.75, 1, 0.52, 0.7, 1, 1, 1, 0, 1, 0]
const SIZE = [2.2, 2.2, 1.8, 1.5, 1.6, 1.4, 1.5, 1.4, 1.1, 1.2, 0.9, 0.5, 0.5, 0.5]
export async function walls(engine) { const r = engine.r; engine.G.tWall = { value: await stack(r, MATS.map((n) => `tex/${n}`), 512, { srgb: true, aniso: 3 }) }; engine.G.tWallN = { value: await stack(r, MATS.map((n) => `tex/${n}_n`), 512, { aniso: 2 }) } }
const VERT = (inst, near) => `
  attribute vec4 tint; attribute float mat; ${inst ? 'attribute vec4 iA, iB, iC, iT;' : ''} varying vec3 vP, vN, vL; varying vec2 vUv; varying vec4 vT; varying float vM; ${near ? 'uniform mat4 uAt;' : ''}
  void main(){ vec3 p = position, n = normal; ${inst ? 'mat3 R = mat3(iA.xyz, iB.xyz, iC.xyz); p = R * p + vec3(iA.w, iB.w, iC.w); n = normalize(R * n);' : near ? 'p = (uAt * vec4(p, 1.0)).xyz; n = mat3(uAt) * n;' : ''} vP = p; vN = n; vL = position; vUv = uv; vT = vec4(tint.rgb${inst ? ' * iT.rgb' : ''}, tint.a${inst ? ' * iT.a' : ''}); vM = mat; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`
const FRAG = `
  varying vec3 vP, vN, vL; varying vec2 vUv; varying vec4 vT; varying float vM; uniform float uNear, uGlow; ${NOISE} ${GROUND} ${LIGHT} ${SCAN} uniform float uSize[14], uGain[14], uKeep[14];
  void main(){
    int m = int(vM + 0.5); vec3 N = normalize(vN), V = normalize(uCamPos - vP), alb = vT.rgb; float ro = 0.8, ao = vT.a, metal = 0.0, spec = 0.0; if (!gl_FrontFacing) N = -N;
    vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 ux = dFdx(vUv), uy = dFdy(vUv); float det = ux.x * uy.y - ux.y * uy.x; vec3 T = normalize((dx * uy.y - dy * ux.y) * sign(det) + 1e-7), B = normalize((dy * ux.x - dx * uy.x) * sign(det) + 1e-7);
    if (m < ${MATS.length}) { Surf s = scan(vM, vUv, uSize[m]); alb = mix(vec3(dot(s.c, vec3(0.3, 0.55, 0.15))), s.c, uKeep[m]) * uGain[m] * vT.rgb; ro = s.ro; ao *= mix(1.0, s.ao, 0.8); N = normalize(N + (T * s.n.x + B * s.n.y) * 1.15); if (m == 5 || m == 8 || m == 9) metal = 0.25; if (vP.y > -1e5 && uNear < 0.5) { float g = vP.y - baseHeight(vP.xz); alb *= mix(vec3(0.62, 0.58, 0.5), vec3(1.0), smoothstep(-0.1, 0.9 + s.h * 0.8, g)); } alb *= 0.82 + 0.36 * vn(vP.xz * 0.7 + vP.y * 0.9); }
    else if (m == ${PLAIN + 3}) { gl_FragColor = vec4(vT.rgb * uGlow * 6.0, 1.0); return; }
    else if (m == ${PLAIN + 1}) { ro = 0.06; alb *= 0.05; spec = 1.0; ao *= 0.6; }
    else { float w = vn(vL.xy * 90.0 + vL.z * 70.0) * 0.6 + vn(vL.zy * 260.0) * 0.4; ro = m == ${PLAIN + 2} ? 0.34 + w * 0.12 : 0.55 + w * 0.12; metal = m == ${PLAIN + 2} ? 1.0 : 0.0; alb *= 0.9 + 0.2 * w; N = normalize(N + (T * (w - 0.5) + B * (vn(vL.xz * 240.0) - 0.5)) * 0.05); }
    float wet = uWetness * smoothstep(-0.2, 0.7, N.y + 0.35) * vT.a; alb *= mix(1.0, 0.6, wet * step(vM, ${MATS.length}.0)); ro = mix(ro, 0.16, wet * 0.75);
    float h = uNear > 0.5 ? 0.6 : max(vP.y - baseHeight(vP.xz), 0.0); ao *= skyOpen(vP.xz, h); float vis = sunVis(vP, normalize(vN) * (gl_FrontFacing ? 1.0 : -1.0), h) * smoothstep(0.02, 0.35, vT.a);
    vec3 c = lightUp(vP, alb * (1.0 - metal * 0.75), N, V, ro, ao, vis, 0.0); if (metal > 0.0 || spec > 0.0) { vec3 H = normalize(uSunDir + V), R = reflect(-V, N); float a2 = ro * ro; a2 *= a2; float nh = max(dot(N, H), 0.0), q = nh * nh * (a2 - 1.0) + 1.0; vec3 F = mix(vec3(0.04 + 0.5 * pow(1.0 - max(dot(N, V), 0.0), 4.0)), alb * 1.6 + 0.02, metal); vec3 env = textureLod(tSky, skyUv(vec3(R.x, abs(R.y) * 0.9 + 0.05, R.z)), ro * 5.0).rgb * mix(0.35, 1.0, smoothstep(-0.3, 0.3, R.y)); c += F * (env * ao * (1.0 - ro * 0.6) + uSunCol * vis * max(dot(N, uSunDir), 0.0) * min(a2 / (3.14 * q * q) * 0.25, 12.0)); }
    gl_FragColor = vec4(c, 1.0); }`
// pane: window glass one can see through, more mirror than window at a slant
export function surface(engine, { inst = false, near = false, pane = false } = {}) { return new THREE.ShaderMaterial({ ...(pane ? { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } : {}), uniforms: { ...engine.G, ...engine.ground.u, uSize: { value: SIZE }, uGain: { value: GAIN }, uKeep: { value: KEEP }, uNear: { value: near ? 1 : 0 }, uGlow: { value: 1 }, uAt: { value: new THREE.Matrix4() } }, vertexShader: VERT(inst, near), fragmentShader: pane ? FRAG.replace(/gl_FragColor = vec4\(c, 1\.0\); }$/, 'float k = 0.16 + 0.75 * pow(1.0 - max(dot(N, V), 0.0), 3.0); gl_FragColor = vec4(c * (0.45 + k), k); }') : FRAG, side: THREE.DoubleSide }) }
export function shade(inst = false) { return new THREE.ShaderMaterial({ vertexShader: `${inst ? 'attribute vec4 iA, iB, iC;' : ''} void main(){ vec3 p = position; ${inst ? 'p = mat3(iA.xyz, iB.xyz, iC.xyz) * p + vec3(iA.w, iB.w, iC.w);' : ''} gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }`, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide }) }
// many copies of one small thing: rifles in hands, crates, shells. set(i, matrix elements, tint)
export class Copies {
  constructor(engine, geo, max, { cast = true, glow = 1 } = {}) { const g = (this.geo = new THREE.InstancedBufferGeometry()); for (const k of ['position', 'normal', 'uv', 'tint', 'mat']) g.setAttribute(k, geo.getAttribute(k)); g.setIndex(geo.index); this.max = max; this.a = {}; for (const k of ['iA', 'iB', 'iC', 'iT']) { this.a[k] = new THREE.InstancedBufferAttribute(new Float32Array(max * 4).fill(k === 'iT' ? 1 : 0), 4); this.a[k].setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, this.a[k]) } g.instanceCount = 0; const m = surface(engine, { inst: true }); m.uniforms.uGlow.value = glow; this.object = new THREE.Mesh(g, m); this.object.frustumCulled = false; if (cast) { this.caster = new THREE.Mesh(g, shade(true)); this.caster.frustumCulled = false } }
  // e: column-major 4x4
  set(i, e, t = null, sc = 1) { const { iA, iB, iC, iT } = this.a, k = i * 4; iA.array.set([e[0] * sc, e[1] * sc, e[2] * sc, e[12]], k); iB.array.set([e[4] * sc, e[5] * sc, e[6] * sc, e[13]], k); iC.array.set([e[8] * sc, e[9] * sc, e[10] * sc, e[14]], k); if (t) iT.array.set(t, k) }
  count(n) { this.geo.instanceCount = n; this.object.visible = n > 0; if (this.caster) this.caster.visible = n > 0; for (const k of ['iA', 'iB', 'iC', 'iT']) this.a[k].needsUpdate = true }
}
