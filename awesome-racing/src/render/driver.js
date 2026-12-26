// The person at the wheel: a skinned figure in race kit, posed every frame so the hands stay on the rim and the feet on the pedals.
import * as THREE from 'three'
import { LIGHT, LIT_PARS, LIT_VERT, SHADOW_OUT, lightUniforms } from './light.js'
import { BASE } from './assets.js'
import { clamp, damp, smooth } from '../sim/noise.js'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), UP = V(0, 1, 0), X = V(1, 0, 0)
const VERT = (depth) => /* glsl */ `${depth ? '' : LIT_VERT} attribute vec4 aBone, aWeight, aPart; uniform vec4 uBone[BONES * 3]; uniform float uHide;
  varying vec3 vP, vN, vR, vRn; varying vec4 vI;
  void main(){ vRn = normal; vec4 q = vec4(position, 1.0); vec3 p = vec3(0.0), n = vec3(0.0); for (int k = 0; k < 4; k++) { float w = aWeight[k]; if (w <= 0.0) continue; int b = int(aBone[k] + 0.5) * 3; vec4 r0 = uBone[b], r1 = uBone[b + 1], r2 = uBone[b + 2]; p += w * vec3(dot(r0, q), dot(r1, q), dot(r2, q)); n += w * vec3(dot(r0.xyz, normal), dot(r1.xyz, normal), dot(r2.xyz, normal)); }
    vR = position; vec3 w = (modelMatrix * vec4(p, 1.0)).xyz; n = normalize(mat3(modelMatrix) * n); vP = w; vN = n; vI = vec4(aPart.x, aPart.z / 255.0, p.y, p.z); vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv;
    ${depth ? '' : `if (uHide > 0.5 && ((aPart.x > 2.5 && aPart.x < 5.5) || aPart.x > 7.5 && position.y > HEADY || (aPart.x < 0.5 && position.y > HEADY - 0.03 && abs(position.x) < 0.12))) gl_Position = vec4(9.0, 9.0, 9.0, 1.0); ${SHADOW_OUT}`} }`
