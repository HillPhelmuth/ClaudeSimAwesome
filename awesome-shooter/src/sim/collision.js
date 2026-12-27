// Brush collision world. Static solids are axis-aligned boxes and ramps (wedges that rise along x or z),
// stored in a uniform xz grid. Dynamic solids (doors, lifts, barriers, breakable walls) are kept in a list
// and can move or be switched off. Bodies are upright AABBs: pos is the centre of the feet.

const EPS = 0.001

export function makeSolid(min, max, props = {}) {
  const s = { kind: 'box', min: [...min], max: [...max], active: true, ...props }
  if (s.kind === 'ramp') initRamp(s)
  return s
}

// A ramp rises along `axis` (0 = x, 2 = z) towards +dir. Inside = within bounds and below the plane n.p <= d.
function initRamp(s) {
  const a = s.axis
  const L = s.max[a] - s.min[a]
  const H = s.max[1] - s.min[1]
  const k = H / L
  const n = [0, 1, 0]
  if (s.dir > 0) { n[a] = -k; s.d = s.min[1] - k * s.min[a] } else { n[a] = k; s.d = s.min[1] + k * s.max[a] }
  s.n = n
  s.k = k
}

// Height of a solid's walkable top over the footprint [x0,x1]x[z0,z1] (highest point inside the overlap).
export function surfaceTop(s, x0, z0, x1, z1) {
  if (s.kind !== 'ramp') return s.max[1]
  const a = s.axis
  const lo = a === 0 ? x0 : z0
  const hi = a === 0 ? x1 : z1
  let p
  if (s.dir > 0) p = Math.min(hi, s.max[a]); else p = Math.max(lo, s.min[a])
  const t = s.dir > 0 ? (p - s.min[a]) / (s.max[a] - s.min[a]) : (s.max[a] - p) / (s.max[a] - s.min[a])
  return s.min[1] + (s.max[1] - s.min[1]) * Math.min(1, Math.max(0, t))
}

export class CollisionWorld {
  constructor(cell = 4) {
    this.cell = cell
    this.grid = new Map()
    this.statics = []
    this.dynamic = []
    this.stamp = 1
  }

  key(cx, cz) { return (cx + 4096) * 8192 + (cz + 4096) }

  add(s) {
    if (s.dynamic) { this.dynamic.push(s); return s }
    this.statics.push(s)
    s._stamp = 0
    const c = this.cell
    for (let cx = Math.floor(s.min[0] / c); cx <= Math.floor(s.max[0] / c); cx++) {
      for (let cz = Math.floor(s.min[2] / c); cz <= Math.floor(s.max[2] / c); cz++) {
        const k = this.key(cx, cz)
        let arr = this.grid.get(k)
        if (!arr) { arr = []; this.grid.set(k, arr) }
        arr.push(s)
      }
    }
    return s
  }

  // Calls fn(solid) for every active solid whose bounds overlap the box. Stops early if fn returns true.
  query(x0, y0, z0, x1, y1, z1, fn, filter) {
    const st = ++this.stamp
    const c = this.cell
    for (let cx = Math.floor(x0 / c); cx <= Math.floor(x1 / c); cx++) {
      for (let cz = Math.floor(z0 / c); cz <= Math.floor(z1 / c); cz++) {
        const arr = this.grid.get(this.key(cx, cz))
        if (!arr) continue
        for (const s of arr) {
          if (s._stamp === st) continue
          s._stamp = st
          if (!s.active || s.noCollide || (filter && !filter(s))) continue
          if (s.min[0] >= x1 || s.max[0] <= x0 || s.min[1] >= y1 || s.max[1] <= y0 || s.min[2] >= z1 || s.max[2] <= z0) continue
          if (fn(s)) return true
        }
      }
    }
    for (const s of this.dynamic) {
      if (!s.active || s.noCollide || (filter && !filter(s))) continue
      if (s.min[0] >= x1 || s.max[0] <= x0 || s.min[1] >= y1 || s.max[1] <= y0 || s.min[2] >= z1 || s.max[2] <= z0) continue
      if (fn(s)) return true
    }
    return false
  }

