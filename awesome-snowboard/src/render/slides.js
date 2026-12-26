// What an avalanche looks like: broken slab riding the flow, blocks tumbling out of it, and the powder cloud that rolls ahead.
import * as THREE from 'three'
import { clamp, smooth } from '../sim/noise.js'

const PER = 3, CAP = 460 * PER, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), P = new THREE.Vector3(), S = new THREE.Vector3(), hash = (i) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v) }
export class SlideView {
  constructor(engine, material, terrain) {
    this.e = engine; this.T = terrain; const g = new THREE.BoxGeometry(1, 0.62, 0.86, 2, 1, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = Math.round(p.getX(i) * 7) * 31 + Math.round(p.getY(i) * 7) * 17 + Math.round(p.getZ(i) * 7); p.setXYZ(i, p.getX(i) * (0.78 + 0.4 * hash(k)), p.getY(i) * (0.75 + 0.5 * hash(k + 9)), p.getZ(i) * (0.78 + 0.4 * hash(k + 21))) } const f = g.toNonIndexed(); f.computeVertexNormals(); f.setAttribute('color', new THREE.BufferAttribute(new Float32Array(f.attributes.position.count * 3).fill(1), 3))
    this.slots = Array.from({ length: 3 }, () => { const m = new THREE.InstancedMesh(f, material, CAP); m.count = 0; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.visible = false; engine.scene.add(m); return { m, s: null, roll: new Float32Array(CAP), still: 0 } })
  }
  // returns how hard the ground shakes at the camera
  update(list, dt, P0, cam) {
    let shake = 0; const T = this.T; this.slots.forEach((k, i) => { const s = list[list.length - 1 - i]; if (!s) { k.m.visible = false; k.s = null; return } if (k.s !== s) { k.s = s; k.roll.fill(0); k.still = 0 } const far = Math.hypot(s.x - cam.x, s.z - cam.z) > 1700; k.m.visible = !far; if (far) return; if (s.live || k.still < 2) { this.blocks(k, s, dt, T); k.still = s.live ? 0 : k.still + 1 } if (s.live && dt > 0) this.cloud(s, dt, P0, cam); const g = s.live ? s.gap(cam.x, cam.z) : 1e9; s.near = g; shake = Math.max(shake, smooth(170, 15, g) * smooth(3, 15, s.speed)) }); return shake
  }
  blocks(k, s, dt, T) {
    let c = 0; for (let i = 0; i < s.n; i++) { const o = i * 3, vx = s.v[o], vz = s.v[o + 2], sp = Math.hypot(vx, vz), gone = s.t > s.go[i] + 0.15; if (!gone) continue; for (let j = 0; j < PER; j++) { const h = hash(i * 7 + j), h2 = hash(i * 13 + j * 5 + 3), h3 = hash(i * 3 + j * 11 + 8), x = s.p[o] + (h - 0.5) * 7, z = s.p[o + 2] + (h2 - 0.5) * 7, size = (0.22 + 1.15 * h3 ** 3) * (0.8 + 0.3 * s.m[i]), id = i * PER + j; k.roll[id] += (sp * dt) / Math.max(0.35, size * 0.7) * (0.5 + 0.7 * h); const r = k.roll[id], hop = Math.abs(Math.sin(r * 0.8 + h * 6)) * Math.min(1.5, sp * 0.06) * h2, y = T.height(x, z) + size * 0.14 + hop; A.set(vz + 0.01, 0.35 * (h - 0.5) * (sp + 0.4), -vx).normalize(); Q.setFromAxisAngle(A, r + h * 6.28); P.set(x, y, z); S.set(size * (0.8 + 0.5 * h), size * (0.7 + 0.4 * h2), size); M.compose(P, Q, S); k.m.setMatrixAt(c++, M) } }
    k.m.count = c; k.m.instanceMatrix.needsUpdate = true
  }
  cloud(s, dt, P0, cam) {
    s.due = (s.due ?? 0) + Math.min(70, s.n * dt * 11) * smooth(1, 6, s.speed); let guard = 0; const [dx, dz] = s.down; while (s.due >= 1 && guard++ < 90) { s.due--; const i = (Math.random() * s.n) | 0, o = i * 3, sp = Math.hypot(s.v[o], s.v[o + 2]); if (sp < 2.5 || Math.random() > 0.25 + sp / 14) continue; const x = s.p[o], z = s.p[o + 2], d = Math.hypot(x - cam.x, z - cam.z); if (d > 1500) continue; const f = smooth(3, 20, sp), lift = Math.random() ** 1.6, R = () => Math.random() - 0.5
      P0.put(x + R() * 7, s.p[o + 1] + 0.5 + lift * 3, z + R() * 7, s.v[o] * (1.25 - lift * 0.3) + R() * 5, 1.2 + lift * (3 + 7 * f), s.v[o + 2] * (1.25 - lift * 0.3) + R() * 5, 2.4 + Math.random() * 3.2, (1.1 + 2.2 * f) * (0.7 + 0.6 * Math.random()), 0, 1.7); if (guard % 3 === 0 && d < 260) for (let j = 0; j < 4; j++) P0.put(x + R() * 6, s.p[o + 1] + 0.4, z + R() * 6, s.v[o] * 1.1 + R() * 7, 2 + Math.random() * 7 * f, s.v[o + 2] * 1.1 + R() * 7, 0.7 + Math.random() * 1.1, 0.03 + Math.random() * 0.1, 1, 0) } void dx; void dz; void clamp
  }
}
