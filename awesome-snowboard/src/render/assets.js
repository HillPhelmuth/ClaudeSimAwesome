// Texture loading, and the shared bits every ordinary material needs: mountain shade, settled snow, wetness.
import * as THREE from 'three'

const BASE = import.meta.env.BASE_URL + 'assets/'
const loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'none', premultiplyAlpha: 'none', colorSpaceConversion: 'none' })
export const image = (name) => loader.loadAsync(`${BASE}tex/${name}.webp`)
export async function gunzip(url, onProgress) {
  const r = await fetch(url); if (!r.ok) throw new Error(`${url}: ${r.status}`)
  const total = +r.headers.get('content-length') || 12.5e6; let got = 0; const count = new TransformStream({ transform(c, k) { got += c.byteLength; onProgress?.(Math.min(1, got / total)); k.enqueue(c) } })
  // some servers already unpack .gz-like bodies, so look at the first bytes rather than trusting headers
  const buf = await new Response(r.body.pipeThrough(count)).arrayBuffer(), b = new Uint8Array(buf, 0, 2); if (b[0] !== 0x1f || b[1] !== 0x8b) return buf
  return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
}
export async function detailArray(names, size = 1024) {
  const c = new OffscreenCanvas(size, size), g = c.getContext('2d', { willReadFrequently: true }), out = new Uint8Array(size * size * 4 * names.length), imgs = await Promise.all(names.map(image))
  imgs.forEach((im, i) => { g.drawImage(im, 0, 0, size, size); out.set(g.getImageData(0, 0, size, size).data, i * size * size * 4) })
  const t = new THREE.DataArrayTexture(out, size, size, names.length); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t
}
const cache = new Map()
export function texture(name, { srgb = name.endsWith('_col'), repeat = [1, 1] } = {}) {
  const key = name + repeat; if (cache.has(key)) return cache.get(key)
  const t = new THREE.Texture(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.flipY = false
  t.ready = image(name).then((im) => { t.image = im; t.needsUpdate = true; return t }); cache.set(key, t); return t
}

// Up to eight lamps near the camera plus the rider's headlamp, shared by the snow shader and every ordinary material.
export const LAMPS = `
  uniform vec4 uLamp[8]; uniform vec3 uLampC[8]; uniform float uLampN; uniform vec4 uHeadP; uniform vec3 uHeadD;
  vec3 lampLight(vec3 p, vec3 n){ vec3 s = vec3(0.0); if (uLampN > 0.5) for (int i = 0; i < 8; i++) { vec3 d = uLamp[i].xyz - p; float r2 = dot(d, d), R = uLamp[i].w, k = clamp(1.0 - r2 / (R * R), 0.0, 1.0); if (k <= 0.0) continue; float r = sqrt(r2); s += uLampC[i] * (k * k * clamp(dot(n, d) / r * 0.8 + 0.2, 0.0, 1.0) / (1.0 + r2 * 0.02)); }
    if (uHeadP.w > 0.0) { vec3 d = uHeadP.xyz - p; float r = length(d); d /= max(r, 0.01); float c = dot(-d, uHeadD); s += vec3(1.0, 0.96, 0.88) * uHeadP.w * (smoothstep(0.86, 0.985, c) + 0.12 * smoothstep(0.5, 0.95, c)) * clamp(dot(n, d) * 0.75 + 0.25, 0.0, 1.0) / (1.0 + r * r * 0.012); } return s; }`

// Teach a standard material about the mountain: ridges shade it, snow settles on what faces up, frost creeps in.
export function lit(mat, shared, o = {}) {
  const id = `${o.snow ? 's' : ''}${o.nrh ? 'n' : ''}${o.key ?? ''}`; mat.userData.snow = { value: o.snow ?? 0 }
  mat.onBeforeCompile = (s) => {
    for (const k of ['uLamp', 'uLampC', 'uLampN', 'uHeadP', 'uHeadD']) s.uniforms[k] = shared[k]; s.uniforms.tShade = shared.tShade; s.uniforms.uCover = shared.uCover; s.uniforms.uSettle = mat.userData.snow; if (o.uniforms) Object.assign(s.uniforms, o.uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; varying vec3 vWn; ${o.vHead ?? ''}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n${o.vert ?? ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>
        { vec4 wq = vec4(transformed, 1.0); vec3 wn = objectNormal;
        #ifdef USE_INSTANCING
          wq = instanceMatrix * wq; wn = mat3(instanceMatrix) * wn;
        #endif
        vWp = (modelMatrix * wq).xyz; vWn = mat3(modelMatrix) * wn; }`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; varying vec3 vWn; uniform sampler2D tShade; uniform float uCover, uSettle; ${LAMPS} ${o.fHead ?? ''}
      float lum3(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${o.color ?? ''}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${o.rough ?? ''}\n${o.snow ? `
        float settle; { vec3 wn = normalize(vWn); float g = fract(sin(dot(floor(vWp.xz * 40.0), vec2(12.99, 78.2))) * 43758.5) * 0.12; settle = smoothstep(0.42, 0.7, wn.y + g + (uSettle - 0.5) * 0.5) * clamp(uSettle * 1.4 + uCover, 0.0, 1.0); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.92, 0.95), settle); roughnessFactor = mix(roughnessFactor, 0.75, settle); }` : ''}`)
      .replace('#include <normal_fragment_maps>', `${o.nrh ? `
        { vec3 nm = texture2D(normalMap, vNormalMapUv).xyz; vec3 mapN = vec3(nm.xy * 2.0 - 1.0, 0.0); mapN.xy *= normalScale; mapN.z = sqrt(max(0.0, 1.0 - dot(mapN.xy, mapN.xy))); normal = normalize(tbn * mapN); }` : '#include <normal_fragment_maps>'}\n${o.normal ?? ''}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${o.snow ? 'metalnessFactor *= 1.0 - settle;' : ''}\n${o.metal ?? ''}`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(/getSunShadow\( sunShadowMap/g, 'terrainShade(vWp.xz) * getSunShadow( sunShadowMap'))
      .replace('void main() {', 'float terrainShade(vec2 p){ return max(abs(p.x), abs(p.y)) < 4090.0 ? texture2D(tShade, (p + 4096.0) / 8192.0).r : 1.0; }\nvoid main() {')
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * lampLight(vWp, normalize(vWn) * (gl_FrontFacing ? 1.0 : -1.0));\n${o.end ?? ''}\n#include <opaque_fragment>`)
    if (o.nrh) s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>').replace('float roughnessFactor = roughness;', '').replace('#ifdef USE_ROUGHNESSMAP', '#if 0')
    o.compile?.(s)
  }
  mat.customProgramCacheKey = () => 'lit' + id; return mat
}
// a standard material from one of the packed sets (colour, and normal.xy + roughness in blue)
export function surfaceMat(name, shared, o = {}) {
  const r = o.repeat ?? [1, 1], m = new THREE.MeshStandardMaterial({ map: texture(`${name}_col`, { repeat: r }), normalMap: texture(`${name}_nrh`, { repeat: r }), color: o.tint ?? 0xffffff, roughness: 1, metalness: o.metalness ?? 0, side: o.side ?? THREE.FrontSide }); m.normalScale.set(o.bump ?? 1, o.bump ?? 1)
  return lit(m, shared, { ...o, nrh: true, key: `${o.key ?? ''}${o.world ? 'w' : ''}${o.rough ?? ''}`, rough: `roughnessFactor = roughness * texture2D(normalMap, vNormalMapUv).b;${o.rough ?? ''}` })
}
