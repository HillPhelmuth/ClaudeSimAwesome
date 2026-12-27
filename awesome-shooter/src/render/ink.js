import * as THREE from 'three'

// The look: every surface is paper, shade or ink. Light comes from a volume baked at load (see lightvol.js) plus a few
// flashes, and is cut into bands. Halftone dots carry light into shade, hatching carries shade into black.
export const DYN = 6
export const U = {
  uTime: { value: 0 }, uLv: { value: null }, uLd: { value: null }, uL0: { value: new THREE.Vector3() }, uL1: { value: new THREE.Vector3(1, 1, 1) },
  uDP: { value: Array.from({ length: DYN }, () => new THREE.Vector4(0, -999, 0, 1)) }, uDC: { value: Array.from({ length: DYN }, () => new THREE.Vector3()) },
  uShade: { value: new THREE.Color('#3c3350') }, uInk: { value: new THREE.Color('#0e0b14') }, uFog: { value: new THREE.Color('#2a2236') }, uFogD: { value: new THREE.Vector2(30, 130) }, uRim: { value: new THREE.Color('#fff0dc') }, uPx: { value: 1 },
}
export const LIGHT = `
  uniform sampler3D uLv, uLd; uniform vec3 uL0, uL1; uniform vec4 uDP[${DYN}]; uniform vec3 uDC[${DYN}]; uniform vec3 uShade, uInk, uFog, uRim; uniform vec2 uFogD; uniform float uTime, uPx;
  // xyz: light colour, w: brightness
  vec4 lightAt(vec3 P, vec3 N, float wrap){
    vec3 q = (P + N * 1.1 - uL0) * uL1; vec3 c = texture(uLv, q).rgb * 2.5; vec4 d = texture(uLd, q); vec3 L = d.xyz * 2.0 - 1.0; float k = length(L) + 1e-4;
    float nl = dot(N, L / k); c *= mix(1.0, wrap + (1.55 - wrap) * max(0.0, nl), clamp(k * 1.25, 0.0, 1.0));
    for (int i = 0; i < ${DYN}; i++) { vec3 v = uDP[i].xyz - P; float D = length(v), f = max(0.0, 1.0 - D / uDP[i].w); c += uDC[i] * f * f * (0.35 + 0.65 * max(0.0, dot(N, v / max(D, 0.01)))); }
    float m = max(c.r, max(c.g, c.b)); return vec4(c / max(m, 1e-3), m);
  }
  float aa(float v, float at, float w){ return smoothstep(at - w, at + w, v); }
  // light level + pattern coordinates -> lit (0..1) and black (0..1)
  vec2 bands(float v, vec2 uv, float px){
    // keep dots and strokes about the same size on screen by stepping the pattern in octaves
    float o = log2(max(px, 1e-5) * 190.0), k = exp2(-floor(o)), t = fract(o);
    vec2 g = uv * k * 24.0; vec2 r = mat2(0.707, 0.707, -0.707, 0.707) * g; vec2 h = fract(r) - 0.5; float dot0 = length(h);
    float lit = smoothstep(0.36, 0.62, v); float soft = 0.09 + 0.12 * t;
    float a = lit <= 0.0 ? 0.0 : lit >= 1.0 ? 1.0 : 1.0 - smoothstep(lit * 0.74 - soft, lit * 0.74 + soft, dot0);
    float dark = 1.0 - smoothstep(0.07, 0.25, v); float s = abs(fract(g.x * 0.5 + g.y * 0.5) - 0.5) * 2.0, s2 = abs(fract(g.x * 0.5 - g.y * 0.5) - 0.5) * 2.0;
    float b = dark <= 0.0 ? 0.0 : max(1.0 - smoothstep(dark * 0.86 - soft, dark * 0.86 + soft, s), dark > 0.55 ? 1.0 - smoothstep((dark - 0.55) * 1.7 - soft, (dark - 0.55) * 1.7 + soft, s2) : 0.0);
    return vec2(a, b * smoothstep(0.0, 0.12, dark));
  }
  vec3 fogged(vec3 c, float D){ float f = smoothstep(uFogD.x, uFogD.y, D); return mix(c, uFog, f * 0.92); }`

