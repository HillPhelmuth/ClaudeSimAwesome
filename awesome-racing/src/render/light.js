// Light, shared by every shader: sun and shadow, sky, hills in the way, car lamps, wetness, and the soft dark under each car.
// Convention: radiance = albedo * (sun colour * N.L / pi + sky light).
import * as THREE from 'three'
import { SKY_LOOKUP } from './sky.js'
import { PACK } from './pack.js'

export const LAMPS = 18, CARS = 8
export const HASH = /* glsl */ `
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 hash3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hash(i), hash(i + vec2(1,0)), f.x), mix(hash(i + vec2(0,1)), hash(i + 1.0), f.x), f.y); }
  float dither(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
  float lum(vec3 c){ return dot(c, vec3(0.3, 0.59, 0.11)); }`

// put at the very top of a fragment shader that receives sun shadows
export const LIT_PARS = '#include <common>\n#include <packing>\n#include <lights_pars_begin>\n#include <shadowmap_pars_fragment>\n'
export const LIT_VERT = '#include <common>\n#include <shadowmap_pars_vertex>\n'
// `w` is the world position, `n` the world normal and `mv` the view position
export const SHADOW_OUT = /* glsl */ `
  #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
    vSunShadowWorldPosition = vec4(w, -mv.z); vSunShadowWorldNormal = n;
  #endif
`
export const LIGHT = /* glsl */ `${PACK}
  vec3 outc(vec3 c);
  uniform sampler2D tShade; uniform samplerCube tProbe;
  uniform vec3 uSunDir, uSunCol, uAmb, uBounce, uHorizon, uCamPos; uniform vec4 uShadeBox; uniform float uTime, uWet, uRain, uNight, uProbing;
  uniform vec4 uLampP[${LAMPS}], uLampD[${LAMPS}]; uniform vec3 uLampC[${LAMPS}]; uniform int uLampN;
  uniform mat4 uCarInv[${CARS}]; uniform vec4 uCarBox[${CARS}]; uniform int uCarN;
  ${HASH}
  // hills far beyond the shadow map still block a low sun
  float hillShade(vec3 w){ vec2 u = (w.xz - uShadeBox.xy) * uShadeBox.zw; return all(lessThan(abs(u - 0.5), vec2(0.499))) ? texture2D(tShade, u).r : 1.0; }
  float sunVis(vec3 w){
    float v = hillShade(w);
    #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
      v *= getSunShadow(sunShadowMap[0], sunLightShadows[0], 0);
    #endif
    return v; }
  // the reflection cube keeps plain values; the picture keeps squeezed ones
  vec3 outc(vec3 c){ return uProbing > 0.5 ? min(max(c, 0.0), vec3(60.0)) : pack(c); }
  vec3 skyLight(vec3 n){ return mix(uBounce, uAmb, n.y * 0.5 + 0.5); }
  vec3 probe(vec3 d, float rough){ return textureLod(tProbe, d, rough * 6.5).rgb; }
  float ggx(float ndh, float ndv, float ndl, float a){ float a2 = a * a, d = ndh * ndh * (a2 - 1.0) + 1.0; float k = (a + 1.0) * (a + 1.0) * 0.125; return a2 / (3.14159 * d * d) * 0.25 / max((ndv * (1.0 - k) + k) * (ndl * (1.0 - k) + k), 0.02); }
  float fresnel(float c, float f0){ float m = 1.0 - c, m2 = m * m; return f0 + (1.0 - f0) * m2 * m2 * m; }
  // sum of nearby lamps: diffuse in the result, gloss in \`sp\`
  vec3 lampLight(vec3 p, vec3 n, vec3 V, float a, out vec3 sp){
    vec3 s = vec3(0.0); sp = vec3(0.0);
    for (int i = 0; i < uLampN; i++) {
      vec3 d = uLampP[i].xyz - p; float r2 = dot(d, d), R = uLampP[i].w; if (r2 > R * R) continue;
      float r = sqrt(r2); d /= max(r, 0.01); float c = dot(-d, uLampD[i].xyz), o = uLampD[i].w, fall = 1.0 - r2 / (R * R);
      float beam = o > -0.5 ? smoothstep(o, mix(o, 1.0, 0.7), c) + 0.05 * smoothstep(o - 0.5, o, c) : 1.0; if (beam <= 0.0) continue;
      vec3 l = uLampC[i] * (beam * fall * fall / (1.0 + r2 * 0.035)); float ndl = dot(n, d);
      s += l * clamp(ndl * 0.85 + 0.15, 0.0, 1.0);
      if (ndl > 0.0) { vec3 h = normalize(d + V); sp += l * ndl * ggx(max(dot(n, h), 0.0), max(dot(n, V), 0.05), ndl, a) * 3.14159 * fresnel(max(dot(V, h), 0.0), 0.04); }
    }
    return s; }
  // sky light that cars close to the ground take away from it
  float carShade(vec3 p){
    float k = 1.0;
    for (int i = 0; i < uCarN; i++) {
      vec3 q = (uCarInv[i] * vec4(p, 1.0)).xyz; if (dot(q, q) > 25.0) continue;
      vec2 e = abs(q.xz - vec2(0.0, uCarBox[i].z)) - uCarBox[i].xy; float o = length(max(e, 0.0)) + min(max(e.x, e.y), 0.0), h = max(-q.y, 0.0) * 0.5;
      k *= 1.0 - 0.94 * smoothstep(0.75, -0.55, o) / (1.0 + max(q.y, 0.0) * 1.5 + h);
    }
    return k; }
  ${SKY_LOOKUP}`

export function makeShared(sky) {
  const v = (value) => ({ value }), many = (n, f) => Array.from({ length: n }, f)
  return {
    tSky: v(sky.lut.texture), tShade: v(null), tProbe: v(null), uShadeBox: v(new THREE.Vector4(0, 0, 1, 1)),
    uSunDir: v(sky.light), uSunCol: v(sky.sunColor), uAmb: v(sky.amb), uBounce: v(sky.bounce), uHorizon: v(sky.horizon), uCamPos: v(new THREE.Vector3()),
    uKey: sky.keyU, uTime: sky.time, uWet: v(0), uRain: v(0), uNight: v(0), uProbing: sky.probing, uWind: v(new THREE.Vector3(2, 0, 1)),
    uLampP: v(many(LAMPS, () => new THREE.Vector4())), uLampD: v(many(LAMPS, () => new THREE.Vector4())), uLampC: v(many(LAMPS, () => new THREE.Color(0))), uLampN: v(0),
    uCarInv: v(many(CARS, () => new THREE.Matrix4())), uCarBox: v(many(CARS, () => new THREE.Vector4(0.85, 1.95, 0.25, 0))), uCarN: v(0),
  }
}
export const lightUniforms = (shared) => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...shared })
