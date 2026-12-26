// Texture loading.
import * as THREE from 'three'

export const BASE = import.meta.env.BASE_URL + 'assets/'
const loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
export const image = (file) => loader.loadAsync(BASE + file)

// Many same-sized pictures in one array texture, so one shader can blend any of them with a single texture slot.
export async function pictureArray(names, size = 1024, aniso = 8) {
  const c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(size * size * 4 * names.length), imgs = await Promise.all(names.map((n) => image(`tex/${n}.webp`)))
  imgs.forEach((im, i) => { g.clearRect(0, 0, size, size); g.drawImage(im, 0, 0, size, size); out.set(g.getImageData(0, 0, size, size).data, i * size * size * 4) })
  const t = new THREE.DataArrayTexture(out, size, size, names.length)
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = aniso; t.needsUpdate = true
  return t
}
export async function picture(file, { srgb = false, repeat = false, aniso = 4, mips = true } = {}) {
  const t = new THREE.Texture(await image(file))
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.flipY = false; t.anisotropy = aniso; t.generateMipmaps = mips; if (!mips) t.minFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}
export function dataTexture(data, w, h, format, type, { linear = true, mips = false, wrapS, wrapT, aniso = 1 } = {}) {
  const t = new THREE.DataTexture(data, w, h, format, type)
  t.magFilter = linear ? THREE.LinearFilter : THREE.NearestFilter
  t.minFilter = mips ? THREE.LinearMipmapLinearFilter : t.magFilter
  t.generateMipmaps = mips; t.anisotropy = aniso
  if (wrapS) t.wrapS = wrapS
  if (wrapT) t.wrapT = wrapT
  t.needsUpdate = true
  return t
}
