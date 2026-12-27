import * as THREE from 'three'
import { FOW, HEAD, NOISE, armyMat, share } from './mats.js'

// One instanced draw for every kind of model. Each frame the pools are emptied, filled again and sent off.
export class Pools {
  constructor(root) { this.root = root; this.map = new Map() }
  // make: builds the geometry the first time it is needed. grows: rises out of the ground as it is built.
  get(key, make, grows = 0) {
    let p = this.map.get(key); if (p) return p
    const base = make(), g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color', 'aPart', 'aPivot']) g.setAttribute(k, base.attributes[k])
    const { m, depth } = armyMat({ grows, scale: 1, height: grows ? base.boundingBox.max.y : 0 }), mesh = new THREE.Mesh(g, m); mesh.customDepthMaterial = depth; mesh.castShadow = mesh.receiveShadow = true; mesh.frustumCulled = false
    p = { g, m, depth, mesh, n: 0, cap: 0, tall: base.boundingBox.max.y }; this.size(p, 16); this.root.add(mesh); this.map.set(key, p); return p
  }
  size(p, cap) {
    const old = p.a; p.cap = cap; p.a = []
    for (const [i, k] of ['iPos', 'iAnim', 'iTint', 'iMisc'].entries()) { const arr = new Float32Array(cap * 4); if (old) arr.set(old[i].array); const at = new THREE.InstancedBufferAttribute(arr, 4); at.setUsage(THREE.DynamicDrawUsage); p.g.setAttribute(k, at); p.a.push(at) }
    p.g._maxInstanceCount = undefined; if (old) p.g.dispose()
  }
  begin() { for (const p of this.map.values()) p.n = 0 }
  put(p, x, y, z, hd, gait, turn, shot, move, col, flash, figs, frost, size, alpha) {
    if (p.n >= p.cap) this.size(p, p.cap * 2)
    const i = p.n++ * 4, [a, b, c, d] = p.a; a.array[i] = x; a.array[i + 1] = y; a.array[i + 2] = z; a.array[i + 3] = hd; b.array[i] = gait; b.array[i + 1] = turn; b.array[i + 2] = shot; b.array[i + 3] = move
    c.array[i] = col.r; c.array[i + 1] = col.g; c.array[i + 2] = col.b; c.array[i + 3] = flash; d.array[i] = figs; d.array[i + 1] = frost; d.array[i + 2] = size; d.array[i + 3] = alpha
  }
  flush() { for (const p of this.map.values()) { p.g.instanceCount = p.n; p.mesh.visible = p.n > 0; if (p.n) for (const a of p.a) { a.clearUpdateRanges(); a.addUpdateRange(0, p.n * 4); a.needsUpdate = true } } }
  dispose() { for (const p of this.map.values()) { p.g.dispose(); p.m.dispose(); p.depth.dispose() } }
}

