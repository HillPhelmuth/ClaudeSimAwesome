import * as THREE from 'three'

// Toon shading with a rim light. Everything in the world shares these materials.
let grad = null
function gradient() {
  if (grad) return grad
  const v = [92, 150, 214, 255]
  grad = new THREE.DataTexture(new Uint8Array(v.flatMap((x) => [x, x, x, 255])), 4, 1, THREE.RGBAFormat)
  grad.minFilter = grad.magFilter = THREE.NearestFilter; grad.needsUpdate = true
  return grad
}
export const U = { time: { value: 0 }, rim: { value: new THREE.Color('#9fb4ff') }, rimK: { value: 0.55 }, water: { value: -99 } }

const RIM = `
  float rimF = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 2.6);
  outgoingLight += uRim * rimF * uRimK * (0.35 + 0.65 * saturate(normal.y * 0.5 + 0.5)) * (diffuseColor.rgb + 0.12);
  #include <opaque_fragment>`

export function toonMat(o = {}) {
  const m = new THREE.MeshToonMaterial({ color: '#ffffff', gradientMap: gradient(), vertexColors: true, ...o })
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = U.rim; s.uniforms.uRimK = U.rimK
    s.fragmentShader = 'uniform vec3 uRim; uniform float uRimK;\n' + s.fragmentShader.replace('#include <opaque_fragment>', RIM)
  }
  m.customProgramCacheKey = () => 'toon-rim'
  return m
}
// Inverted hull, pushed out along smoothed normals so hard-edged shapes keep closed outlines. Constant width on screen-ish.
export function outlineMat(color = '#120d1c') {
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.BackSide })
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute vec3 onormal;\n' + s.vertexShader.replace('#include <project_vertex>', `
      vec4 mvPosition = vec4(transformed, 1.0); vec3 oN = onormal;
      #ifdef USE_INSTANCING
        mvPosition = instanceMatrix * mvPosition; oN = mat3(instanceMatrix) * oN;
      #endif
      mvPosition = modelViewMatrix * mvPosition;
      vec3 oV = normalize(normalMatrix * oN);
      mvPosition.xyz += oV * clamp(-mvPosition.z * 0.0022, 0.012, 0.05);
      gl_Position = projectionMatrix * mvPosition;`)
  }
  m.customProgramCacheKey = () => 'outline'
  return m
}
export const glowMat = () => new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, toneMapped: false })
// Additive glow. It fades out close to the lens, so standing inside a bubble or dome doesn't wash out the screen.
export const addMat = (o = {}) => {
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff', vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, fog: false, ...o })
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'diffuseColor.a *= smoothstep(0.8, 3.6, 1.0 / gl_FragCoord.w);\n#include <opaque_fragment>') }
  return m
}
export const glassMat = () => { const m = toonMat({ transparent: true, opacity: 0.72, depthWrite: false }); return m }

// Procedural masonry in world space, so every box lines up without UVs.
const PATTERN = `
  float h21(vec2 p){ uvec2 q = uvec2(ivec2(floor(p + 0.5)) + 32768); uint n = q.x * 1597334677u ^ q.y * 3812015801u; n = (n ^ (n >> 15)) * 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777216.0; }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + vec2(1,1)), f.x), f.y); }
  vec2 faceUV(vec3 p, vec3 n){ vec3 a = abs(n); return a.y > 0.6 ? p.xz : a.x > a.z ? p.zy : p.xy; }
  // returns (tone, groove)
  vec2 blocks(vec2 uv, vec2 size, float stagger, float gap){ vec2 q = uv / size; float row = floor(q.y); q.x += mod(row, 2.0) * stagger + h21(vec2(row, 3.0)) * 0.2; vec2 id = floor(q), f = fract(q); vec2 e = min(f, 1.0 - f) * size; float g = smoothstep(gap * 0.4, gap, min(e.x, e.y)); return vec2(h21(id + 7.0), g); }
  vec2 cobbles(vec2 uv){ vec2 i = floor(uv), f = fract(uv); float d1 = 9.0, d2 = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)); vec2 o = vec2(h21(i + g), h21(i + g + 311.0)) * 0.75 + 0.12; float d = length(g + o - f); if (d < d1) { d2 = d1; d1 = d; id = h21(i + g + 77.0); } else if (d < d2) d2 = d; } return vec2(id, smoothstep(0.03, 0.16, d2 - d1)); }`
const KIND = {
  brick: 'pt = blocks(uv, vec2(1.3, 0.62), 0.5, 0.055);', cobble: 'pt = top ? cobbles(uv * 0.95) : blocks(uv, vec2(1.6, 0.8), 0.5, 0.06);', tile: 'pt = top ? blocks(uv, vec2(1.5, 1.5), 0.0, 0.05) : blocks(uv, vec2(1.5, 0.75), 0.5, 0.06);',
  trim: 'pt = blocks(uv, vec2(2.2, 1.1), 0.5, 0.045); pt.x = pt.x * 0.6 + 0.2;', roof: 'pt = blocks(uv, vec2(0.8, 1.2), 0.5, 0.07);', wood: 'pt = blocks(uv.yx, vec2(4.5, 0.42), 0.37, 0.04); pt.x = pt.x * 0.7 + 0.3 * vn(uv.yx * vec2(1.5, 14.0));', metal: 'pt = blocks(uv, vec2(1.6, 1.6), 0.0, 0.05); pt.x = pt.x * 0.4 + 0.3;', brass: 'pt = blocks(uv, vec2(2.0, 0.5), 0.0, 0.05); pt.x = pt.x * 0.5 + 0.25;', stone: 'pt = blocks(uv, vec2(1.8, 0.9), 0.5, 0.05);',
}
export function masonry(kind, color) {
  const m = new THREE.MeshToonMaterial({ color, gradientMap: gradient() })
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = U.rim; s.uniforms.uRimK = U.rimK; s.uniforms.uWater = U.water; s.uniforms.uTime = U.time
    s.vertexShader = 'attribute float ao; varying float vAo; varying vec3 vW; varying vec3 vWn;\n' + s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vAo = ao; vW = (modelMatrix * vec4(transformed, 1.0)).xyz; vWn = normalize(mat3(modelMatrix) * objectNormal);')
    s.fragmentShader = `varying float vAo; varying vec3 vW; varying vec3 vWn; uniform vec3 uRim; uniform float uRimK, uWater, uTime;\n${PATTERN}\n` + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 wn = normalize(vWn); bool top = abs(wn.y) > 0.6; vec2 uv = faceUV(vW, wn); vec2 pt = vec2(0.5, 1.0);
        ${KIND[kind] ?? KIND.stone}
        float grime = vn(uv * 0.35) * 0.6 + vn(uv * 1.7) * 0.4;
        vec3 base = diffuseColor.rgb;
        vec3 cool = base * vec3(0.8, 0.84, 0.98), warm = base * vec3(1.16, 1.06, 0.92);
        base = mix(cool, warm, clamp(pt.x * 0.75 + grime * 0.45 - 0.1, 0.0, 1.0));
        base *= mix(0.48, 1.0, pt.y) * (0.82 + 0.36 * grime);
        base *= mix(0.36, 1.0, vAo);
        if (vW.y < uWater + 0.05) { float c = pow(abs(sin(vW.x * 1.7 + uTime * 0.9 + sin(vW.z * 1.3 + uTime)) * sin(vW.z * 1.9 - uTime * 0.7)), 6.0); base = base * vec3(0.4, 0.72, 0.78) + vec3(0.05, 0.22, 0.22) * c; }
        diffuseColor.rgb = base;`)
      .replace('#include <opaque_fragment>', 'outgoingLight += uRim * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 4.0) * uRimK * 0.25;\n #include <opaque_fragment>')
  }
  m.customProgramCacheKey = () => 'masonry-' + kind
  return m
}