// parts: 0 suit, 1 gloves, 2 shoes, 3 helmet, 4 visor, 5 neck brace, 6 belts, 7 buckle, 8 neck, 9 cuffs and fittings
const FRAG = /* glsl */ `${LIT_PARS} ${LIGHT} varying vec3 vP, vN, vR, vRn; varying vec4 vI; uniform vec3 uSuit, uSuit2, uHelm, uHelm2; uniform float uStyle, uHide, uDash;
  vec2 flat2(vec3 p){ vec3 a = abs(vRn); return a.x > max(a.y, a.z) ? p.zy : a.y > a.z ? p.xz : p.xy; }
  void main(){
    int id = int(vI.x + 0.5); vec3 N = normalize(vN), V = normalize(uCamPos - vP), L = uSunDir, R3 = vR; if (dot(N, V) < -0.2) N = -N; vec3 Ng = N; float ao = vI.y, dist = distance(uCamPos, vP), near = smoothstep(4.0, 0.7, dist), x = abs(R3.x), rough = 0.85, coat = 0.0, metal = 0.0, sheen = 0.0; vec3 alb = vec3(0.02);
    if (id == 0) { // quilted nomex: side panels, piping, epaulettes, a seam down each limb
      bool arm = x > 0.21, leg = R3.y < CROTCH; float side = arm ? smoothstep(0.004, 0.0, R3.z + 0.03 + 0.12 * (x - 0.2)) : leg ? smoothstep(0.0, 0.004, x - 0.14 - 0.02 * smoothstep(0.5, 0.9, R3.y)) : smoothstep(0.0, 0.004, x - 0.125 - 0.05 * smoothstep(0.0, 0.22, abs(R3.y - WAIST - 0.12))); float yoke = arm || leg ? 0.0 : smoothstep(0.0, 0.004, R3.y - NECKY + 0.075 + 0.25 * max(x - 0.05, 0.0));
      alb = mix(uSuit, uSuit2, max(side, yoke)); float pipe = arm || leg ? 0.0 : smoothstep(0.007, 0.004, abs(x - 0.131 - 0.05 * smoothstep(0.0, 0.22, abs(R3.y - WAIST - 0.12)))) * (1.0 - yoke); alb = mix(alb, vec3(0.62), pipe * 0.8); if (!leg && !arm && abs(R3.y - WAIST) < 0.021) alb = uSuit2 * 0.8; if (arm && x < 0.29 && R3.z > -0.02) alb = mix(alb, vec3(0.62), smoothstep(0.005, 0.003, abs(x - 0.262)));
      vec2 q = flat2(R3); vec2 c = fract(q * 46.0) - 0.5; float stitch = min(abs(c.x + c.y), abs(c.x - c.y)), puff = smoothstep(0.0, 0.3, stitch); vec2 w = abs(fract(q * 950.0) - 0.5); alb *= mix(1.0, (0.72 + 0.28 * puff) * (0.88 + 0.35 * abs(w.x - w.y)), near); N = normalize(N + (vnoise(q * 340.0) - 0.5) * 0.1 * near); sheen = 0.2;
    } else if (id == 1) { alb = mix(vec3(0.02), uSuit2 * 0.6 + 0.01, 0.35); vec2 q = flat2(R3), k = fract(q * 210.0) - 0.5; alb *= mix(1.0, 0.72 + 0.4 * smoothstep(0.34, 0.2, length(k)), near); N = normalize(N + (vnoise(q * 600.0) - 0.5) * 0.12 * near); rough = 0.75; sheen = 0.15; }
    else if (id == 2) { alb = mix(vec3(0.02), uSuit, smoothstep(0.006, 0.0, abs(R3.y - 0.07) - 0.012) * 0.8); rough = 0.6; if (R3.y < 0.01) alb = vec3(0.015); }
    else if (id == 3) { // helmet paint: a crown stripe and a band that sweeps up from the chin
      float a = R3.x, h = R3.y - HEADY, z = R3.z, s; if (uStyle < 0.5) s = max(smoothstep(0.002, 0.0, abs(a) - 0.028), smoothstep(0.002, 0.0, abs(h + 0.075 + 0.55 * (z - 0.05)) - 0.017)); else if (uStyle < 1.5) s = smoothstep(0.0, 0.002, h - 0.02 - 0.9 * (z - 0.03) * (z - 0.03) * 12.0); else s = max(smoothstep(0.002, 0.0, abs(abs(a) - 0.05) - 0.012), smoothstep(0.0, 0.002, -0.07 - h)); alb = mix(uHelm, uHelm2, s); rough = 0.35; coat = 1.0; }
    else if (id == 4) { alb = vec3(0.006); rough = 0.05; coat = 1.0; float t = dot(N, V); alb += (0.5 + 0.5 * cos(vec3(0.0, 2.1, 4.2) + t * 7.0 + vR.y * 14.0)) * 0.02; metal = 0.0; }
    else if (id == 5) { vec2 g = vec2(R3.x + R3.z, R3.y) * 260.0; float w = mod(floor(g.x) + floor(g.y), 4.0) < 2.0 ? 1.0 : 0.55; alb = vec3(0.02) * mix(0.75, w, near); rough = 0.3; coat = 0.8; }
    else if (id == 6) { alb = uSuit2.r + uSuit2.g + uSuit2.b < 0.12 ? vec3(0.35, 0.012, 0.01) : vec3(0.018); float w = sin(R3.y * 2600.0) * 0.5 + 0.5; alb *= mix(1.0, 0.75 + 0.4 * w, near); rough = 0.55; sheen = 0.15; }
    else if (id == 7) { alb = vec3(0.5, 0.49, 0.47); metal = 1.0; rough = 0.28; }
    else if (id == 8) { alb = vec3(0.018); }
    else { alb = vec3(0.02); rough = 0.9; }
    // light falls off towards the floor of the cabin
    float cab = mix(0.1, 0.62, smoothstep(0.25, 0.95, vI.z)); ao *= cab;
    float ndl = max(dot(N, L), 0.0), vis = ndl > 0.0 || coat > 0.0 ? sunVis(vP + Ng * 0.006) : 0.0, ndv = max(dot(N, V), 0.03); vec3 H = normalize(L + V), amb = skyLight(N) * ao, sp, lamp = lampLight(vP, N, V, 0.4, sp) * cab * 0.1 + vec3(1.0, 0.7, 0.42) * uNight * 0.3 / max(uKey * 2.0, 0.5) * exp(-2.2 * abs(uDash - vI.w)) * uHide; float a = max(rough * rough, 0.01);
    vec3 F0 = mix(vec3(0.04), alb, metal), c = alb * (1.0 - metal) * (uSunCol * vis * (ndl + sheen * 0.15) * 0.3183 + amb + lamp) + alb * sheen * pow(1.0 - ndv, 3.0) * (amb + uSunCol * vis * ndl * 0.3) * 1.5; c += uSunCol * vis * ndl * min(ggx(max(dot(N, H), 0.0), ndv, max(ndl, 0.02), a), 40.0) * F0;
    if (rough < 0.7) c += probe(reflect(-V, N), rough) * mix(vec3(0.03), F0, metal) * ao;
    if (coat > 0.0) { float F = fresnel(max(dot(Ng, V), 0.02), 0.045) * coat; float cl = max(dot(Ng, L), 0.0); c = c * (1.0 - F) + probe(reflect(-V, Ng), 0.04) * F * cab * 1.3 + uSunCol * vis * cl * min(ggx(max(dot(Ng, H), 0.0), ndv, max(cl, 0.02), 0.004), 700.0) * F; }
    gl_FragColor = vec4(outc(c), 0.0); }`

