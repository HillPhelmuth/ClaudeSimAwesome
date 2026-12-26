// Lone bright specks are pulled down to their neighbours, then remaining grain is averaged between pixels of like brightness and cover.
const LOW = 0.1, HIGH = 0.2, PULL = 10
export function clean(d, w, h) {
  for (let i = 0; i < d.length; i += 4) if (!(d[i] >= 0 && d[i + 1] >= 0 && d[i + 2] >= 0 && d[i + 3] >= 0 && d[i] + d[i + 1] + d[i + 2] < 1e6)) { const j = i >= 4 ? i - 4 : i + 4; for (let c = 0; c < 4; c++) d[i + c] = d[j + c] || 0 } // a path in a million goes wrong; borrow from next door
  const L = new Float32Array(w * h), lum = (i) => Math.log2(0.02 + 0.3 * d[i] + 0.6 * d[i + 1] + 0.1 * d[i + 2]); for (let i = 0; i < L.length; i++) L[i] = lum(i * 4)
  const near = [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1], src = d.slice(); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (d[i * 4 + 3] < 0.02) continue; let a = -99, b = -99; for (const o of near) { const v = L[i + o]; if (v > a) { b = a; a = v } else if (v > b) b = v } if (L[i] > b + 0.35) { const k = 2 ** (b - L[i]); for (let c = 0; c < 3; c++) src[i * 4 + c] *= k; L[i] = b } }
  // how speckled each spot is: grain disagrees with the median of its neighbours, a real edge does not
  const grain = new Float32Array(w * h), nine = new Float32Array(9); for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (d[i * 4 + 3] < 0.02) continue; let n = 0; for (let v = -w; v <= w; v += w) for (let u = -1; u <= 1; u++) nine[n++] = L[i + v + u]; nine.sort(); grain[i] = Math.min(1.5, Math.abs(L[i] - nine[4])) }
  const G = [1, 0.61, 0.14], S = new Float32Array(w * h); for (let y = 3; y < h - 3; y++) for (let x = 3; x < w - 3; x++) { let g = 0; for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) g += grain[(y + v) * w + x + u]; S[y * w + x] = g / 49 }
  let from = src; for (const step of [1, 2, 3]) { // each pass reaches further, the later ones only where it is grainy
    const to = from.slice(), m = 2 * step; for (let y = m; y < h - m; y++) for (let x = m; x < w - m; x++) { const i = y * w + x, al = from[i * 4 + 3], s = S[i]; if (al < 0.02 || (step > 1 && s < HIGH)) continue; const tight = 4.2 / (1 + Math.max(0, s - LOW) * PULL); let W = 0, r = 0, g = 0, b = 0; for (let v = -2; v <= 2; v++) for (let u = -2; u <= 2; u++) { const j = i + (v * w + u) * step, dl = (L[j] - L[i]) * tight, da = (from[j * 4 + 3] - al) * 8, k = G[Math.abs(u)] * G[Math.abs(v)] * Math.exp(-dl * dl - da * da); W += k; r += k * from[j * 4]; g += k * from[j * 4 + 1]; b += k * from[j * 4 + 2] } to[i * 4] = r / W; to[i * 4 + 1] = g / W; to[i * 4 + 2] = b / W }
    from = to; for (let i = 0; i < L.length; i++) if (S[i] >= HIGH) L[i] = Math.log2(0.02 + 0.3 * to[i * 4] + 0.6 * to[i * 4 + 1] + 0.1 * to[i * 4 + 2])
  }
  d.set(from)
  return d
}