const NOISE = `
  float h21(vec2 p){ uvec2 q = uvec2(ivec2(floor(p + 0.5)) + 32768); uint n = q.x * 1597334677u ^ q.y * 3812015801u; n = (n ^ (n >> 15)) * 2246822519u; n ^= n >> 13; return float(n >> 8) / 16777216.0; }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  // distance to the joints of a running bond, tone per block, and an id for leaving joints out
  vec3 bond(vec2 uv, vec2 s, float shift){ vec2 q = uv / s; float row = floor(q.y); q.x += mod(row, 2.0) * shift; vec2 id = floor(q), f = fract(q); float ex = min(f.x, 1.0 - f.x) * s.x, ey = min(f.y, 1.0 - f.y) * s.y; return vec3(min(ex, ey), h21(id + 5.0), h21(id + 71.0)); }
  vec3 pebble(vec2 uv){ vec2 i = floor(uv), f = fract(uv); float a = 9.0, b = 9.0, id = 0.0; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 g = vec2(float(x), float(y)), o = vec2(h21(i + g), h21(i + g + 311.0)) * 0.7 + 0.15; float d = length(g + o - f); if (d < a) { b = a; a = d; id = h21(i + g + 77.0); } else if (d < b) b = d; } return vec3((b - a) * 0.5, id, h21(uv)); }`
