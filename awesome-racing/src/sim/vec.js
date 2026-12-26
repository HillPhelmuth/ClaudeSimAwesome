// Bare-array vectors and quaternions [x, y, z, w]; no allocation in the hot paths.
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
export const cross = (a, b, o = [0, 0, 0]) => { const x = a[1] * b[2] - a[2] * b[1], y = a[2] * b[0] - a[0] * b[2], z = a[0] * b[1] - a[1] * b[0]; o[0] = x; o[1] = y; o[2] = z; return o }
export const len = (a) => Math.hypot(a[0], a[1], a[2])
export const norm = (a) => { const l = len(a) || 1; a[0] /= l; a[1] /= l; a[2] /= l; return a }
export const addS = (a, b, s) => { a[0] += b[0] * s; a[1] += b[1] * s; a[2] += b[2] * s; return a }
export const set = (a, x, y, z) => { a[0] = x; a[1] = y; a[2] = z; return a }
export const copy = (a, b) => { a[0] = b[0]; a[1] = b[1]; a[2] = b[2]; return a }

// rotate v by q
export const rot = (q, v, o = [0, 0, 0]) => {
  const [x, y, z, w] = q, a = v[0], b = v[1], c = v[2]
  const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a)
  o[0] = a + w * tx + y * tz - z * ty; o[1] = b + w * ty + z * tx - x * tz; o[2] = c + w * tz + x * ty - y * tx
  return o
}
// rotate v by the inverse of q
export const unrot = (q, v, o = [0, 0, 0]) => rot([-q[0], -q[1], -q[2], q[3]], v, o)

// orientation whose local axes are x = left, y = up, z = forward
export const fromBasis = (up, fwd, q = [0, 0, 0, 1]) => {
  const l = cross(up, fwd), m00 = l[0], m10 = l[1], m20 = l[2], m01 = up[0], m11 = up[1], m21 = up[2], m02 = fwd[0], m12 = fwd[1], m22 = fwd[2], t = m00 + m11 + m22
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); q[3] = 0.25 / s; q[0] = (m21 - m12) * s; q[1] = (m02 - m20) * s; q[2] = (m10 - m01) * s }
  else if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); q[3] = (m21 - m12) / s; q[0] = 0.25 * s; q[1] = (m01 + m10) / s; q[2] = (m02 + m20) / s }
  else if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); q[3] = (m02 - m20) / s; q[0] = (m01 + m10) / s; q[1] = 0.25 * s; q[2] = (m12 + m21) / s }
  else { const s = 2 * Math.sqrt(1 + m22 - m00 - m11); q[3] = (m10 - m01) / s; q[0] = (m02 + m20) / s; q[1] = (m12 + m21) / s; q[2] = 0.25 * s }
  return q
}