  // Does solid s really overlap the body box (ramps only count below their surface)?
  overlaps(s, x0, y0, z0, x1, y1, z1) {
    if (s.kind !== 'ramp') return true
    return y0 < surfaceTop(s, x0, z0, x1, z1) - EPS
  }

  remove(s) { const i = this.dynamic.indexOf(s); if (i >= 0) this.dynamic.splice(i, 1) }

  // Slide a dynamic solid by a small step and carry the bodies standing on it. Bodies in its way get pushed up.
  moveSolid(s, dx, dy, dz, bodies = []) {
    for (const b of bodies) {
      const p = b.pos
      const over = p[0] + b.r > s.min[0] && p[0] - b.r < s.max[0] && p[2] + b.r > s.min[2] && p[2] - b.r < s.max[2]
      if (over && Math.abs(p[1] - s.max[1]) < 0.12 && (b.vel?.[1] ?? 0) <= 0.01) { p[0] += dx; p[1] = s.max[1] + dy; p[2] += dz }
    }
    s.min[0] += dx; s.max[0] += dx; s.min[1] += dy; s.max[1] += dy; s.min[2] += dz; s.max[2] += dz
    if (s.kind === 'ramp') initRamp(s)
    for (const b of bodies) {
      const p = b.pos
      if (p[0] + b.r > s.min[0] && p[0] - b.r < s.max[0] && p[2] + b.r > s.min[2] && p[2] - b.r < s.max[2] && p[1] < s.max[1] - 0.01 && p[1] + b.h > s.min[1] && s.max[1] - p[1] < 1.2) p[1] = s.max[1]
    }
  }

  boxBlocked(x0, y0, z0, x1, y1, z1, filter) {
    return this.query(x0, y0, z0, x1, y1, z1, (s) => this.overlaps(s, x0, y0, z0, x1, y1, z1), filter)
  }

  pointInSolid(x, y, z) {
    return this.boxBlocked(x - 0.01, y - 0.01, z - 0.01, x + 0.01, y + 0.01, z + 0.01)
  }

  // Highest walkable surface at or below y (within maxDrop) under a footprint. Returns -Infinity if none.
  groundBelow(x, y, z, r = 0.3, maxDrop = 100) {
    let best = -Infinity
    let bestS = null
    this.query(x - r, y - maxDrop, z - r, x + r, y + 0.01, z + r, (s) => {
      const t = surfaceTop(s, x - r, z - r, x + r, z + r)
      if (t <= y + 0.01 && t > best) { best = t; bestS = s }
    })
    this.lastGround = bestS
    return best
  }

  // Move a body with collide-and-slide and step-up. body: { pos, r, h, grounded, ... }. Returns flags.
  move(body, dx, dy, dz, opts = {}) {
    const stepH = opts.stepH ?? 0.45
    const res = { hitX: false, hitZ: false, hitY: false, landed: false, ceiling: false, wallNormal: null, stepped: 0 }
    let ignore = null
    // Solids we already overlap (a door closing on us, a barrier appearing) are ignored so we never get stuck.
    const p = body.pos
    this.query(p[0] - body.r, p[1] + 0.02, p[2] - body.r, p[0] + body.r, p[1] + body.h, p[2] + body.r, (s) => {
      if (this.overlaps(s, p[0] - body.r, p[1] + 0.02, p[2] - body.r, p[0] + body.r, p[1] + body.h, p[2] + body.r)) (ignore ??= new Set()).add(s)
    }, opts.filter)
    // Ankle deep in something low (a lift that came down, the lip of a ledge): stand on it instead of sinking in.
    if (ignore) for (const s of ignore) {
      const top = surfaceTop(s, p[0] - body.r, p[2] - body.r, p[0] + body.r, p[2] + body.r)
      if (top - p[1] <= stepH + 0.05 && !this.boxBlocked(p[0] - body.r, top + 0.01, p[2] - body.r, p[0] + body.r, top + body.h, p[2] + body.r, opts.filter)) { p[1] = Math.max(p[1], top); ignore.delete(s) }
    }
    const filter = !ignore ? opts.filter : opts.filter ? (s) => !ignore.has(s) && opts.filter(s) : (s) => !ignore.has(s)
    // Split big moves so we never tunnel through thin walls.
    const len = Math.max(Math.abs(dx), Math.abs(dz), Math.abs(dy))
    const steps = Math.max(1, Math.ceil(len / (body.r * 0.9)))
    for (let i = 0; i < steps; i++) {
      this.moveAxis(body, 0, dx / steps, stepH, res, filter)
      this.moveAxis(body, 2, dz / steps, stepH, res, filter)
      this.moveY(body, dy / steps, res, filter)
    }
    return res
  }

