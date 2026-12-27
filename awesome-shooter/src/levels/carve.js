// Levels start as solid rock. Rooms are dug out of it and things are filled back in, in order, like sculpting with
// boxes. The result becomes (1) few, large collision boxes, (2) only the faces you can see, (3) the ink lines on edges.

const sortNum = (a, b) => a - b
const uniq = (list) => { const s = [...new Set(list.map((v) => Math.round(v * 1000) / 1000))]; s.sort(sortNum); return s }

// ops: { dig: bool, box: [x0,y0,z0,x1,y1,z1], style | mat }. Later operations win.
export function carve(ops, bounds) {
  const P = [0, 1, 2].map((a) => uniq([bounds.min[a], bounds.max[a], ...ops.flatMap((o) => [o.box[a], o.box[a + 3]])].filter((v) => v >= bounds.min[a] && v <= bounds.max[a])))
  const [nx, ny, nz] = P.map((p) => p.length - 1), at = (i, j, k) => (i * ny + j) * nz + k
  const index = P.map((p) => new Map(p.map((v, i) => [v, i]))), snap = (a, v) => index[a].get(Math.round(Math.min(bounds.max[a], Math.max(bounds.min[a], v)) * 1000) / 1000)
  // cell > 0: solid, made of ops[cell - 1] (1 = the rock itself). cell < 0: air, dug by ops[-cell - 1].
  const cell = new Int16Array(nx * ny * nz).fill(1)
  ops.forEach((o, n) => {
    const [i0, j0, k0, i1, j1, k1] = o.box.map((v, q) => snap(q % 3, v)), id = o.dig ? -(n + 2) : n + 2
    for (let i = i0; i < i1; i++) for (let j = j0; j < j1; j++) cell.fill(id, at(i, j, k0), at(i, j, k1))
  })
  const op = (c) => (Math.abs(c) < 2 ? null : ops[Math.abs(c) - 2])
  const get = (i, j, k) => (i < 0 || j < 0 || k < 0 || i >= nx || j >= ny || k >= nz ? 1 : cell[at(i, j, k)])
  return { P, nx, ny, nz, cell, at, op, get, solids: () => solids({ P, nx, ny, nz, cell, at, op }), faces: () => faces({ P, nx, ny, nz, get, op }) }
}

// Greedy boxes over the solid cells. Rock and fills merge together unless a fill carries collision properties.
function solids({ P, nx, ny, nz, cell, at, op }) {
  const used = new Uint8Array(cell.length), out = [], tag = (c) => (c > 0 ? (op(c)?.props ? c : 1) : 0)
  // Rock that touches no air within one cell is never reached: skip it to keep the world small.
  const near = new Uint8Array(cell.length)
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) {
    if (cell[at(i, j, k)] > 0) continue
    for (let a = Math.max(0, i - 1); a <= Math.min(nx - 1, i + 1); a++) for (let b = Math.max(0, j - 1); b <= Math.min(ny - 1, j + 1); b++) for (let c = Math.max(0, k - 1); c <= Math.min(nz - 1, k + 1); c++) near[at(a, b, c)] = 1
  }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) for (let k = 0; k < nz; k++) {
    const s = at(i, j, k), t = tag(cell[s])
    if (!t || used[s] || !near[s]) continue
    const ok = (a, b, c) => { const q = at(a, b, c); return !used[q] && tag(cell[q]) === t }
    let k1 = k + 1, i1 = i + 1, j1 = j + 1
    while (k1 < nz && ok(i, j, k1)) k1++
    grow: while (i1 < nx) { for (let c = k; c < k1; c++) if (!ok(i1, j, c)) break grow; i1++ }
    up: while (j1 < ny) { for (let a = i; a < i1; a++) for (let c = k; c < k1; c++) if (!ok(a, j1, c)) break up; j1++ }
    for (let a = i; a < i1; a++) for (let b = j; b < j1; b++) for (let c = k; c < k1; c++) used[at(a, b, c)] = 1
    out.push({ min: [P[0][i], P[1][j], P[2][k]], max: [P[0][i1], P[1][j1], P[2][k1]], props: t > 1 ? op(t).props : null })
  }
  return out
}