// ---------------------------------------------------------------- marks on the ground
// Discs that follow the lie of the land: selection rings, ability areas, warnings. Pattern by kind.
export const MARK = { ring: 0, area: 1, warn: 2, dot: 3, range: 4, acid: 5, storm: 6, roots: 7, order: 8, cell: 9, bad: 10, aura: 11, flare: 12, capture: 13 }
export class Marks {
  constructor(root, cap = 900) {
    const R = 5, S = 28, pos = [0, 0, 0], idx = []; for (let r = 1; r <= R; r++) for (let i = 0; i < S; i++) { const a = (i / S) * Math.PI * 2; pos.push((Math.sin(a) * r) / R, 0, (Math.cos(a) * r) / R) }
    const v = (r, i) => (r === 0 ? 0 : 1 + (r - 1) * S + (i % S)); for (let r = 0; r < R; r++) for (let i = 0; i < S; i++) { if (r) idx.push(v(r, i), v(r + 1, i), v(r, i + 1)); idx.push(v(r + 1, i), v(r + 1, i + 1), v(r, i + 1)) }
    const g = (this.g = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx)
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.col = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); for (const a of [this.at, this.col]) a.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('iAt', this.at); g.setAttribute('iCol', this.col); this.cap = cap; this.n = 0
    const m = (this.m = new THREE.ShaderMaterial({ uniforms: {}, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8,
      vertexShader: HEAD + 'attribute vec4 iAt, iCol; varying vec2 vP; varying vec4 vC; varying float vK; varying float vR; varying vec2 vXZ;\nvoid main(){ vK = floor(iAt.w); vR = iAt.z; float r = vK == 9.0 || vK == 10.0 ? iAt.z * 1.4143 : iAt.z; vec2 p = iAt.xy + position.xz * r; vP = position.xz * (r / iAt.z); vXZ = p; vC = iCol; float h = texture2D(uTall2, (p * 0.5 + 0.5) / (uSize * 0.5 + 1.0)).r; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, max(h, -0.66) + 0.16 + min(iAt.z, 6.0) * 0.025, p.y, 1.0); }',
      fragmentShader: HEAD + 'varying vec2 vP; varying vec4 vC; varying float vK; varying float vR; varying vec2 vXZ;\n' + NOISE + `void main(){ float d = length(vP), a = 0.0, w = 0.13 / max(vR, 0.6), an = atan(vP.y, vP.x); vec3 c = vC.rgb;
        if (vK == 9.0 || vK == 10.0) { vec2 q = abs(vP); float e = max(q.x, q.y); if (e > 1.0) discard; a = 0.28 + 0.45 * step(0.88, e); if (vK == 10.0) a *= 0.7 + 0.6 * step(0.5, fract((vP.x + vP.y) * 2.0)); }
        else if (d > 1.0) discard;
        else if (vK == 0.0) a = smoothstep(1.0 - w * 1.9, 1.0 - w * 1.2, d) * (1.0 - smoothstep(1.0 - w * 0.4, 1.0, d)) + 0.1;
        else if (vK == 1.0) a = 0.16 + 0.75 * smoothstep(1.0 - w * 1.6, 1.0 - w, d);
        else if (vK == 2.0) { float k = vC.a; a = 0.12 + 0.8 * smoothstep(1.0 - w * 2.2, 1.0 - w, d) + 0.5 * step(d, k) * (0.4 + 0.6 * d); a *= 0.75 + 0.25 * sin(uTime * 14.0); gl_FragColor = vec4(c * 1.5, a); return; }
        else if (vK == 3.0) a = 1.0 - smoothstep(0.5, 1.0, d);
        else if (vK == 4.0) a = smoothstep(1.0 - w * 1.4, 1.0 - w * 0.8, d) * step(0.35, fract(an * vR * 0.32));
        else if (vK == 5.0) { float n = fb(vXZ * 1.1 + uTime * 0.25); a = smoothstep(1.0, 0.75, d + n * 0.25) * (0.5 + 0.4 * n); c *= 0.7 + n * 0.9; }
        else if (vK == 6.0) { float n = vn(vec2(an * 3.0 + d * 7.0 - uTime * 3.0, d * 5.0)); a = smoothstep(1.0, 0.8, d) * n * 0.55 + 0.4 * smoothstep(1.0 - w * 2.0, 1.0 - w, d); }
        else if (vK == 7.0) { vec2 e = cel(vXZ * 0.7); a = (1.0 - smoothstep(0.03, 0.14, e.y)) * smoothstep(1.0, 0.85, d) * 0.95 + 0.12; }
        else if (vK == 8.0) { float k = fract(vC.a); float e = abs(d - (1.0 - k * 0.75)); a = (1.0 - smoothstep(0.05, 0.14, e)) * (1.0 - k); gl_FragColor = vec4(c * 1.4, a); return; }
        else if (vK == 11.0) { float k = fract(uTime * 0.9); a = smoothstep(1.0 - w * 2.0, 1.0 - w, d) * 0.8 + (1.0 - smoothstep(0.0, 0.12, abs(d - k))) * 0.35 * (1.0 - k); }
        else if (vK == 12.0) a = 0.1 + 0.5 * smoothstep(1.0 - w * 1.6, 1.0 - w, d);
        else if (vK == 13.0) { float k = vC.a; float turn = (an / 6.28318 + 0.5); a = smoothstep(0.86, 0.88, d) * (turn < k ? 0.95 : 0.22); gl_FragColor = vec4(c * 1.3, a); return; }
        gl_FragColor = vec4(c * 1.25, a * vC.a); }` })); share(m)
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; root.add(mesh)
  }
  begin() { this.n = 0 }
  put(kind, x, z, r, c, a = 1) { if (this.n >= this.cap) return; const i = this.n++ * 4; this.at.array[i] = x; this.at.array[i + 1] = z; this.at.array[i + 2] = r; this.at.array[i + 3] = kind + 0.5; this.col.array[i] = c.r; this.col.array[i + 1] = c.g; this.col.array[i + 2] = c.b; this.col.array[i + 3] = a }
  flush() { this.g.instanceCount = this.n; for (const a of [this.at, this.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true } }
  dispose() { this.g.dispose(); this.m.dispose() }
}

