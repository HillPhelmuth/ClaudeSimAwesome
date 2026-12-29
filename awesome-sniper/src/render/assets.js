// Loading: packed meshes, pictures, and stacks of pictures as one array texture.
import * as THREE from 'three'
const BASE = import.meta.env.BASE_URL + 'assets/', loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
export const image = (name) => loader.loadAsync(`${BASE}${name}.webp`)
export async function gunzip(url, onProgress, guess = 9.3e6) {
  const r = await fetch(BASE + url); if (!r.ok) throw new Error(`${url}: ${r.status}`); const total = +r.headers.get('content-length') || guess; let got = 0; const count = new TransformStream({ transform(c, k) { got += c.byteLength; onProgress?.(Math.min(1, got / total)); k.enqueue(c) } })
  // some servers already unpack such files, so look at the first bytes rather than trusting headers
  const buf = await new Response(r.body.pipeThrough(count)).arrayBuffer(), b = new Uint8Array(buf, 0, 2); if (b[0] !== 0x1f || b[1] !== 0x8b) return buf; return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
export async function picture(name, { srgb = false, repeat = true, aniso = 4 } = {}) { const t = new THREE.Texture(await image(name)); t.flipY = false; t.premultiplyAlpha = false; if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true; return t }
// several pictures in one texture. Copied layer by layer straight from the decoded image, so alpha survives untouched
export async function stack(renderer, names, size, { srgb = false, repeat = true, aniso = 4 } = {}) {
  const t = new THREE.DataArrayTexture(null, size, size, names.length); t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.generateMipmaps = false; t.flipY = false; t.premultiplyAlpha = false; t.unpackAlignment = 4
  const imgs = await Promise.all(names.map(async (n) => { const im = await image(n); return im.width === size && im.height === size ? im : createImageBitmap(im, { resizeWidth: size, resizeHeight: size, resizeQuality: 'high', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }) }))
  const gl = renderer.getContext(), h = gl.createTexture(), P = renderer.properties.get(t), state = renderer.state, lv = Math.log2(size) + 1; state.activeTexture(gl.TEXTURE0); state.bindTexture(gl.TEXTURE_2D_ARRAY, h); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, lv, srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, size, size, names.length)
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); imgs.forEach((im, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, size, size, 1, gl.RGBA, gl.UNSIGNED_BYTE, im))
  gl.generateMipmap(gl.TEXTURE_2D_ARRAY); const w = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE; gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, w); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, w); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); const ex = renderer.extensions.get('EXT_texture_filter_anisotropic'); if (ex) gl.texParameterf(gl.TEXTURE_2D_ARRAY, ex.TEXTURE_MAX_ANISOTROPY_EXT, aniso); state.unbindTexture()
  P.__webglTexture = h; P.__webglInit = true; P.__version = t.version; imgs.forEach((im) => im.close()); return t
}
// a pack of meshes: [{ name, layer, box, geo }]
export async function meshes(file) {
  const buf = await (await fetch(`${BASE}${file}.bin`)).arrayBuffer(), n = new DataView(buf).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))), nv = head.reduce((s, h) => s + h.nv, 0), ni = head.reduce((s, h) => s + h.ni, 0); let o = 4 + n; const F = (c) => { const a = new Float32Array(buf, o, c); o += c * 4; return a }, pos = F(nv * 3), nor = F(nv * 3), uv = F(nv * 2), idx = new Uint32Array(buf, o, ni)
  return head.map((h) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos.slice(h.v * 3, (h.v + h.nv) * 3), 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor.slice(h.v * 3, (h.v + h.nv) * 3), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv.slice(h.v * 2, (h.v + h.nv) * 2), 2)); g.setIndex(new THREE.BufferAttribute(Uint16Array.from(idx.subarray(h.i, h.i + h.ni)), 1)); return { ...h, geo: g } })
}
export async function plant(name) {
  const buf = await (await fetch(`${BASE}plants/${name}.bin`)).arrayBuffer(), n = new DataView(buf).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); let o = 4 + n; const F = (c) => { const a = new Float32Array(buf, o, c); o += c * 4; return a }
  return { ...h, pos: F(h.verts * 3), nor: F(h.verts * 3), uv: F(h.verts * 2), dat: F(h.verts * 3), idx: new Uint32Array(buf, o, h.index) }
}
