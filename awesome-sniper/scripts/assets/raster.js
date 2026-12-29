// A small software rasteriser for baking scans into pictures: orthographic, cut-out aware, supersampled.
export class Raster {
  constructor(w, h, ss = 3) { this.w = w; this.h = h; this.ss = ss; this.W = w * ss; this.H = h * ss; const n = this.W * this.H; this.z = new Float32Array(n).fill(-1e9); this.c = new Uint8Array(n * 3); this.n = new Int8Array(n * 3); this.a = new Uint8Array(n) }
  // tri(list): frame = { o, x, y, z } maps world to picture metres; px = picture pixels per metre; tile = [x, y, w, h] in output pixels
  draw(mesh, tris, tex, f, px, [tx, ty, tw, th], ao) {
    const { pos, nor, uv, idx } = mesh, { W, z, c, n, a, ss } = this, S = px * ss, X0 = tx * ss, Y0 = ty * ss, X1 = X0 + tw * ss, Y1 = Y0 + th * ss, { data, alpha, size, flip } = tex, cnt = tris ? tris.length : idx.length / 3, P = [0, 0, 0, 0, 0, 0, 0, 0, 0], o = f.o
    for (let q = 0; q < cnt; q++) {
      const t = (tris ? tris[q] : q) * 3, i0 = idx[t], i1 = idx[t + 1], i2 = idx[t + 2]
      for (let k = 0; k < 3; k++) { const i = (k === 0 ? i0 : k === 1 ? i1 : i2) * 3, x = pos[i] - o[0], y = pos[i + 1] - o[1], w = pos[i + 2] - o[2]; P[k * 3] = X0 + (x * f.x[0] + y * f.x[1] + w * f.x[2]) * S; P[k * 3 + 1] = Y0 + (x * f.y[0] + y * f.y[1] + w * f.y[2]) * S; P[k * 3 + 2] = x * f.z[0] + y * f.z[1] + w * f.z[2] }
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = P, D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay); if (Math.abs(D) < 1e-9) continue
      const x0 = Math.max(X0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(X1 - 1, Math.floor(Math.max(ax, bx, cx) - 0.5)), y0 = Math.max(Y0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(Y1 - 1, Math.floor(Math.max(ay, by, cy) - 0.5))
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const u = x + 0.5, v = y + 0.5, w1 = ((u - ax) * (cy - ay) - (cx - ax) * (v - ay)) / D, w2 = ((bx - ax) * (v - ay) - (u - ax) * (by - ay)) / D, w0 = 1 - w1 - w2; if (w0 < -1e-4 || w1 < -1e-4 || w2 < -1e-4) continue
        const d = w0 * az + w1 * bz + w2 * cz, k = x + y * W; if (d <= z[k]) continue
        let s = uv[i0 * 2] * w0 + uv[i1 * 2] * w1 + uv[i2 * 2] * w2, r = uv[i0 * 2 + 1] * w0 + uv[i1 * 2 + 1] * w1 + uv[i2 * 2 + 1] * w2; s -= Math.floor(s); r -= Math.floor(r); if (flip) r = 1 - r; const e = Math.min(size - 1, (s * size) | 0) + Math.min(size - 1, (r * size) | 0) * size; if (alpha && alpha[e] < 110) continue
        z[k] = d; c[k * 3] = data[e * 3]; c[k * 3 + 1] = data[e * 3 + 1]; c[k * 3 + 2] = data[e * 3 + 2]; const nx = nor[i0 * 3] * w0 + nor[i1 * 3] * w1 + nor[i2 * 3] * w2, ny = nor[i0 * 3 + 1] * w0 + nor[i1 * 3 + 1] * w1 + nor[i2 * 3 + 1] * w2, nz = nor[i0 * 3 + 2] * w0 + nor[i1 * 3 + 2] * w1 + nor[i2 * 3 + 2] * w2, l = 126 / (Math.hypot(nx, ny, nz) || 1), sg = nx * f.z[0] + ny * f.z[1] + nz * f.z[2] < 0 && f.face ? -1 : 1; n[k * 3] = nx * l * sg; n[k * 3 + 1] = ny * l * sg; n[k * 3 + 2] = nz * l * sg; a[k] = ao ? ao(i0) : 255
      }
    }
  }
  // averages the fine picture down. Colour is squared before mixing, so it stays right in light. Returns { col: rgba, nor: xyz + openness }
  resolve(spread = 8) {
    const { w, h, W, ss } = this, col = new Uint8Array(w * h * 4), nor = new Uint8Array(w * h * 4), m = ss * ss
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let r = 0, g = 0, b = 0, q = 0, nx = 0, ny = 0, nz = 0, ao = 0; for (let j = 0; j < ss; j++) for (let i = 0; i < ss; i++) { const k = x * ss + i + (y * ss + j) * W; if (this.z[k] < -1e8) continue; q++; r += this.c[k * 3] ** 2; g += this.c[k * 3 + 1] ** 2; b += this.c[k * 3 + 2] ** 2; nx += this.n[k * 3]; ny += this.n[k * 3 + 1]; nz += this.n[k * 3 + 2]; ao += this.a[k] } const o = (x + y * w) * 4; if (q) { col[o] = Math.sqrt(r / q); col[o + 1] = Math.sqrt(g / q); col[o + 2] = Math.sqrt(b / q); col[o + 3] = Math.round((q / m) * 255); const l = Math.hypot(nx, ny, nz) || 1; nor[o] = 128 + (nx / l) * 127; nor[o + 1] = 128 + (ny / l) * 127; nor[o + 2] = 128 + (nz / l) * 127; nor[o + 3] = Math.max(8, ao / q) } }
    return dilate(col, nor, w, h, spread)
  }
}
// lets colour bleed outward under the empty parts, so shrinking never pulls in black
function dilate(col, nor, w, h, n) {
  const has = new Uint8Array(w * h); for (let i = 0; i < w * h; i++) has[i] = col[i * 4 + 3] > 0 ? 1 : 0; let edge = []; for (let i = 0; i < w * h; i++) if (has[i]) edge.push(i)
  for (let it = 0; it < n * 6 && edge.length; it++) { const next = []; for (const i of edge) { const x = i % w, y = (i / w) | 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy; if (a < 0 || b < 0 || a >= w || b >= h) continue; const k = a + b * w; if (has[k]) continue; has[k] = 1; for (let c = 0; c < 3; c++) { col[k * 4 + c] = col[i * 4 + c]; nor[k * 4 + c] = nor[i * 4 + c] } nor[k * 4 + 3] = nor[i * 4 + 3]; next.push(k) } } edge = next }
  return { col, nor }
}
