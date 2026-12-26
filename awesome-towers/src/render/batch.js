import * as THREE from 'three'
import { addMat, glassMat, glowMat, outlineMat, toonMat } from './materials.js'

// Draws everything that moves. A model is a set of named parts; each part type is one instanced draw (plus outline).
const WHITE = [1, 1, 1]
export class Batch {
  constructor(scene) {
    this.scene = scene; this.parts = new Map()
    this.mats = { toon: toonMat(), glow: glowMat(), add: addMat(), glass: glassMat() }
    this.outline = outlineMat()
  }
  // kind: toon (lit, outlined, casts shadow) | glow | add | glass
  define(key, geo, kind = 'toon', o = {}) { this.parts.set(key, { key, geo, kind, o, n: 0, cap: 0, mesh: null, line: null }) }
  grow(p, cap) {
    const old = p.mesh, mesh = new THREE.InstancedMesh(p.geo, this.mats[p.kind], cap)
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage)
    mesh.frustumCulled = false; mesh.castShadow = p.kind === 'toon' && p.o.shadow !== false; mesh.receiveShadow = p.kind === 'toon'
    if (p.kind === 'add') mesh.renderOrder = 5
    if (p.kind === 'glass') mesh.renderOrder = 4
    if (old) { mesh.instanceMatrix.array.set(old.instanceMatrix.array); mesh.instanceColor.array.set(old.instanceColor.array); this.scene.remove(old); old.dispose(); if (p.line) { this.scene.remove(p.line); p.line.dispose() } }
    this.scene.add(mesh)
    p.mesh = mesh; p.cap = cap; p.line = null
    if (p.kind === 'toon' && p.o.outline !== false) { const l = new THREE.InstancedMesh(p.geo, this.outline, cap); l.instanceMatrix = mesh.instanceMatrix; l.frustumCulled = false; this.scene.add(l); p.line = l }
  }
  begin() { for (const p of this.parts.values()) p.n = 0 }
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
      if (p.n) { p.mesh.instanceMatrix.needsUpdate = true; p.mesh.instanceColor.needsUpdate = true }
    }
  }
  dispose() { for (const p of this.parts.values()) { p.geo.dispose(); p.mesh?.dispose(); p.line?.dispose() } for (const k in this.mats) this.mats[k].dispose(); this.outline.dispose() }
}

// Joint maths: child = parent * translate * rotate(yxz) * scale. Matrices come from a pool that resets every frame.
const pool = Array.from({ length: 6000 }, () => new THREE.Matrix4())
let at = 0
const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s = new THREE.Vector3()
export const resetPool = () => { at = 0 }
const next = () => { if (at >= pool.length) pool.push(new THREE.Matrix4()); return pool[at++] }
export function J(parent, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  const m = next()
  m.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s.set(sx, sy, sz))
  return parent ? m.premultiply(parent) : m
}
// Matrix whose +Y runs along a direction (a surface normal, a flying bolt, a limb).
const up = new THREE.Vector3(0, 1, 0), d = new THREE.Vector3()
export function along(p, dir, sx = 1, sy = 1, sz = sx) { const m = next(); d.set(dir[0], dir[1], dir[2]).normalize(); q.setFromUnitVectors(up, d); return m.compose(v.set(p[0], p[1], p[2]), q, s.set(sx, sy, sz)) }
// Limb between two points: unit-length part modelled along +Y.
export function limb(a, b, w = 1) { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 0.001; return along(a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w, l, w) }
export function basis(p, r, u, f) { const m = next(); m.set(r[0], u[0], -f[0], p[0], r[1], u[1], -f[1], p[1], r[2], u[2], -f[2], p[2], 0, 0, 0, 1); return m }
export const posOf = (m, x = 0, y = 0, z = 0) => { v.set(x, y, z).applyMatrix4(m); return [v.x, v.y, v.z] }
// Two-bone knee: hip + foot (world) -> knee position, bending towards `fwd`.
export function knee(h, f, len, fwd) { const mx = (h[0] + f[0]) / 2, my = (h[1] + f[1]) / 2, mz = (h[2] + f[2]) / 2, L = Math.hypot(h[0] - f[0], h[1] - f[1], h[2] - f[2]), k = Math.sqrt(Math.max(0, len * len - L * L / 4)); return [mx + fwd[0] * k, my + (fwd[1] ?? 0) * k, mz + fwd[2] * k] }