export class DriverModel {
  static async load() {
    const r = await fetch(`${BASE}driver.bin`), b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), n = new DataView(b).getUint32(0, true), m = new DriverModel(); m.meta = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); let o = 4 + n
    m.lods = m.meta.meshes.map((q) => { const g = new THREE.BufferGeometry(), take = (T, k) => { const a = new T(b, o, k); o += a.byteLength; return a }, v = q.verts; g.setAttribute('position', new THREE.BufferAttribute(take(Float32Array, v * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(take(Int8Array, v * 4), 4, true)); g.setAttribute('aBone', new THREE.BufferAttribute(take(Uint8Array, v * 4), 4)); g.setAttribute('aWeight', new THREE.BufferAttribute(take(Uint8Array, v * 4), 4, true)); g.setAttribute('aPart', new THREE.BufferAttribute(take(Uint8Array, v * 4), 4)); g.setIndex(new THREE.BufferAttribute(take(Uint32Array, q.idx), 1)); return g })
    m.J = m.meta.joints.map((j) => V(...j)); m.id = Object.fromEntries(m.meta.bones.map((k, i) => [k, i])); return m
  }
}
export const KIT = { suit: [0.03, 0.035, 0.05], suit2: [0.42, 0.012, 0.01], helm: [0.62, 0.62, 0.6], helm2: [0.45, 0.01, 0.01], style: 0 }

// orthonormal frame from a main axis and a rough second one
const basis = (m, d, p, t1, t2) => { t1.copy(p).addScaledVector(d, -p.dot(d)).normalize(); t2.crossVectors(d, t1); return m.makeBasis(d, t1, t2) }