  moveAxis(body, axis, delta, stepH, res, filter) {
    if (delta === 0) return
    const p = body.pos
    const r = body.r
    const np = [p[0], p[1], p[2]]
    np[axis] += delta
    let blockedAt = null
    let stepTo = p[1]
    const x0 = np[0] - r, x1 = np[0] + r, z0 = np[2] - r, z1 = np[2] + r
    const y0 = p[1] + 0.01, y1 = p[1] + body.h
    this.query(x0, y0, z0, x1, y1, z1, (s) => {
      if (!this.overlaps(s, x0, y0, z0, x1, y1, z1)) return
      const top = surfaceTop(s, x0, z0, x1, z1)
      if (top - p[1] <= stepH && (body.grounded || s.kind === 'ramp' || top - p[1] <= 0.25)) {
        stepTo = Math.max(stepTo, top)
        return
      }
      const lim = delta > 0 ? s.min[axis] - r - EPS : s.max[axis] + r + EPS
      if (blockedAt === null || (delta > 0 ? lim < blockedAt : lim > blockedAt)) blockedAt = lim
    }, filter)
    if (blockedAt !== null) {
      // Do not move backwards past where we are (can happen at a corner).
      np[axis] = delta > 0 ? Math.max(p[axis], Math.min(np[axis], blockedAt)) : Math.min(p[axis], Math.max(np[axis], blockedAt))
      if (axis === 0) res.hitX = true; else res.hitZ = true
      const n = [0, 0, 0]
      n[axis] = delta > 0 ? -1 : 1
      res.wallNormal = n
    }
    // A wall stopped us short: only climb what we still stand over. Otherwise the seam between two wall blocks holds up a falling body.
    if (blockedAt !== null && stepTo > p[1]) {
      const a0 = np[0] - r, a1 = np[0] + r, b0 = np[2] - r, b1 = np[2] + r; let to = p[1]
      this.query(a0, y0, b0, a1, y1, b1, (s) => { if (!this.overlaps(s, a0, y0, b0, a1, y1, b1)) return; const top = surfaceTop(s, a0, b0, a1, b1); if (top <= stepTo) to = Math.max(to, top) }, filter)
      stepTo = to
    }
    if (stepTo > p[1]) {
      // Only step if there is headroom at the new height.
      if (!this.boxBlocked(np[0] - r, stepTo + 0.01, np[2] - r, np[0] + r, stepTo + body.h, np[2] + r, filter)) {
        res.stepped = Math.max(res.stepped, stepTo - p[1])
        np[1] = stepTo
      } else {
        np[axis] = p[axis]
        if (axis === 0) res.hitX = true; else res.hitZ = true
      }
    }
    p[0] = np[0]; p[1] = np[1]; p[2] = np[2]
  }

  moveY(body, dy, res, filter) {
    if (dy === 0) return
    const p = body.pos
    const r = body.r
    const ny = p[1] + dy
    const x0 = p[0] - r, x1 = p[0] + r, z0 = p[2] - r, z1 = p[2] + r
    if (dy < 0) {
      let land = -Infinity
      let landS = null
      this.query(x0, ny, z0, x1, p[1] + 0.02, z1, (s) => {
        const top = surfaceTop(s, x0, z0, x1, z1)
        if (top <= p[1] + 0.3 && top > ny - EPS && top > land) { land = top; landS = s }
      }, filter)
      if (landS) { p[1] = land; res.landed = true; res.hitY = true; res.ground = landS; return }
      p[1] = ny
    } else {
      let ceil = Infinity
      this.query(x0, p[1] + body.h - 0.01, z0, x1, ny + body.h, z1, (s) => {
        if (s.min[1] >= p[1] + body.h - 0.05 && s.min[1] < ceil) ceil = s.min[1]
      }, filter)
      if (ceil < Infinity) { p[1] = Math.max(p[1], ceil - body.h - EPS); res.ceiling = true; res.hitY = true; return }
      p[1] = ny
    }
  }

