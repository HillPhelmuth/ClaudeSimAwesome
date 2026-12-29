// The paper map, printed once from the real ground: ten-metre contours, woods, crags, water, tracks and buildings.
const N = 2048, mix = (a, b, k) => a + (b - a) * k, PAPER = [226, 219, 198], WOOD = [176, 192, 146], CRAG = [203, 194, 182], WATER = [120, 160, 178], TRACK = [246, 239, 220], LINE = [150, 101, 62]
let sheet = null
export function print(T, plots) {
  if (sheet) return sheet; const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = N; const im = g.createImageData(N, N), D = im.data, { H, wood, rock, path, damp } = T
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const k = i + j * N, r = i < N - 1 ? k + 1 : k, d = j < N - 1 ? k + N : k, h = H[k], gx = H[r] - h, gz = H[d] - h, s = Math.hypot(gx, gz), w = Math.min(1, wood[k] / 150), q = Math.min(1, rock[k] / 170), p = path[k] > 90 ? 1 : 0, u = damp[k] > 236 ? 1 : 0, lit = 1 - Math.max(-0.1, Math.min(0.2, (gx + gz) * -0.09))
    const m = h % 10, e = Math.min(m, 10 - m) / Math.max(s, 0.02), line = Math.max(0, Math.min(1, 1.15 - e)) * (Math.round(h / 10) % 5 === 0 ? 0.95 : 0.42)
    for (let n = 0; n < 3; n++) { let v = mix(mix(PAPER[n], WOOD[n], w), CRAG[n], q); if (p) v = TRACK[n]; if (u) v = WATER[n]; v *= lit; D[k * 4 + n] = mix(v, LINE[n], u ? 0 : line) } D[k * 4 + 3] = 255
  }
  g.putImageData(im, 0, 0); const X = (v) => (v + T.half) / 2; g.lineCap = g.lineJoin = 'round'
  for (const [w, col] of [[7, '#4b83a0']]) { g.strokeStyle = col; g.lineWidth = w; g.beginPath(); T.head.river.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), X(p[1]))); g.stroke() }
  for (const r of T.head.roads) for (const [w, col] of r.kind === 'road' ? [[4.2, '#5b4632'], [2.4, '#f6efdc']] : [[1.3, '#5b4632']]) { g.strokeStyle = col; g.lineWidth = w; g.setLineDash(r.kind === 'road' ? [] : [6, 4]); g.beginPath(); r.line.forEach((p, i) => g[i ? 'lineTo' : 'moveTo'](X(p[0]), X(p[1]))); g.stroke() } g.setLineDash([])
  g.fillStyle = '#35291f'; for (const p of Object.values(plots)) for (const f of p.foot) { if (f.w > 14 || f.w < 1.6) continue; g.save(); g.translate(X(f.p[0]), X(f.p[2])); g.rotate(f.turn); g.fillRect(-(f.w - 0.6) / 2, -(f.d - 0.6) / 2, f.w - 0.6, f.d - 0.6); g.restore() } return (sheet = c)
}
export const compass8 = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW']
// view: { x, z, span } span in metres across the shorter side
export function draw(cv, base, T, view, layers) {
  const r = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight; if (!W || !H) return; if (cv.width !== Math.round(W * r)) cv.width = Math.round(W * r); if (cv.height !== Math.round(H * r)) cv.height = Math.round(H * r)
  const g = cv.getContext('2d'), k = Math.min(W, H) / view.span, X = (x) => W / 2 + (x - view.x) * k, Y = (z) => H / 2 + (z - view.z) * k; g.setTransform(r, 0, 0, r, 0, 0); g.fillStyle = '#e2dbc6'; g.fillRect(0, 0, W, H); g.imageSmoothingQuality = 'high'; g.drawImage(base, X(-T.half), Y(-T.half), T.half * 2 * k, T.half * 2 * k)
  const step = view.span > 2600 ? 500 : view.span > 900 ? 250 : 100; g.strokeStyle = '#3c5f7a55'; g.lineWidth = 1; g.fillStyle = '#2f4f68'; g.font = '600 12px Bahnschrift, "DIN Alternate", sans-serif'; g.textBaseline = 'top'; g.beginPath(); for (let v = -2000; v <= 2000; v += step) { g.moveTo(Math.round(X(v)) + 0.5, 0); g.lineTo(Math.round(X(v)) + 0.5, H); g.moveTo(0, Math.round(Y(v)) + 0.5); g.lineTo(W, Math.round(Y(v)) + 0.5) } g.stroke()
  // scale, in squares of the grid
  const bar = step * k; g.fillStyle = '#25281f'; g.fillRect(14, H - 20, bar, 4); g.fillStyle = '#e2dbc6'; g.fillRect(14 + bar / 2, H - 19, bar / 2 - 1, 2); g.fillStyle = '#25281f'; g.fillText(`${step} m`, 14, H - 38)
  g.textBaseline = 'middle'; const halo = (s, x, y, col = '#25281f', a = 'left', f = 15) => { g.font = `600 ${f}px Bahnschrift, "DIN Alternate", sans-serif`; g.textAlign = a; g.lineWidth = 4; g.strokeStyle = '#ece6d4'; g.lineJoin = 'round'; g.strokeText(s, x, y); g.fillStyle = col; g.fillText(s, x, y); g.textAlign = 'left' }
  for (const L of layers) {
    const x = X(L.p[0]), y = Y(L.p[1]); if (x < -80 || y < -80 || x > W + 80 || y > H + 80) continue
    if (L.k === 'way') { g.strokeStyle = '#b3321f'; g.lineWidth = 2; g.setLineDash([5, 5]); g.beginPath(); g.moveTo(x, y); g.lineTo(X(L.to[0]), Y(L.to[1])); g.stroke(); g.setLineDash([]) }
    else if (L.k === 'sight') { const a = Math.atan2(Y(L.to[1]) - y, X(L.to[0]) - x), d = Math.hypot(X(L.to[0]) - x, Y(L.to[1]) - y); g.fillStyle = '#b3321f1c'; g.beginPath(); g.moveTo(x, y); g.arc(x, y, d, a - 0.09, a + 0.09); g.fill() }
    else if (L.k === 'hide') { g.beginPath(); g.arc(x, y, L.on ? 14 : 11, 0, 7); g.fillStyle = L.on ? '#b3321f' : '#ece6d4'; g.fill(); g.lineWidth = 2; g.strokeStyle = L.on ? '#ece6d4' : '#b3321f'; g.stroke(); g.font = '600 15px Bahnschrift, sans-serif'; g.textAlign = 'center'; g.fillStyle = L.on ? '#fff' : '#b3321f'; g.fillText(L.n, x, y + 1); g.textAlign = 'left' }
    else if (L.k === 'exit') { g.strokeStyle = '#ece6d4'; for (const [w, c] of [[6, '#ece6d4'], [3, '#1d4f36']]) { g.lineWidth = w; g.strokeStyle = c; g.beginPath(); g.moveTo(x - 8, y + 7); g.lineTo(x, y - 8); g.lineTo(x + 8, y + 7); g.stroke() } if (L.text) halo(L.text, x + 13, y, '#1d4f36', 'left', 14) }
    else if (L.k === 'aim') { g.strokeStyle = '#b3321f'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 17, 0, 7); g.moveTo(x - 25, y); g.lineTo(x - 9, y); g.moveTo(x + 9, y); g.lineTo(x + 25, y); g.moveTo(x, y - 25); g.lineTo(x, y - 9); g.moveTo(x, y + 9); g.lineTo(x, y + 25); g.stroke(); if (L.text) halo(L.text, x, y - 36, '#8f2616', 'center', 16) }
    else if (L.k === 'mark') { for (const [w, c] of [[6, '#ece6d4'], [3, '#1c4a7d']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); g.stroke() } if (L.text) halo(L.text, x + 11, y, '#1c4a7d', 'left', 14) }
    else if (L.k === 'me') { g.save(); g.translate(x, y); g.rotate(L.yaw); for (const [s, c] of [[1.35, '#ece6d4'], [1, '#111']]) { g.fillStyle = c; g.beginPath(); g.moveTo(0, -12 * s); g.lineTo(8 * s, 9 * s); g.lineTo(0, 5 * s); g.lineTo(-8 * s, 9 * s); g.fill() } g.restore() }
    else if (L.k === 'text') halo(L.text, x, y, '#25281f', 'center', 13)
  }
  g.font = '600 14px Bahnschrift, sans-serif'; g.fillStyle = '#25281f'; g.textAlign = 'center'; g.fillText('N', W - 22, 46); g.beginPath(); g.moveTo(W - 22, 12); g.lineTo(W - 16, 34); g.lineTo(W - 22, 29); g.lineTo(W - 28, 34); g.fill(); g.textAlign = 'left'
}
