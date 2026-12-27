import * as THREE from 'three'

// Values every shader shares. One texel a cell. cellA: snow, burnt, ice, growth. cellB: sight, fire, smoke, whose growth.
// cellC: grass, heat, my heat ring, and rubble (or, in a forest, that my people are in there). tall: ground height.
export const U = {
  time: { value: 0 }, cellA: { value: null }, cellB: { value: null }, cellC: { value: null }, tall: { value: null }, size: { value: new THREE.Vector2(256, 256) }, wind: { value: new THREE.Vector2(1, 0) },
  rim: { value: new THREE.Color('#cfe4ff') }, frost: { value: 0 }, ring: { value: 0 }, fow: { value: 1 }, growA: { value: new THREE.Color('#7d2f8a') }, growB: { value: new THREE.Color('#2a8a7a') }, dark: { value: 0 }, pick: { value: new THREE.Vector4(0, 0, 0, 0) },
}
const share = (s) => { for (const [k, n] of [['uTime', 'time'], ['uCellA', 'cellA'], ['uCellB', 'cellB'], ['uCellC', 'cellC'], ['uTall2', 'tall'], ['uSize', 'size'], ['uRim', 'rim'], ['uFow', 'fow'], ['uGrowA', 'growA'], ['uGrowB', 'growB'], ['uWind', 'wind'], ['uDark', 'dark'], ['uPick', 'pick'], ['uFrost', 'frost'], ['uRing', 'ring']]) s.uniforms[k] = U[n] }
export const NOISE = `
  float h21(vec2 p){ uvec2 q = uvec2(ivec2(floor(p)) + 32768); uint n = q.x + 57006u * q.y; n = n * 747796405u + 2891336453u; n = ((n >> ((n >> 28u) + 4u)) ^ n) * 277803737u; n = (n >> 22u) ^ n; return float(n >> 8) / 16777216.0; }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
  float fb(vec2 p){ return vn(p) * 0.55 + vn(p * 2.13 + 7.0) * 0.3 + vn(p * 4.7 + 3.0) * 0.15; }
  vec2 cel(vec2 uv){ vec2 i = floor(uv), f = fract(uv); float d1 = 9.0, d2 = 9.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(h21(i + g), h21(i + g + 311.0)); float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; } else if (d < d2) d2 = d; } return vec2(d1, d2 - d1); }`
// What you cannot see now is dimmer and greyer, what you have never seen is nearly black.
export const FOW = `
  vec3 fowOf(vec3 c, vec2 xz){ float v = mix(1.0, texture2D(uCellB, xz / uSize).r, uFow); vec3 g = vec3(dot(c, vec3(0.3, 0.59, 0.11))); c = mix(mix(g, c, 0.45) * vec3(0.42, 0.48, 0.6), c, smoothstep(0.5, 0.95, v)); return c * mix(0.17, 1.0, smoothstep(0.02, 0.42, v)); }
`
export const HEAD = 'uniform float uTime, uFow, uDark, uFrost, uRing; uniform sampler2D uCellA, uCellB, uCellC, uTall2; uniform vec2 uSize, uWind; uniform vec3 uRim, uGrowA, uGrowB; uniform vec4 uPick;\n'

let grad = null
export function gradient() { if (grad) return grad; grad = new THREE.DataTexture(new Uint8Array([105, 172, 226, 255].flatMap((x) => [x, x, x, 255])), 4, 1, THREE.RGBAFormat); grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true; return grad }

// ---------------------------------------------------------------- armies
// iPos: x, y, z, heading. iAnim: stride, turret turn, time since the last shot (0 to 1), how fast it moves (0 to 1).
// iTint: side colour, flash. iMisc: figures left, frost, size or how far built, see-through.
const ANIMATE = `
  attribute vec4 aPart; attribute vec3 aPivot; attribute vec4 iPos, iAnim, iTint, iMisc;
  varying vec3 vW; varying vec4 vTint; varying vec4 vMisc; varying float vMask; varying float vUp;
  vec3 rx(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x, p.y * c - p.z * s, p.y * s + p.z * c); }
  vec3 ry(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }
  vec3 rz(vec3 p, float a){ float c = cos(a), s = sin(a); return vec3(p.x * c - p.y * s, p.x * s + p.y * c, p.z); }
  void act(inout vec3 p, inout vec3 n){
    float k = floor(aPart.x + 0.5), ph = aPart.y, fi = aPart.z, g = iAnim.x + fi * 1.9, mv = iAnim.w, hit = iAnim.z;
    float jolt = hit < 1.0 ? pow(1.0 - hit, 2.0) : 0.0, wave = hit < 1.0 ? sin(hit * 3.1416) : 0.0;
    if (k == 1.0) { float a = sin(g + ph * 3.1416) * 0.8 * mv; p = rx(p - aPivot, a) + aPivot; n = rx(n, a); }
    else if (k == 2.0) { float a = -wave * 1.7 + sin(g + ph * 3.1416) * 0.35 * mv; p = rx(p - aPivot, a) + aPivot; n = rx(n, a); }
    else if (k == 3.0 || k == 4.0) { if (k == 4.0) p.z -= jolt * 0.5; p = ry(p - aPivot, iAnim.y) + aPivot; n = ry(n, iAnim.y); }
    else if (k == 5.0) { float a = iAnim.x * (ph > 0.0 ? ph : 1.0); p = rx(p - aPivot, a) + aPivot; n = rx(n, a); }
    else if (k == 6.0) { float d = length(p.xz - aPivot.xz) + abs(p.y - aPivot.y) * 0.6; float w = sin(uTime * 5.0 + d * 3.0 + iPos.x) * 0.12 * d; p.x += w; p.z += w * 0.5 - mv * d * 0.25; }
    else if (k == 7.0) { float a = uTime * (ph == 0.0 ? 1.5 : ph); p = ry(p - aPivot, a) + aPivot; n = ry(n, a); }
    else if (k == 8.0) { float s = 1.0 + sin(uTime * 2.2 + ph + iPos.x * 0.7) * 0.07; p = (p - aPivot) * vec3(s, 2.0 - s, s) + aPivot; }
    else if (k == 9.0) { float a = sin(uTime * 1.7 + ph + iPos.z) * 0.16 - jolt * 0.5; p = rx(rz(p - aPivot, a), a * 0.7) + aPivot; }
    else if (k == 10.0) p.z -= jolt * 0.35;
    if (k != 1.0 && k != 5.0 && k != 11.0) p.y += abs(sin(g)) * 0.09 * mv;
    if (fi >= iMisc.x) p = vec3(0.0, -50.0, 0.0);
  }
`
const PLACE = `
  float grown = iMisc.z; if (uGrows > 0.5) transformed *= mix(0.25, 1.0, smoothstep(0.0, 1.0, grown)) * vec3(1.0, 0.4 + 0.6 * grown, 1.0); else transformed *= uScale > 0.5 ? grown : 1.0;
  vUp = transformed.y; transformed = ry(transformed, iPos.w) + iPos.xyz; vW = transformed; vTint = iTint; vMisc = iMisc; vMask = aPart.w;`
