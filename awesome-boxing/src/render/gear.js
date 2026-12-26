// Materials for gloves, boots, trunks and eyes. Artwork (seams, trim, lettering) is painted on canvases.
import * as THREE from 'three'
import { loadTex } from './fighter.js'
import { procTextures } from './proc.js'

function canvas(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); g.translate(0, h); g.scale(1, -1); draw(g, w, h) // y runs up, like v
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.wrapS = THREE.RepeatWrapping
  return t
}
// Projects a tiling texture along the three resting axes, so modelled gear needs no hand-made UVs.
function triplanar(m, { nor, rgh, scale, strength, extra = '', extraPars = '', bump = '', vert = '', vertPars = '', uniforms = {} }) {
  m.customProgramCacheKey = () => `tri-${scale}-${strength}-${extra.length}-${bump.length}`
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tNor: { value: nor }, tRgh: { value: rgh }, uBloodTex: { value: procTextures().noise } }, uniforms)
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vRest, vRestN; ${vertPars}`).replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = position; vRestN = normal; ${vert}`)
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vRest, vRestN; uniform sampler2D tNor, tRgh, uBloodTex; ${extraPars}
        vec3 triW(){ vec3 w = pow(abs(normalize(vRestN)), vec3(5.0)); return w / (w.x + w.y + w.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${extra}`)
      .replace('#include <roughnessmap_fragment>', `vec3 tw = triW(); vec3 tp = vRest * ${scale.toFixed(1)};
        float roughnessFactor = roughness * mix(0.75, 1.3, texture2D(tRgh, tp.zy).g * tw.x + texture2D(tRgh, tp.xz).g * tw.y + texture2D(tRgh, tp.xy).g * tw.z);`)
      .replace('#include <normal_fragment_maps>', `
        vec3 a = texture2D(tNor, tp.zy).xyz * 2.0 - 1.0, b = texture2D(tNor, tp.xz).xyz * 2.0 - 1.0, c = texture2D(tNor, tp.xy).xyz * 2.0 - 1.0;
        vec3 off = vec3(0.0, a.y, a.x) * tw.x + vec3(b.x, 0.0, b.y) * tw.y + vec3(c.x, c.y, 0.0) * tw.z;
        normal = normalize(normal + (viewMatrix * vec4(off, 0.0)).xyz * ${strength.toFixed(2)});${bump ? `
        { ${bump} }` : ''}`)
  }
  return m
}
const css = (c) => `#${new THREE.Color(c).getHexString()}`
const maps = {}
const T = (n) => (maps[n] ??= loadTex(`/assets/tex/${n}.webp`, n.endsWith('col'), true))

// Everything that makes a glove leather and not plastic: panels with sunken, stitched seams, creases where the hand bends,
// padding that is not quite even, and knuckles dulled by use. All in the glove's own space, in metres.
const GLOVE_GLSL = `uniform float uBlood; uniform vec3 uGo, uGx, uGy, uGz;
  vec3 gp(){ vec3 d = vRest - uGo; return vec3(dot(d, uGx), dot(d, uGy), dot(d, uGz)); }
  float gSeam(vec3 p){ float palm = abs(p.z + 0.012 + 0.25 * max(p.y - 0.1, 0.0)); float cap = abs(p.y - 0.034 - 1.4 * p.x * p.x); float a = step(0.036, p.y) * palm; a = p.y < 0.036 ? 1.0 : a; return min(a, p.z > -0.02 ? cap : 1.0); }
  float gHeight(vec3 p){
    float s = gSeam(p), h = -0.0016 * exp(-s * s / 0.0000022) + 0.0007 * exp(-pow(s - 0.0042, 2.0) / 0.000006);
    float st = step(0.0028, s) * step(s, 0.0044) * step(0.4, fract((p.x + p.y) * 210.0)); h += st * 0.00035;
    vec3 n = texture2D(uBloodTex, p.xy * 5.0 + p.z * 3.0).rgb, m = texture2D(uBloodTex, vec2(p.x * 9.0 + p.z * 6.0, p.y * 26.0)).rgb;
    float bend = smoothstep(0.1, 0.045, p.y) * smoothstep(0.0, 0.035, p.y), palm = smoothstep(0.0, -0.035, p.z);
    h += (n.r - 0.5) * 0.0042 * smoothstep(0.02, 0.07, p.y);
    h -= smoothstep(0.42, 0.68, m.g) * 0.0015 * bend * (0.35 + 0.65 * palm); h -= smoothstep(0.5, 0.66, m.b) * 0.0006 * palm * smoothstep(0.03, 0.08, p.y);
    return h; }`
export function gloveMaterial(L, shared, side = 1, axes = {}) {
  const map = canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = css(L.glove); g.fillRect(0, 0, w, h)
    const y = (v) => v * h // v = 0 at the cuff rim
    g.fillStyle = css(L.gloveTrim); g.fillRect(0, 0, w, y(0.3))
    g.fillStyle = 'rgba(0,0,0,.35)'; for (const v of [0.3, 0.035]) g.fillRect(0, y(v), w, 5)
    // wrist tape over the laces
    g.fillStyle = css(L.tape); g.fillRect(0, y(0.12), w, y(0.12))
    for (let i = 0; i < 130; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.07})`; g.fillRect(Math.random() * w, y(0.12) + Math.random() * y(0.12), 30 + Math.random() * 200, 1.5) }
    g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 3
    for (const x of [0.2, 0.8]) { g.beginPath(); g.moveTo(x * w, y(0.3)); g.bezierCurveTo((x + 0.03) * w, y(0.55), (x - 0.03) * w, y(0.8), x * w, h); g.stroke() }
    g.font = '700 64px Georgia'; g.textAlign = 'center'; g.fillStyle = css(L.gloveText)
    g.save(); g.translate(w * 0.5, y(0.44)); g.scale(side, -1); g.fillText(L.brand, 0, 0); g.restore()
  })
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.58, clearcoat: 0.16, clearcoatRoughness: 0.42, specularIntensity: 0.8, envMapIntensity: 0.8 })
  m.userData.blood = { value: 0 }; m.userData.squash = { value: 0 }
  return triplanar(m, { nor: T('leather_nor'), rgh: T('leather_rgh'), scale: 15, strength: 0.55, uniforms: { ...shared, ...axes, uBlood: m.userData.blood, uSquash: m.userData.squash }, extraPars: GLOVE_GLSL, bump: `vec3 q = gp(); float e = 0.0009, h0 = gHeight(q); vec3 gr = (vec3(gHeight(q + vec3(e, 0.0, 0.0)), gHeight(q + vec3(0.0, e, 0.0)), gHeight(q + vec3(0.0, 0.0, e))) - h0) / e; vec3 rn = normalize(vRestN); vec3 wg = uGx * gr.x + uGy * gr.y + uGz * gr.z; wg -= rn * dot(wg, rn);
          // the resting normal and the posed one differ by the wrist's rotation; carry the slope across in the glove's own frame
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition), rx = dFdx(vRest), ry = dFdy(vRest); vec3 r1 = cross(dy, normal), r2 = cross(normal, dx); float det = dot(dx, r1); normal = normalize(abs(det) * normal - sign(det) * (dot(wg, rx) * r1 + dot(wg, ry) * r2) / (1.0 + 70.0 * length(fwidth(vRest))));`,
    // the padding flattens and spreads where it lands
    vertPars: 'uniform float uSquash; uniform vec3 uGo, uGx, uGy, uGz;', vert: 'vec3 gq = vec3(dot(position - uGo, uGx), dot(position - uGo, uGy), dot(position - uGo, uGz)); float gk = smoothstep(0.05, 0.165, gq.y) * uSquash; transformed += -uGy * gk * 0.034 + (uGx * gq.x + uGz * gq.z) * smoothstep(0.03, 0.12, gq.y) * uSquash * 0.22;',
    extra: 'vec3 gg = gp(); float gs = gSeam(gg); diffuseColor.rgb *= mix(0.42, 1.0, smoothstep(0.0004, 0.0022, gs)); vec3 gw = texture2D(uBloodTex, gg.xy * 13.0 + gg.z * 9.0).rgb; float worn = smoothstep(0.075, 0.13, gg.y) * smoothstep(0.5, 0.75, gw.r * 0.6 + gw.g * 0.4); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 0.8 + vec3(0.02, 0.018, 0.016), worn * 0.7); diffuseColor.rgb *= mix(0.86, 1.06, texture2D(uBloodTex, gg.xy * 4.0 + gg.z * 3.0).b); float bn = texture2D(uBloodTex, vRest.xy * 17.0 + vRest.z * 13.0).r * 0.6 + texture2D(uBloodTex, vRest.zy * 5.0).g * 0.4; float bl = smoothstep(0.92 - uBlood * 0.42, 1.12 - uBlood * 0.42, bn + 0.14); diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.4, 0.08, 0.07) + vec3(0.05, 0.0, 0.0), bl * 0.85);' })
}
export function bootMaterial(L) {
  const map = canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = css(L.boot); g.fillRect(0, 0, w, h)
    g.fillStyle = css(L.bootSole); g.fillRect(0, 0, w, h * 0.13)
    g.fillStyle = css(L.bootTrim); g.fillRect(0, h * 0.95, w, h * 0.05)
    // tongue and lacing run up the front (u = 0 and u = 1)
    for (const c of [0, w]) {
      g.fillStyle = 'rgba(0,0,0,.4)'; g.fillRect(c - 46, h * 0.36, 92, h * 0.6)
      g.fillStyle = css(L.boot); g.fillRect(c - 36, h * 0.36, 72, h * 0.6)
      g.strokeStyle = css(L.lace); g.lineWidth = 9; g.lineCap = 'round'
      for (let i = 0; i < 12; i++) { const a = h * (0.38 + i * 0.047); g.beginPath(); g.moveTo(c - 48, a); g.lineTo(c + 48, a + h * 0.036); g.moveTo(c + 48, a); g.lineTo(c - 48, a + h * 0.036); g.stroke() }
    }
    g.fillStyle = css(L.bootTrim); for (const x of [0.25, 0.75]) { g.beginPath(); g.moveTo((x - 0.05) * w, h * 0.16); g.lineTo((x + 0.02) * w, h * 0.16); g.lineTo((x + 0.05) * w, h * 0.8); g.lineTo((x + 0.02) * w, h * 0.8); g.fill() }
  })
  return triplanar(new THREE.MeshPhysicalMaterial({ map, roughness: 0.55, clearcoat: 0.15, clearcoatRoughness: 0.4 }), { nor: T('vinyl_nor'), rgh: T('vinyl_rgh'), scale: 7, strength: 0.3 })
}
export function trunksMaterial(L) {
  const map = canvas(1024, 1024, (g, w, h) => {
    g.fillStyle = css(L.trunks); g.fillRect(0, 0, w, h)
    g.fillStyle = css(L.trunksTrim); g.fillRect(0, h * 0.915, w, h * 0.085)
    g.fillRect(0, 0, w, h * 0.035)
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(0,0,0,${0.02 + Math.random() * 0.04})`; g.fillRect((i / 160) * w, h * 0.915, 2, h * 0.085) }
    g.fillRect(0, h * 0.91, w, 3)
  })
  map.wrapS = THREE.RepeatWrapping
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.68, sheen: 0.3, sheenRoughness: 0.4, sheenColor: new THREE.Color(L.trunks).lerp(new THREE.Color(0xffffff), 0.45), side: THREE.DoubleSide })
  m.userData.blood = { value: 0 }
  return triplanar(m, { nor: T('satin_nor'), rgh: T('satin_rgh'), scale: 3.2, strength: 0.5, uniforms: { uBlood: m.userData.blood }, extraPars: 'uniform float uBlood;',
    extra: 'float bn = texture2D(uBloodTex, vRest.xy * 9.0 + vRest.z * 5.0).g; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.2, 0.01, 0.01), smoothstep(1.0 - uBlood * 0.6, 1.08 - uBlood * 0.6, bn + 0.1 + smoothstep(0.75, 1.05, vRest.y) * 0.1) * 0.8);' })
}
export function eyeMaterial(map, model, irisTint = [1, 1, 1]) {
  const c = ['L', 'R'].map((s) => new THREE.Vector3(...model.meta.joints[`eye.${s}`]))
  const m = new THREE.MeshPhysicalMaterial({ map, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.03, alphaTest: 0.5, envMapIntensity: 1 })
  m.userData.red = { value: 0 }; m.userData.glaze = { value: 0 }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uEl: { value: c[0] }, uEr: { value: c[1] }, uRed: m.userData.red, uGlaze: m.userData.glaze, uIris: { value: new THREE.Vector3(...irisTint) }, uNoise: { value: procTextures().noise } })
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;')
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRest; uniform vec3 uEl, uEr; uniform float uRed, uGlaze; uniform vec3 uIris; uniform sampler2D uNoise;')
      .replace('#include <map_fragment>', `#include <map_fragment>
        vec3 e = vRest - (vRest.x > 0.0 ? uEl : uEr);
        // lids and lashes shade the ball; without this eyes look pasted on
        float up = smoothstep(-0.002, 0.0085, e.y), side = smoothstep(0.005, 0.0125, abs(e.x));
        float iris = smoothstep(0.0066, 0.0056, length(e.xy));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.3, 0.6, 0.1))) * vec3(1.0, 0.95, 0.9), iris * 0.3 + 0.1);
        // deep limbal ring, a real pupil, and the tint of the iris itself
        float ir = length(e.xy); diffuseColor.rgb *= mix(vec3(1.0), uIris * mix(1.0, 0.35, smoothstep(0.0044, 0.0062, ir)), iris); diffuseColor.rgb *= mix(0.03, 1.0, smoothstep(0.0019, 0.0024, ir));
        diffuseColor.rgb *= mix(1.0, 0.26, up) * mix(1.0, 0.45, side) * mix(0.62, 0.8, iris);
        float vein = smoothstep(0.52, 0.72, texture2D(uNoise, e.xy * vec2(60.0, 210.0)).r);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.95, 0.42, 0.38), (1.0 - iris) * clamp(uRed * (0.35 + vein), 0.0, 1.0));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(dot(diffuseColor.rgb, vec3(0.33))) * 1.25 + 0.015, uGlaze * 0.45);`)
  }
  return m
}