  // Ray against solids. Returns { t, normal, solid } or null. dir must be normalised.
  raycast(o, d, maxT, filter) {
    let best = maxT
    let bestN = null
    let bestS = null
    const test = (s) => {
      if (!s.active || s.noCollide || s.noRay || (filter && !filter(s))) return
      const hit = rayConvex(o, d, s, best)
      if (hit) { best = hit.t; bestN = hit.n; bestS = s }
    }
    // Walk the grid cells the ray crosses (2D DDA in xz).
    const c = this.cell
    let cx = Math.floor(o[0] / c), cz = Math.floor(o[2] / c)
    const sx = d[0] > 0 ? 1 : -1, sz = d[2] > 0 ? 1 : -1
    const tdx = d[0] !== 0 ? Math.abs(c / d[0]) : Infinity
    const tdz = d[2] !== 0 ? Math.abs(c / d[2]) : Infinity
    let tmx = d[0] !== 0 ? ((d[0] > 0 ? (cx + 1) * c - o[0] : o[0] - cx * c) / Math.abs(d[0])) : Infinity
    let tmz = d[2] !== 0 ? ((d[2] > 0 ? (cz + 1) * c - o[2] : o[2] - cz * c) / Math.abs(d[2])) : Infinity
    const st = ++this.stamp
    let tCell = 0
    for (let i = 0; i < 400; i++) {
      const arr = this.grid.get(this.key(cx, cz))
      if (arr) for (const s of arr) { if (s._stamp !== st) { s._stamp = st; test(s) } }
      if (best <= tCell) break
      if (tmx < tmz) { tCell = tmx; tmx += tdx; cx += sx } else { tCell = tmz; tmz += tdz; cz += sz }
      if (tCell > best) break
    }
    for (const s of this.dynamic) test(s)
    return bestS ? { t: best, normal: bestN, solid: bestS } : null
  }

  lineClear(a, b, filter) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
    const L = Math.hypot(d[0], d[1], d[2])
    if (L < 1e-4) return true
    d[0] /= L; d[1] /= L; d[2] /= L
    return !this.raycast(a, d, L, filter)
  }
}

// Kay-Kajiya slab clip against the bounds, plus the ramp's sloped plane. Returns {t, n} of the entry point.
function rayConvex(o, d, s, maxT) {
  let tmin = -Infinity, tmax = Infinity
  let n = null
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]) < 1e-9) {
      if (o[a] < s.min[a] || o[a] > s.max[a]) return null
      continue
    }
    let t1 = (s.min[a] - o[a]) / d[a]
    let t2 = (s.max[a] - o[a]) / d[a]
    let sign = -1
    if (t1 > t2) { const tt = t1; t1 = t2; t2 = tt; sign = 1 }
    if (t1 > tmin) { tmin = t1; n = [0, 0, 0]; n[a] = sign }
    if (t2 < tmax) tmax = t2
    if (tmin > tmax) return null
  }
  if (s.kind === 'ramp') {
    const nd = s.n[0] * d[0] + s.n[1] * d[1] + s.n[2] * d[2]
    const no = s.n[0] * o[0] + s.n[1] * o[1] + s.n[2] * o[2]
    if (Math.abs(nd) < 1e-9) { if (no > s.d) return null } else {
      const t = (s.d - no) / nd
      if (nd < 0) { if (t > tmin) { tmin = t; const L = Math.hypot(...s.n); n = s.n.map((v) => v / L) } } else if (t < tmax) tmax = t
      if (tmin > tmax) return null
    }
  }
  if (tmin < 0) {
    // Origin inside: ignore (lets shots leave a solid the shooter is touching).
    return null
  }
  if (tmin > maxT) return null
  return { t: tmin, n }
}