// ---------------------------------------------------------------- health bars, always upright and on top
export class Bars {
  constructor(root, cap = 700) {
    const g = (this.g = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.v = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); for (const a of [this.at, this.v, this.c]) a.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('iAt', this.at); g.setAttribute('iV', this.v); g.setAttribute('iC', this.c); this.cap = cap; this.n = 0
    // iV: health, warmth (or -1), progress (or -1), rank
    const m = (this.m = new THREE.ShaderMaterial({ uniforms: { uPx: { value: new THREE.Vector2(1280, 720) } }, transparent: true, depthTest: false, depthWrite: false,
      vertexShader: 'attribute vec4 iAt, iV, iC; uniform vec2 uPx; varying vec2 vUv; varying vec4 vV; varying vec4 vC; varying vec2 vS; void main(){ vUv = position.xy + 0.5; vV = iV; vC = iC; vec4 p = projectionMatrix * viewMatrix * vec4(iAt.xyz, 1.0); float w = clamp(iAt.w * 900.0 / p.w * (uPx.y / 800.0), 16.0, 110.0), h = iV.y >= 0.0 || iV.z >= 0.0 ? 9.0 : 6.0; vS = vec2(w, h); p.xy += (position.xy * vS + vec2(0.0, 7.0)) * 2.0 / uPx * p.w; gl_Position = p; }',
      fragmentShader: `varying vec2 vUv; varying vec4 vV; varying vec4 vC; varying vec2 vS;
        void main(){ vec2 px = vUv * vS; bool two = vS.y > 7.0; float y = px.y; vec4 c = vec4(0.03, 0.04, 0.06, 0.8); bool in1 = px.x > 1.0 && px.x < vS.x - 1.0; float k = (px.x - 1.0) / (vS.x - 2.0);
          float y0 = two ? 4.0 : 1.0; if (in1 && y > y0 && y < vS.y - 1.0) { vec3 hp = mix(vec3(0.95, 0.22, 0.16), vC.rgb, smoothstep(0.2, 0.55, vV.x)); c = k < vV.x ? vec4(hp * (y > y0 + 2.0 ? 1.15 : 0.85), 1.0) : vec4(0.12, 0.13, 0.16, 0.85); if (vV.x < 1.0 && fract(k * max(2.0, floor(vS.x / 9.0))) < 0.08) c.rgb *= 0.7; }
          if (two && in1 && y > 1.0 && y < 3.0) { float q = vV.z >= 0.0 ? vV.z : vV.y; vec3 b = vV.z >= 0.0 ? vec3(1.0, 0.75, 0.25) : mix(vec3(0.3, 0.75, 1.0), vec3(1.0, 0.6, 0.2), smoothstep(0.35, 0.8, q)); c = k < q ? vec4(b, 1.0) : vec4(0.1, 0.12, 0.18, 0.9); }
          if (vV.w > 0.5 && y > y0 && px.x < 2.0 + vV.w * 4.0 && fract((px.x - 1.0) / 4.0) < 0.7) c = vec4(1.0, 0.85, 0.3, 1.0);
          gl_FragColor = c; }` }))
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 20; root.add(mesh)
  }
  begin() { this.n = 0 }
  put(x, y, z, w, hp, warm, prog, rank, c) { if (this.n >= this.cap) return; const i = this.n++ * 4, a = this.at.array, v = this.v.array, q = this.c.array; a[i] = x; a[i + 1] = y; a[i + 2] = z; a[i + 3] = w; v[i] = hp; v[i + 1] = warm; v[i + 2] = prog; v[i + 3] = rank; q[i] = c.r; q[i + 1] = c.g; q[i + 2] = c.b; q[i + 3] = 1 }
  flush() { this.g.instanceCount = this.n; for (const a of [this.at, this.v, this.c]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true } }
  dispose() { this.g.dispose(); this.m.dispose() }
}