export function armyMat({ grows = 0, scale = 1, height = 0 } = {}) {
  const m = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: gradient(), vertexColors: true })
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), own = { uGrows: { value: grows }, uScale: { value: scale }, uTall: { value: height } }
  const vert = (s, flat) => {
    share(s); Object.assign(s.uniforms, own)
    s.vertexShader = HEAD + 'uniform float uGrows, uScale;\n' + ANIMATE + s.vertexShader
    if (!flat) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n vec3 posed = position; act(posed, objectNormal); objectNormal = ry(objectNormal, iPos.w);').replace('#include <begin_vertex>', 'vec3 transformed = posed;' + PLACE)
    else s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position, dn = vec3(0.0, 1.0, 0.0); act(transformed, dn);' + PLACE)
  }
  m.onBeforeCompile = (s) => {
    vert(s)
    s.fragmentShader = HEAD + 'uniform float uTall; varying vec3 vW; varying vec4 vTint; varying vec4 vMisc; varying float vMask; varying float vUp;\n' + NOISE + FOW + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        if (vMisc.w < 0.99 && h21(gl_FragCoord.xy) > vMisc.w) discard;
        if (uTall > 0.0 && vMisc.z < 1.0) { float cut = vMisc.z * (uTall + 0.6); if (vUp > cut) discard; if (vUp > cut - 0.18) diffuseColor.rgb = vec3(2.2, 1.3, 0.5); }
        bool glows = vMask > 1.5; if (vMask > 0.5 && !glows) diffuseColor.rgb *= vTint.rgb;
        if (!glows) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.62, 0.8, 0.95), vMisc.y * (0.45 + 0.35 * vn(vW.xz * 3.0 + vW.y * 4.0)));`)
      .replace('#include <opaque_fragment>', `
        float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.4); outgoingLight += uRim * rimF * 0.32 * (diffuseColor.rgb + 0.15) * saturate(normal.y * 0.6 + 0.6);
        if (glows) outgoingLight = diffuseColor.rgb * (0.85 + 0.15 * sin(uTime * 3.0 + vW.x));
        outgoingLight = mix(outgoingLight, vec3(1.6, 1.5, 1.4), vTint.w * 0.55);
        outgoingLight = fowOf(outgoingLight, vW.xz);
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'army'; depth.onBeforeCompile = (s) => { vert(s, true); s.fragmentShader = 'uniform float uTall; varying vec3 vW; varying vec4 vTint; varying vec4 vMisc; varying float vMask; varying float vUp;\n' + s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\n if (uTall > 0.0 && vMisc.z < 1.0 && vUp > vMisc.z * (uTall + 0.6)) discard; if (vMisc.w < 0.5) discard;') }
  depth.customProgramCacheKey = () => 'army-depth'
  return { m, depth }
}
// Scenery that never moves by itself: rocks, bridges, landmarks.
export function plainMat(o = {}) {
  const m = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: gradient(), vertexColors: true, ...o })
  m.onBeforeCompile = (s) => {
    share(s)
    s.vertexShader = 'varying vec3 vW; varying float vNy;\n' + s.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>
      vec4 pw = vec4(transformed, 1.0); vec3 pn = objectNormal;
      #ifdef USE_INSTANCING
        pw = instanceMatrix * pw; pn = mat3(instanceMatrix) * pn;
      #endif
      vW = (modelMatrix * pw).xyz; vNy = normalize(mat3(modelMatrix) * pn).y;`)
    s.fragmentShader = HEAD + 'varying vec3 vW; varying float vNy;\n' + NOISE + FOW + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec4 ca = texture2D(uCellA, vW.xz / uSize); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.95, 1.0), smoothstep(0.35, 0.8, vNy + (vn(vW.xz * 1.7) - 0.5) * 0.5) * smoothstep(0.05, 0.5, ca.r) * 0.9);`)
      .replace('#include <opaque_fragment>', 'outgoingLight = fowOf(outgoingLight, vW.xz);\n#include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'plain'; return m
}
export { share }