// Visible faces, merged into rectangles, plus edges. Each face: { axis, dir, at, u0, u1, v0, v1, mat, room }
// where u and v run along the other two axes in order (x: y,z  y: x,z  z: x,y).
function faces({ P, nx, ny, nz, get, op }) {
  const N = [nx, ny, nz], out = [], lines = []
  for (let axis = 0; axis < 3; axis++) {
    const U = axis === 0 ? 1 : 0, V = axis === 2 ? 1 : 2, nu = N[U], nv = N[V]
    const cellAt = (d, u, v) => { const c = [0, 0, 0]; c[axis] = d; c[U] = u; c[V] = v; return get(...c) }
    for (let d = 0; d <= N[axis]; d++) for (const dir of [1, -1]) {
      // dir = 1: air above the plane, solid below it.
      const mask = new Array(nu * nv).fill(null)
      let any = false
      for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) {
        const lo = cellAt(d - 1, u, v), hi = cellAt(d, u, v), air = dir > 0 ? hi : lo, rock = dir > 0 ? lo : hi
        if (air >= 0 || rock <= 0) continue
        const room = op(air), stuff = op(rock), st = room.style ?? {}
        const mat = stuff?.mat ?? (axis === 1 ? (dir > 0 ? st.floor : st.ceil) : st.wall) ?? 'stone'
        if (mat === 'none' || mat === 'sky') continue
        mask[u * nv + v] = mat; any = true
      }
      if (!any) continue
      for (let u = 0; u < nu; u++) for (let v = 0; v < nv; v++) {
        const m = mask[u * nv + v]
        if (!m) continue
        let v1 = v + 1, u1 = u + 1
        while (v1 < nv && mask[u * nv + v1] === m) v1++
        grow: while (u1 < nu) { for (let q = v; q < v1; q++) if (mask[u1 * nv + q] !== m) break grow; u1++ }
        for (let a = u; a < u1; a++) for (let b = v; b < v1; b++) mask[a * nv + b] = null
        out.push({ axis, dir, at: P[axis][d], u0: P[U][u], u1: P[U][u1], v0: P[V][v], v1: P[V][v1], mat: m })
      }
    }
    // Ink: a line along this axis wherever the four cells around it do not form a flat surface.
    for (let u = 1; u < nu; u++) for (let v = 1; v < nv; v++) {
      let from = -1
      for (let d = 0; d <= N[axis]; d++) {
        let on = false
        if (d < N[axis]) {
          const q = [cellAt(d, u - 1, v - 1) > 0, cellAt(d, u, v - 1) > 0, cellAt(d, u - 1, v) > 0, cellAt(d, u, v) > 0], n = q.filter(Boolean).length
          on = n === 1 || n === 3 || (n === 2 && q[0] === q[3])
          // No line where every surface meeting here is open sky.
          if (on) { const c = [cellAt(d, u - 1, v - 1), cellAt(d, u, v - 1), cellAt(d, u - 1, v), cellAt(d, u, v)], seen = (a, b, ax) => { if (a > 0 === b > 0) return false; const air = a < 0 ? a : b, rock = a < 0 ? b : a, st = op(air)?.style ?? {}, m = op(rock)?.mat ?? (ax === 1 ? (a > 0 ? st.floor : st.ceil) : st.wall); return m !== 'none' && m !== 'sky' }; on = seen(c[0], c[1], U) || seen(c[2], c[3], U) || seen(c[0], c[2], V) || seen(c[1], c[3], V) }
        }
        if (on && from < 0) from = d
        if (!on && from >= 0) { const a = [0, 0, 0], b = [0, 0, 0]; a[axis] = P[axis][from]; b[axis] = P[axis][d]; a[U] = b[U] = P[U][u]; a[V] = b[V] = P[V][v]; lines.push([a, b]); from = -1 }
      }
    }
  }
  return { faces: out, lines }
}