// ---------------------------------------------------------------- sparks, dust, tracers
// kind 0 soft puff (lit by nothing), 1 glowing spark or tracer, 2 smoke
export class Sparks {
  constructor(root, cap = 2600) {
    this.cap = cap; this.p = new Float32Array(cap * 14); this.live = 0
    const g = (this.g = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3])
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.dir = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); this.col = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); for (const a of [this.at, this.dir, this.col]) a.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('iAt', this.at); g.setAttribute('iDir', this.dir); g.setAttribute('iCol', this.col)
    const m = (this.m = new THREE.ShaderMaterial({ uniforms: {}, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      vertexShader: HEAD + 'attribute vec4 iAt, iDir, iCol; varying vec2 vUv; varying vec4 vC; varying float vK; varying vec2 vXZ;\nvoid main(){ vUv = position.xy * 2.0; vC = iCol; vK = iDir.w; vXZ = iAt.xz; vec4 mv = viewMatrix * vec4(iAt.xyz, 1.0); vec3 d = (viewMatrix * vec4(iDir.xyz, 0.0)).xyz; float L = length(d.xy); if (L > 0.02) { vec2 u = d.xy / L, r = vec2(u.y, -u.x); mv.xy += u * position.y * (L + iAt.w) + r * position.x * iAt.w; } else mv.xy += position.xy * iAt.w; gl_Position = projectionMatrix * mv; }',
      fragmentShader: HEAD + 'varying vec2 vUv; varying vec4 vC; varying float vK; varying vec2 vXZ;\n' + NOISE + FOW + 'void main(){ float d = length(vUv); if (d > 1.0) discard; float v = mix(1.0, smoothstep(0.55, 0.95, texture2D(uCellB, vXZ / uSize).r), uFow); if (vK > 0.5 && vK < 1.5) { float a = pow(1.0 - d, 1.4) * vC.a; gl_FragColor = vec4(vC.rgb * a * 1.9 * v, a * 0.12 * v); } else { float n = vK > 1.5 ? fb(vUv * 1.8 + vXZ + uTime * 0.2) : 0.5; float a = smoothstep(1.0, 0.25, d + (n - 0.5) * 0.7) * vC.a * v; gl_FragColor = vec4(vC.rgb * (0.75 + 0.5 * n) * a, a); } }' })); share(m)
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 6; root.add(mesh); this.n = 0
  }
  // x y z, velocity, life, size from to, colour, alpha, gravity, kind
  add(x, y, z, vx, vy, vz, life, s0, s1, c, a, grav, kind, drag = 1.5) {
    const i = (this.live < this.cap - 300 ? this.live++ : Math.floor(Math.random() * this.live)) * 14, p = this.p; p[i] = x; p[i + 1] = y; p[i + 2] = z; p[i + 3] = vx; p[i + 4] = vy; p[i + 5] = vz; p[i + 6] = life; p[i + 7] = life; p[i + 8] = s0; p[i + 9] = s1; p[i + 10] = (Math.round(c.r * 85) << 16) | (Math.round(c.g * 85) << 8) | Math.round(c.b * 85); p[i + 11] = a; p[i + 12] = grav; p[i + 13] = kind + drag / 100
  }
  begin(dt) {
    const p = this.p; let n = 0
    for (let k = 0; k < this.live; k++) {
      const i = k * 14; p[i + 6] -= dt; if (p[i + 6] <= 0) { this.live--; if (k < this.live) p.copyWithin(i, this.live * 14, this.live * 14 + 14); k--; continue }
      const kind = Math.floor(p[i + 13]), drag = (p[i + 13] - kind) * 100, f = Math.max(0, 1 - drag * dt); p[i + 3] *= f; p[i + 5] *= f; p[i + 4] = p[i + 4] * f - p[i + 12] * dt; p[i] += p[i + 3] * dt; p[i + 1] += p[i + 4] * dt; p[i + 2] += p[i + 5] * dt
      const t = 1 - p[i + 6] / p[i + 7], q = p[i + 10], s = p[i + 8] + (p[i + 9] - p[i + 8]) * t; this.put(n++, p[i], p[i + 1], p[i + 2], s, kind === 1 ? p[i + 3] * 0.045 : 0, kind === 1 ? p[i + 4] * 0.045 : 0, kind === 1 ? p[i + 5] * 0.045 : 0, kind, ((q >> 16) & 255) / 85, ((q >> 8) & 255) / 85, (q & 255) / 85, p[i + 11] * (kind === 1 ? 1 - t * t : Math.min(1, t * 8) * (1 - t)))
    }
    this.n = n
  }
  put(n, x, y, z, s, dx, dy, dz, kind, r, g, b, a) { const i = n * 4, A = this.at.array, D = this.dir.array, C = this.col.array; A[i] = x; A[i + 1] = y; A[i + 2] = z; A[i + 3] = s; D[i] = dx; D[i + 1] = dy; D[i + 2] = dz; D[i + 3] = kind; C[i] = r; C[i + 1] = g; C[i + 2] = b; C[i + 3] = a }
  // shown for this frame only
  now(x, y, z, s, dx, dy, dz, kind, c, a) { if (this.n < this.cap) this.put(this.n++, x, y, z, s, dx, dy, dz, kind, c.r, c.g, c.b, a) }
  flush() { this.g.instanceCount = this.n; for (const a of [this.at, this.dir, this.col]) { a.clearUpdateRanges(); a.addUpdateRange(0, this.n * 4); a.needsUpdate = true } }
  dispose() { this.g.dispose(); this.m.dispose() }
}