// fit: where this car puts its driver { eye, recline, wheel (centre), axis, rim, hold (angle of the hands above centre), pads: { throttle, brake, rest, clutch }, lever, slide }
export class DriverFigure {
  constructor(model, shared, fit, kit = KIT) {
    this.model = model; this.fit = fit; const n = model.meta.bones.length, M = model.meta, defs = (s) => s.replace('BONES', n).replaceAll('HEADY', M.eye[1].toFixed(3)).replaceAll('WAIST', M.waist.toFixed(3)).replaceAll('NECKY', M.neckY.toFixed(3)).replaceAll('CROTCH', M.crotch.toFixed(3))
    this.bones = Array.from({ length: n * 3 }, () => new THREE.Vector4()); this.u = { uBone: { value: this.bones }, uHide: { value: 0 }, uDash: { value: fit.dash ?? 1.3 }, uSuit: { value: V() }, uSuit2: { value: V() }, uHelm: { value: V() }, uHelm2: { value: V() }, uStyle: { value: 0 } }; this.dress(kit)
    this.mat = new THREE.ShaderMaterial({ uniforms: { ...lightUniforms(shared), ...this.u }, lights: true, vertexShader: defs(VERT(false)), fragmentShader: defs(FRAG) }); this.depth = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: defs(VERT(true)), fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }', side: THREE.DoubleSide })
    this.mesh = new THREE.Mesh(model.lods[0], this.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true; this.mesh.customDepthMaterial = this.depth; this.mesh.renderOrder = 3; this.mesh.onBeforeShadow = () => { this.mesh.geometry = model.lods[1] }; this.mesh.onAfterShadow = () => { this.mesh.geometry = this.now }; this.setLod(1)
    this.R = M.bones.map(() => Q()); this.P = M.bones.map(() => V()); this.t = Array.from({ length: 14 }, () => V()); this.m1 = new THREE.Matrix4(); this.m2 = new THREE.Matrix4(); this.q1 = Q(); this.q2 = Q(); this.q3 = Q(); this.lean = [0, 0]; this.look = [0, 0]; this.nod = 0; this.flick = [0, 0]; this.reach = 0; this.pro = { L: 0, R: 0 }
    // the axis points at the driver; `up` is the top of the wheel when it is straight
    this.axis = V(...fit.axis).normalize(); this.wc = V(...fit.wheel); this.up = V().crossVectors(X, this.axis).normalize(); this.left = V().crossVectors(this.axis, this.up).negate().normalize()
    if (this.left.x < 0) this.left.negate(); if (this.up.y < 0) this.up.negate()
    this.hands = [{ s: 'L', k: 1, at: fit.hold ?? 0.12, to: 0, t: 1 }, { s: 'R', k: -1, at: fit.hold ?? 0.12, to: 0, t: 1 }]; for (const h of this.hands) h.home = h.to = h.at
    this.root = V(); this.spine([0, 0], [0, 0], 0); const I = model.id, e = V(...M.eye).sub(model.J[I.head]).applyQuaternion(this.R[I.head]).add(this.P[I.head]); this.root.set(...fit.eye).sub(e)
  }
  dress(k) { const u = this.u; u.uSuit.value.set(...k.suit); u.uSuit2.value.set(...k.suit2); u.uHelm.value.set(...k.helm); u.uHelm2.value.set(...k.helm2); u.uStyle.value = k.style ?? 0 }
  setLod(k) { this.now = this.mesh.geometry = this.model.lods[Math.min(k, 1)]; this.mesh.visible = k < 2 }
  // place a bone at the end of its parent
  put(i) { const p = this.model.meta.parents[i], J = this.model.J; if (p < 0) { this.P[i].copy(this.root); return } this.P[i].copy(J[i]).sub(J[p]).applyQuaternion(this.R[p]).add(this.P[p]) }
  // trunk and head: reclined in the seat, chest lagging the hips a little, head level and leaning with the g
  spine(lean, look, nod) {
    const I = this.model.id, r = this.fit.recline, names = ['root', 'spine05', 'spine04', 'spine03', 'spine02', 'spine01', 'neck01', 'neck02', 'neck03', 'head'], bend = [1.25, 1.2, 1.08, 0.96, 0.84, 0.72, 0.42, 0.28, 0.14, 0.02], sway = [0, 0.05, 0.15, 0.3, 0.45, 0.6, 0.8, 1, 1.15, 1.3], e = (this.e ??= new THREE.Euler())
    names.forEach((n, k) => { const i = I[n], w = smooth(5, 9, k); this.R[i].setFromEuler(e.set(-r * bend[k] + lean[1] * sway[k] + (look[1] + nod) * w, look[0] * w, -lean[0] * sway[k], 'YXZ')); this.put(i) })
    for (const s of ['L', 'R']) { for (const [b, from] of [[`pelvis.${s}`, 'root'], [`clavicle.${s}`, 'spine01'], [`shoulder01.${s}`, 'spine01']]) { this.R[I[b]].copy(this.R[I[from]]); if (from === 'spine01') this.R[I[b]].premultiply(this.q1.setFromAxisAngle(UP, (s === 'L' ? -1 : 1) * ((this.fit.shoulders ?? 0.25) + (this.pro?.[s] ?? 0)))); this.put(I[b]) } }
  }
  // two bones from a fixed root to a target, bending towards a pole
  limb(a, a2, b, b2, end, target, pole, restPole) {
    const I = this.model.id, J = this.model.J, t = this.t, A = I[a], B = I[b], E = I[end]; this.put(A); const o = this.P[A], l1 = J[A].distanceTo(J[B]), l2 = J[B].distanceTo(J[E]), d = t[0].copy(target).sub(o), D = clamp(d.length(), Math.abs(l1 - l2) + 0.02, l1 + l2 - 0.004); d.normalize(); const c = clamp((l1 * l1 + D * D - l2 * l2) / (2 * l1 * D), -1, 1), pp = t[1].copy(pole).addScaledVector(d, -pole.dot(d)).normalize()
    const el = t[2].copy(o).addScaledVector(d, l1 * c).addScaledVector(pp, l1 * Math.sqrt(1 - c * c)), w = t[3].copy(o).addScaledVector(d, D), aim = (i, r0, d1) => { basis(this.m1, r0, restPole, t[6], t[7]); basis(this.m2, d1, pp, t[8], t[9]); this.R[i].setFromRotationMatrix(this.m2.multiply(this.m1.transpose())) }
    aim(A, t[4].copy(J[B]).sub(J[A]).normalize(), t[5].copy(el).sub(o).normalize()); this.R[I[a2]].copy(this.R[A]); this.put(I[a2]); this.put(B); aim(B, t[4].copy(J[E]).sub(J[B]).normalize(), t[5].copy(w).sub(el).normalize()); this.R[I[b2]].copy(this.R[B]); this.put(I[b2]); this.put(E)
  }
  // s: { hand, throttle, brake, g: [x, y, z], shift: -1 | 0 | 1 when a gear is being changed, lever }
  update(s, dt) {
    const I = this.model.id, M = this.model.meta, F = this.fit, t = this.t, g = s.g ?? [0, 1, 0]; dt = Math.min(dt, 0.05); this.lean[0] = damp(this.lean[0], clamp(g[0] * -0.045, -0.09, 0.09), 7, dt); this.lean[1] = damp(this.lean[1], clamp(-g[2] * 0.05, -0.05, 0.1), 7, dt); this.look[0] = damp(this.look[0], clamp((s.hand ?? 0) * 0.09, -0.4, 0.4), 5, dt); this.nod = damp(this.nod, clamp(-g[2] * 0.03, -0.05, 0.06), 8, dt); this.spine(this.lean, this.look, 0.03 + this.nod)
    // feet: right on the throttle or hovering, left on the brake or resting
    for (const [side, pad, press] of [['R', F.pads.throttle, s.throttle ?? 0], ['L', F.pads.brake, s.brake ?? 0]]) {
      const f = I[`foot.${side}`], tilt = -0.78 + press * 0.3, k = side === 'L' ? 1 : -1, yaw = this.q1.setFromAxisAngle(UP, k * (F.splay ?? 0.1) - Math.atan2(M.footDir[side][0], M.footDir[side][2])), foot = this.q2.setFromAxisAngle(X, tilt).multiply(yaw), ball = t[10].set(...M.footDir[side]).multiplyScalar(0.125); ball.y -= this.model.J[f].y - 0.012; ball.applyQuaternion(foot)
      const at = t[11].set(...pad); at.z += press * 0.045 - (press > 0.02 ? 0 : 0.012); at.sub(ball); const pole = t[12].set(k * (F.knees ?? 0.28), 1, 0.1), keep = this.q3.copy(foot); this.limb(`upperleg01.${side}`, `upperleg02.${side}`, `lowerleg01.${side}`, `lowerleg02.${side}`, `foot.${side}`, at, pole, t[13].set(0, 0, 1)); this.R[f].copy(keep)
    }
    // hands: carried round by the wheel until the arm would cross, then they let go and take a new hold
    const turn = s.hand ?? 0; if (s.shift && !this.was) this.flick[s.shift > 0 ? 1 : 0] = 1; this.was = s.shift; this.reach = damp(this.reach, s.lever ? 1 : 0, 14, dt)
    this.hands.forEach((h, i) => {
      const J = this.model.J, w = I[`wrist.${h.s}`], gp = M.grip[h.s], swing = h.at - h.k * turn; this.flick[i] = Math.max(0, this.flick[i] - dt * 6); const straight = Math.abs(turn) < 0.55 && Math.abs(h.at - h.home) > 0.18; if (h.t >= 1 && this.hands[1 - i].t >= 1 && (straight || swing > h.home + 1.35 || swing < h.home - 1.75)) { h.t = 0; h.from = h.at; h.to = straight ? h.home : h.home + h.k * turn + (swing > h.home ? -0.75 : 0.95) } if (h.t < 1) { h.t = Math.min(1, h.t + dt / 0.24); const e = smooth(0, 1, h.t); h.at = h.from + (h.to - h.from) * e } const off = h.t < 1 ? Math.sin(h.t * Math.PI) : 0
      const a = h.at - h.k * turn, r = t[4].copy(this.left).multiplyScalar(h.k * Math.cos(a)).addScaledVector(this.up, Math.sin(a)), tan = t[5].copy(this.left).multiplyScalar(-h.k * Math.sin(a)).addScaledVector(this.up, Math.cos(a)), C = t[10].copy(this.wc).addScaledVector(r, F.rim + off * 0.02).addScaledVector(this.axis, off * 0.05 + (F.dish ?? 0))
      // grip frame: thumb along the rim, palm to the centre, wrist a little outside
      const tip = (F.cock ?? 0.35) + this.flick[i] * 0.12, y = t[6].copy(this.axis).multiplyScalar(-Math.cos(tip)).addScaledVector(r, -Math.sin(tip)), palm = t[7].copy(r).multiplyScalar(-Math.cos(tip)).addScaledVector(this.axis, Math.sin(tip)); this.m2.makeBasis(tan, y, palm); this.m1.makeBasis(t[8].set(...gp.x), t[9].set(...gp.y), t[11].set(...gp.palm)); const q = (h.q ??= Q()); q.setFromRotationMatrix(this.m2.multiply(this.m1.transpose()))
      const target = t[11].copy(J[w]).sub(t[12].set(...gp.c)).applyQuaternion(q).add(C); if (h.s === 'R' && F.lever && this.reach > 0.01) target.lerp(t[12].set(...F.lever), smooth(0, 1, this.reach)); const A = I[`upperarm01.${h.s}`], B = I[`lowerarm01.${h.s}`], rest = (h.rest ??= V().copy(J[B]).sub(J[A]).sub(V().copy(J[w]).sub(J[A]).multiplyScalar(J[A].distanceTo(J[B]) / (J[A].distanceTo(J[B]) + J[B].distanceTo(J[w])))).normalize())
      this.limb(`upperarm01.${h.s}`, `upperarm02.${h.s}`, `lowerarm01.${h.s}`, `lowerarm02.${h.s}`, `wrist.${h.s}`, target, t[13].set(h.k * (F.elbow ?? 0.55), -1, -0.15), rest); this.R[w].copy(q); h.miss = this.P[w].distanceTo(target); this.pro[h.s] = clamp(this.pro[h.s] + (h.miss > 0.004 ? h.miss * 40 : -0.5) * dt, 0, 0.55)
      // the forearm shares the twist of the wrist
      const fore = this.R[B], d = t[4].copy(J[w]).sub(J[B]).normalize().applyQuaternion(fore), rel = this.q1.copy(q).multiply(this.q2.copy(fore).invert()), tw = 2 * Math.atan2(t[5].set(rel.x, rel.y, rel.z).dot(d), rel.w), k = tw > Math.PI ? tw - 2 * Math.PI : tw < -Math.PI ? tw + 2 * Math.PI : tw; this.R[I[`lowerarm02.${h.s}`]].copy(fore).premultiply(this.q2.setFromAxisAngle(d, k * 0.55)); fore.premultiply(this.q2.setFromAxisAngle(d, k * 0.15)); h.twist = k
    })
    const o = this.bones, m = this.m1, J = this.model.J; for (let i = 0; i < J.length; i++) { m.makeRotationFromQuaternion(this.R[i]); const e = m.elements, p = this.P[i], j = J[i]; for (let r = 0; r < 3; r++) { const a = e[r], b = e[r + 4], c = e[r + 8]; o[i * 3 + r].set(a, b, c, p.getComponent(r) - a * j.x - b * j.y - c * j.z) } }
  }
  dispose() { this.mat.dispose(); this.depth.dispose() }
}
