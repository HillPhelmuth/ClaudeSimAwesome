// A saved match as text: typed arrays become run-length coded base64, everything else is plain JSON.
const KINDS = { Uint8Array, Int32Array, Float32Array, Int16Array }
const toB64 = (u8) => { let s = ''; for (let i = 0; i < u8.length; i += 8192) s += String.fromCharCode(...u8.subarray(i, i + 8192)); return btoa(s) }
const fromB64 = (t) => { const s = atob(t), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a }
function squeeze(a) { const out = []; for (let i = 0; i < a.length;) { let n = 1; while (n < 255 && i + n < a.length && a[i + n] === a[i]) n++; out.push(n, a[i]); i += n } return Uint8Array.from(out) }
function expand(a, n) { const out = new Uint8Array(n); let k = 0; for (let i = 0; i < a.length; i += 2) { out.fill(a[i + 1], k, k + a[i]); k += a[i] } return out }
export const pack = (s) => JSON.stringify(s, (_, v) => {
  if (!ArrayBuffer.isView(v)) return v
  const kind = v.constructor.name, bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength), z = kind === 'Uint8Array' ? squeeze(bytes) : null
  return z && z.length < bytes.length ? { $z: toB64(z), n: v.length } : { $: kind, d: toB64(bytes) }
})
export const unpack = (t) => JSON.parse(t, (_, v) => {
  if (v && typeof v === 'object') { if (typeof v.$z === 'string') return expand(fromB64(v.$z), v.n); if (typeof v.$ === 'string' && KINDS[v.$]) { const b = fromB64(v.d); return new KINDS[v.$](b.buffer) } }
  return v
})
