import * as THREE from 'three'
import { addMat, glowMat, orbMat, outlineMat, propMat, wardMat } from './ink.js'

// Draws everything that moves. A model is a set of named parts; each part type is one instanced draw plus its outline.
// Adapted from awesome-towers.
const WHITE = [1, 1, 1]
export class Batch {
  constructor(scene, { min = 0.42, rim = 0.55, line = 0.0026, max = 0.07 } = {}) {
    this.scene = scene; this.parts = new Map()
    this.mats = { ink: propMat({ min, rim }), glow: glowMat(), add: addMat(), orb: orbMat(), ward: wardMat() }
    this.outline = outlineMat(line, max)
  }
  // kind: ink (lit, outlined) | glow | add | orb
  define(key, geo, kind = 'ink', o = {}) { this.parts.set(key, { key, geo, kind, o, n: 0, cap: 0, mesh: null, line: null }) }
  grow(p, cap) {
    const old = p.mesh, mesh = new THREE.InstancedMesh(p.geo, this.mats[p.kind], cap)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false
    if (p.kind === 'add') mesh.renderOrder = 5
    if (old) { mesh.instanceMatrix.array.set(old.instanceMatrix.array); mesh.instanceColor.array.set(old.instanceColor.array); this.scene.remove(old); old.dispose(); if (p.line) { this.scene.remove(p.line); p.line.dispose() } }
    this.scene.add(mesh)
    p.mesh = mesh; p.cap = cap; p.line = null
    if ((p.kind === 'ink' && p.o.outline !== false) || p.o.outline) { const l = new THREE.InstancedMesh(p.geo, this.outline, cap); l.instanceMatrix = mesh.instanceMatrix; l.frustumCulled = false; this.scene.add(l); p.line = l }
  }
  begin() { for (const p of this.parts.values()) p.n = 0 }
  has(key) { return this.parts.has(key) }
  put(key, m, tint = WHITE) {
    const p = this.parts.get(key)
    if (!p) throw new Error('No part ' + key)
    if (p.n >= p.cap) this.grow(p, Math.max(8, p.cap * 2))
    m.toArray(p.mesh.instanceMatrix.array, p.n * 16)
    const c = p.mesh.instanceColor.array, i = p.n * 3
    c[i] = tint[0]; c[i + 1] = tint[1]; c[i + 2] = tint[2]
    p.n++
  }
  end() {
    for (const p of this.parts.values()) {
      if (!p.mesh) continue
      p.mesh.count = p.n; p.mesh.visible = p.n > 0
      if (p.line) { p.line.count = p.n; p.line.visible = p.n > 0 }
      if (p.n) for (const [a, k] of [[p.mesh.instanceMatrix, 16], [p.mesh.instanceColor, 3]]) { a.clearUpdateRanges(); a.addUpdateRange(0, p.n * k); a.needsUpdate = true }
    }
  }
  // Make every part once, so shaders and buffers exist before the first fight.
  warm() { for (const p of this.parts.values()) if (!p.mesh) this.grow(p, 8) }
  dispose() { for (const p of this.parts.values()) { p.geo.dispose(); p.mesh?.dispose(); p.line?.dispose() } for (const k in this.mats) this.mats[k].dispose(); this.outline.dispose() }
}

// Joint maths: child = parent * translate * rotate(yxz) * scale. Matrices come from a pool that resets every frame.
const pool = Array.from({ length: 4000 }, () => new THREE.Matrix4())
let at = 0
const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3()
export const resetPool = () => { at = 0 }
const next = () => { if (at >= pool.length) pool.push(new THREE.Matrix4()); return pool[at++] }
export function J(parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) { const m = next(); m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s.set(sx, sy, sz)); return parent ? m.premultiply(parent) : m }
const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3()
// Matrix whose +Y runs along a direction.
export function along(p, dir, sx = 1, sy = 1, sz = sx) { const m = next(); d.set(dir[0], dir[1], dir[2]).normalize(); q.setFromUnitVectors(up, d); return m.compose(v.set(p[0], p[1], p[2]), q, s.set(sx, sy, sz)) }
// Limb between two points: unit-length part modelled along +Y.
export function limb(a, b, w = 1) { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 0.001; return along(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w, l, w) }
export const posOf = (m, x = 0, y = 0, z = 0) => { v.set(x, y, z).applyMatrix4(m); return [v.x, v.y, v.z] }