// Each kind sets: e = distance to its drawn lines in metres, tone = 0..1, keep = how much of the lines to draw here.
const KIND = {
  brick: 'vec3 q = bond(uv, vec2(1.25, 0.5), 0.5); e = q.x; tone = 0.42 + q.y * 0.5; keep = smoothstep(0.46, 0.6, vn(uv * 0.32) * 0.7 + q.z * 0.3);',
  stone: 'vec3 q = bond(uv, vec2(2.6, 1.3), 0.5); e = q.x; tone = 0.35 + q.y * 0.5; keep = 0.35 + 0.65 * smoothstep(0.3, 0.5, vn(uv * 0.5));',
  cobble: 'vec3 q = pebble(uv * 0.85); e = q.x; tone = 0.3 + q.y * 0.6; keep = smoothstep(0.4, 0.62, vn(uv * 0.3));',
  tile: 'vec3 q = bond(uv, vec2(2.0, 2.0), 0.0); e = q.x; vec2 g = floor(uv / 2.0); tone = mod(g.x + g.y, 2.0) * 0.5 + 0.2 + q.y * 0.18; keep = 1.0;',
  plate: 'vec3 q = bond(uv, vec2(3.0, 3.0), 0.5); e = q.x; tone = 0.35 + q.y * 0.4; keep = 1.0; vec2 t = abs(fract(uv * 1.6 + vec2(0.0, 0.5) * floor(uv.x * 1.6)) - 0.5); float tr = abs(t.x - t.y * 0.45); if (q.z > 0.5) e = min(e, max(tr, t.y - 0.3) * 0.5 + 0.03);',
  riveted: 'vec3 q = bond(uv, vec2(3.2, 1.6), 0.5); e = q.x; tone = 0.3 + q.y * 0.5; keep = 1.0; vec2 r = abs(fract(uv / vec2(0.8, 1.6)) - 0.5) * vec2(0.8, 1.6); float rv = length(vec2(r.x, 0.62 - r.y)); e = min(e, abs(rv - 0.055)); tone += (1.0 - smoothstep(0.04, 0.055, rv)) * 0.4;',
  bone: 'vec2 g = uv * vec2(1.55, 1.8); g.x += mod(floor(g.y), 2.0) * 0.5; vec2 id = floor(g), f = fract(g) - 0.5; float k = h21(id), R = length(f * vec2(1.0, 0.92)); e = abs(R - 0.41) * 0.6; tone = R < 0.41 ? 0.55 + k * 0.45 : 0.0; keep = 1.0; if (k > 0.45) { vec2 m = vec2(abs(f.x) - 0.15, f.y - 0.05); if (length(m) < 0.105 || length(f * vec2(1.7, 1.0) + vec2(0.0, 0.17)) < 0.06) { e = 0.0; tone = 0.0; } }',
  vault: 'vec3 q = bond(uv, vec2(2.0, 4.0), 0.0); e = q.x; tone = 0.1 + q.y * 0.25; keep = 0.6;',
  trim: 'vec3 q = bond(uv, vec2(2.0, 1.0), 0.5); e = q.x; tone = 0.75 + q.y * 0.25; keep = 0.8;',
  grate: 'vec2 g = abs(fract(uv * 2.0) - 0.5); float o = max(g.x, g.y); e = o < 0.33 ? 0.0 : (o - 0.33) * 0.5; tone = 0.6; keep = 1.0; vec3 q = bond(uv, vec2(3.0, 3.0), 0.0); if (q.x < 0.09) { e = q.x; tone = 0.8; }',
  crack: 'vec3 q = pebble(uv * 0.7); e = q.x * 0.7; tone = 0.6 + q.y * 0.3; keep = 1.0;',
}
export const uniforms = (o = {}) => ({ ...U, ...o })
export function worldMat(kind, color, o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: uniforms({ uColor: { value: new THREE.Color(color) }, uAccent: { value: new THREE.Color(o.accent ?? color) } }), side: o.side ?? THREE.FrontSide,
    vertexShader: 'varying vec3 vP, vN; varying float vD; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vN = normalize(mat3(modelMatrix) * normal); vec4 v = viewMatrix * p; vD = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: `varying vec3 vP, vN; varying float vD; uniform vec3 uColor, uAccent; ${LIGHT} ${NOISE}
      void main(){
        vec3 N = normalize(vN), A = abs(N); vec2 uv = A.y > 0.6 ? vP.xz : A.x > A.z ? vP.zy : vP.xy; float px = max(length(dFdx(vP)), length(dFdy(vP)));
        float e = 1.0, tone = 0.5, keep = 1.0; ${KIND[kind] ?? KIND.stone}
        vec4 L = lightAt(vP, N, 0.35); L.w = pow(L.w, 1.5) * 0.78;
        vec2 b = bands(L.w * (0.9 + tone * 0.2), uv, px);
        // a slow wash of tone so big walls do not go flat
        float wash = floor((vn(uv * 0.22) * 0.65 + tone * 0.35) * 3.0) / 3.0;
        vec3 base = uColor * (0.72 + 0.5 * wash); vec3 warm = mix(vec3(1.0), L.rgb, 0.62);
        vec3 lit = base * warm * min(1.6, 0.84 + L.w * 0.34), sh = mix(base * uShade * 1.7, base * L.rgb * 0.34, clamp(L.w * 0.9, 0.0, 0.55));
        vec3 c = mix(sh, lit, b.x); c = mix(c, uInk, b.y * 0.86);
        float w = max(0.017, px * 1.15), ln = (1.0 - smoothstep(w * 0.55, w * 1.5, e)) * keep * (1.0 - smoothstep(0.05, 0.16, px)); c = mix(c, uInk, ln * 0.85);
        gl_FragColor = vec4(fogged(c, vD), 1.0);
      }`,
  })
}

// Characters, weapons and props. Vertex colours above 1 glow. They always keep some light so nothing hides in the dark.
const vertInst = (extra = '', body = '') => `varying vec3 vP, vN, vC; varying float vD; ${extra} void main(){ vec4 p = vec4(position, 1.0); vec3 n = normal; vC = vec3(1.0);
  #ifdef USE_COLOR
    vC = color;
  #endif
  #ifdef USE_INSTANCING
    p = instanceMatrix * p; mat3 im = mat3(instanceMatrix); n = im * (n / vec3(dot(im[0], im[0]), dot(im[1], im[1]), dot(im[2], im[2])));
  #endif
  #ifdef USE_INSTANCING_COLOR
    vC *= instanceColor;
  #endif
  p = modelMatrix * p; vN = normalize(mat3(modelMatrix) * n); vP = p.xyz; vec4 v = viewMatrix * p; vD = -v.z; ${body} gl_Position = projectionMatrix * v; }`
export function propMat(o = {}) {
  return new THREE.ShaderMaterial({
    uniforms: uniforms({ uMin: { value: o.min ?? 0 }, uRimK: { value: o.rim ?? 0.5 } }), vertexColors: true, transparent: !!o.alpha, side: o.side ?? THREE.FrontSide, depthWrite: !o.alpha, vertexShader: vertInst(),
    fragmentShader: `varying vec3 vP, vN, vC; varying float vD; uniform float uMin, uRimK; ${LIGHT}
      void main(){
        float glow = max(vC.r, max(vC.g, vC.b)); vec3 N = normalize(vN), V = normalize(cameraPosition - vP);
        if (!gl_FrontFacing) N = -N;
        vec4 L = lightAt(vP, N * 0.5, 0.2); vec3 key = normalize(vec3(0.35, 0.8, 0.45)); L.w = max(L.w, uMin) * (0.62 + 0.6 * max(0.0, dot(N, key)));
        vec2 b = bands(L.w, gl_FragCoord.xy * uPx / 200.0, 1.0 / 190.0);
        vec3 warm = mix(vec3(1.0), L.rgb, 0.45), lit = vC * warm * min(1.5, 0.95 + L.w * 0.22), sh = mix(vC * uShade * 2.3, vC * 0.36, 0.55);
        vec3 c = mix(sh, lit, b.x); c = mix(c, uInk, b.y * 0.7);
        float rim = pow(1.0 - max(0.0, dot(N, V)), 3.0) * smoothstep(-0.1, 0.5, N.y); c += mix(uRim, vC, 0.4) * smoothstep(0.3, 0.42, rim) * uRimK;
        if (glow > 1.12) c = vC * (0.75 + 0.35 * max(0.0, dot(N, V)));
        gl_FragColor = vec4(fogged(c, vD * 0.8), ${o.alpha ?? '1.0'});
      }`,
  })
}
export function glowMat() { return new THREE.ShaderMaterial({ uniforms: uniforms(), vertexColors: true, vertexShader: vertInst(), fragmentShader: `varying vec3 vP, vN, vC; varying float vD; ${LIGHT} void main(){ gl_FragColor = vec4(mix(vC, uFog, smoothstep(uFogD.x, uFogD.y, vD) * 0.6), 1.0); }` }) }
// Enemy shots: white heart, hot pink body, ink rim. Nothing else in the game looks like this.
export function orbMat() { return new THREE.ShaderMaterial({ uniforms: uniforms(), vertexColors: true, vertexShader: vertInst(), fragmentShader: `varying vec3 vP, vN, vC; varying float vD; ${LIGHT} void main(){ float k = dot(normalize(vN), normalize(cameraPosition - vP)); vec3 c = mix(vec3(2.6, 0.12, 1.05), vec3(2.4, 2.2, 2.3), smoothstep(0.80, 0.84, k)); c = mix(uInk, c, smoothstep(0.36, 0.42, k)); gl_FragColor = vec4(c, 1.0); }` }) }
// A Deacon's ward: a shell of light with hexagonal seams, clear in the middle.
export function wardMat() { return new THREE.ShaderMaterial({ uniforms: uniforms(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, vertexShader: vertInst(), fragmentShader: `varying vec3 vP, vN, vC; varying float vD; ${LIGHT} void main(){ float k = 1.0 - abs(dot(normalize(vN), normalize(cameraPosition - vP))); float s = step(0.9, fract(vP.y * 3.0 + uTime * 0.7)); gl_FragColor = vec4(vC * (smoothstep(0.45, 0.62, k) * 0.7 + smoothstep(0.86, 0.9, k) * 1.4 + s * 0.22), 1.0); }` }) }
export function addMat(o = {}) { return new THREE.ShaderMaterial({ uniforms: uniforms(), vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: vertInst(), fragmentShader: 'varying vec3 vP, vN, vC; varying float vD; void main(){ gl_FragColor = vec4(vC * smoothstep(0.3, 1.6, vD), 1.0); }', ...o }) }
// Inverted hull, pushed out along smoothed normals so hard edges keep closed outlines.
export function outlineMat(k = 0.0026, max = 0.07) {
  return new THREE.ShaderMaterial({
    uniforms: uniforms(), side: THREE.BackSide,
    vertexShader: `attribute vec3 onormal; varying float vD; void main(){ vec4 p = vec4(position, 1.0); vec3 n = onormal;
      #ifdef USE_INSTANCING
        p = instanceMatrix * p; n = mat3(instanceMatrix) * n;
      #endif
      vec4 v = modelViewMatrix * p; vec3 o = normalize(mat3(modelViewMatrix) * n + 1e-5); v.xyz += o * clamp(-v.z * ${k.toFixed(5)}, 0.004, ${max.toFixed(3)}); vD = -v.z; gl_Position = projectionMatrix * v; }`,
    fragmentShader: `varying float vD; ${LIGHT} void main(){ gl_FragColor = vec4(fogged(uInk, vD), 1.0); }`,
  })
}
// Drawn edges of the architecture: ribbons that turn to face you.
export function lineMat() {
  return new THREE.ShaderMaterial({
    uniforms: uniforms(), side: THREE.DoubleSide,
    vertexShader: `attribute vec3 other; attribute float side; varying float vD; void main(){ vec4 a = modelViewMatrix * vec4(position, 1.0), b = modelViewMatrix * vec4(other, 1.0); vec3 d = normalize(b.xyz - a.xyz), s = cross(d, a.xyz); s /= max(length(s), 1e-4); float w = clamp(-a.z * 0.0017, 0.012, 0.085);
      a.xyz += s * side * w; a.xyz *= 1.0 - min(0.004, 0.02 / max(0.5, -a.z)); vD = -a.z; gl_Position = projectionMatrix * a; }`,
    fragmentShader: `varying float vD; ${LIGHT} void main(){ gl_FragColor = vec4(fogged(uInk, vD), 1.0); }`,
  })
}
export function lavaMat() {
  return new THREE.ShaderMaterial({
    uniforms: uniforms(), vertexShader: 'varying vec3 vP; varying float vD; void main(){ vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xyz; vec4 v = viewMatrix * p; vD = -v.z; gl_Position = projectionMatrix * v; }',
    fragmentShader: `varying vec3 vP; varying float vD; ${LIGHT} ${NOISE}
      void main(){ vec2 u = vP.xz * 0.34 + vec2(uTime * 0.05, uTime * 0.03); u += vec2(vn(u * 1.3 + uTime * 0.12), vn(u * 1.3 + 40.0 - uTime * 0.1)) * 0.9; vec3 q = pebble(u); float n = vn(vP.xz * 0.2 - uTime * 0.1);
        float hot = 1.0 - smoothstep(0.03, 0.10 + 0.12 * n, q.x); vec3 crust = mix(vec3(0.32, 0.035, 0.012), vec3(0.95, 0.16, 0.02), step(0.55, q.y * 0.7 + n * 0.5)); vec3 c = mix(crust, vec3(2.3, 0.95, 0.16), hot); float ink = smoothstep(0.10 + 0.12 * n, 0.12 + 0.12 * n, q.x) * (1.0 - smoothstep(0.13 + 0.12 * n, 0.16 + 0.12 * n, q.x)); c = mix(c, uInk, ink * 0.8);
        gl_FragColor = vec4(mix(c, uFog, smoothstep(uFogD.x, uFogD.y, vD) * 0.5), 1.0); }`,
  })
}
export function skyMat(T) {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: uniforms({ a: { value: new THREE.Color(T.sky[0]) }, b: { value: new THREE.Color(T.sky[1]) }, c: { value: new THREE.Color(T.sky[2]) } }),
    vertexShader: 'varying vec3 d; void main(){ d = position; gl_Position = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0); gl_Position.z = gl_Position.w * 0.99999; }',
    fragmentShader: `varying vec3 d; uniform vec3 a, b, c; ${LIGHT} ${NOISE}
      void main(){ vec3 v = normalize(d); float y = v.y; vec2 p = v.xz / (abs(y) + 0.35); float n = vn(p * 2.2 + uTime * 0.015) * 0.6 + vn(p * 5.5 - uTime * 0.02) * 0.4;
        float t = clamp(y * 1.25 + (n - 0.5) * 0.55, 0.0, 1.0); vec3 col = t < 0.16 ? c : t < 0.42 ? b : a; float e = min(abs(t - 0.16), abs(t - 0.42)); col = mix(uInk, col, smoothstep(0.002, 0.009, e));
        vec3 s = normalize(vec3(0.3, 0.42, -0.85)); float r = acos(clamp(dot(v, s), -1.0, 1.0)); if (r < 0.17) { col = mix(vec3(1.25, 1.1, 0.9), col, smoothstep(0.158, 0.162, r)); if (abs(r - 0.16) < 0.006) col = uInk; }
        gl_FragColor = vec4(col, 1.0); }`,
  })
}