// ---------------------------------------------------------------- falling snow, wrapped around the camera
export class Snow {
  constructor(root, n) {
    const g = (this.g = new THREE.BufferGeometry()), a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(a, 3)); this.full = n
    this.u = { uAt: { value: new THREE.Vector3() }, uWay: { value: new THREE.Vector3() }, uSizeP: { value: 1 }, uA: { value: 0.8 } }
    const m = (this.m = new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: 'uniform vec3 uAt, uWay; uniform float uSizeP; varying float vA; void main(){ vec3 box = vec3(90.0, 34.0, 80.0); vec3 p = fract(position + uWay / box * (0.75 + position.y * 0.5)); p = (p - vec3(0.5, 0.0, 0.5)) * box + vec3(uAt.x, 0.0, uAt.z); vec4 mv = viewMatrix * vec4(p, 1.0); vA = smoothstep(0.0, 4.0, p.y) * smoothstep(34.0, 26.0, p.y); gl_PointSize = uSizeP * (0.6 + position.x * 0.8) * 60.0 / -mv.z; gl_Position = projectionMatrix * mv; }',
      fragmentShader: 'varying float vA; uniform float uA; void main(){ float d = length(gl_PointCoord - 0.5) * 2.0; if (d > 1.0) discard; gl_FragColor = vec4(vec3(1.05), (1.0 - d * d) * vA * uA); }' }))
    const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 8; root.add(p)
  }
  frame(dt, at, amount, wx, wz, wind, px) { this.u.uAt.value.copy(at); const v = this.u.uWay.value; v.x += wx * (3 + wind * 26) * dt; v.z += wz * (3 + wind * 26) * dt; v.y -= (4 + wind * 7) * dt; this.u.uSizeP.value = px * (2.1 + wind); this.g.setDrawRange(0, Math.round(this.full * amount)); this.u.uA.value = 0.55 + wind * 0.3 }
  dispose() { this.g.dispose(); this.m.dispose() }
}
