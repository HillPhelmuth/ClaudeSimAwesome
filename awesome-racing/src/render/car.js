// Cars: the model, its movable parts, and one shader that does paint, carbon, glass, leather, tyres, lamps and glowing discs.
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { LIGHT, LIT_PARS, LIT_VERT, SHADOW_OUT, lightUniforms } from './light.js'
import { REFL_READ } from './road.js'
import { BASE, dataTexture } from './assets.js'
import { DriverFigure } from './driver.js'

export const CAR_LAYERS = ['car_mech', 'car_grain', 'car_rib', 'car_disc', 'car_tread', 'leather_nrh', 'cloth_nrh', 'car_dash']
export const DENTS = 10
// name: [red, green, blue, roughness, metal, clearcoat, detail layer (-1 none), u scale, v scale, bump]
const M = {
  paint: [0.5, 0.01, 0.01, 0.3, 1, 1, -1, 1, 1, 0], paint2: [0.03, 0.03, 0.032, 0.32, 1, 0.8, -1, 1, 1, 0], plastic: [0.012, 0.012, 0.013, 0.55, 0, 0, -1, 1, 1, 0], glass: [0.02, 0.02, 0.02, 0.02, 0, 1, -1, 1, 1, 0],
  grain: [0.013, 0.013, 0.014, 0.5, 0, 0, 1, 200, 400, 0.5], mat: [0.008, 0.008, 0.009, 0.9, 0, 0, 6, 2, 3, 1], metal: [0.3, 0.3, 0.31, 0.42, 1, 0, -1, 1, 1, 0], leather: [0.09, 0.012, 0.008, 0.48, 0, 0, 5, 6, 6, 0.8], rib: [0.012, 0.012, 0.012, 0.5, 0, 0, 2, 100, 100, 0.6],
  display: [0.002, 0.002, 0.002, 0.18, 0, 0.6, 7, 1, 1, 0], plate: [0.55, 0.55, 0.52, 0.5, 0, 0, -1, 1, 1, 0], signal: [0.35, 0.12, 0.01, 0.15, 0, 1, -1, 1, 1, 0], brakelight: [0.16, 0.004, 0.004, 0.12, 0, 1, -1, 1, 1, 0], headlight: [0.5, 0.52, 0.55, 0.1, 0, 1, -1, 1, 1, 0],
  mirror: [0.9, 0.9, 0.9, 0.02, 1, 0, -1, 1, 1, 0], caliper: [0.42, 0.02, 0.012, 0.32, 0.2, 0.8, -1, 1, 1, 0], disc: [0.34, 0.33, 0.33, 0.42, 1, 0, 3, 20, 10, 1], tyreside: [0.016, 0.016, 0.0165, 0.72, 0, 0, -1, 1, 1, 0], tread: [0.017, 0.017, 0.0175, 0.85, 0, 0, 4, 1, 4, 0.6],
  rim: [0.42, 0.42, 0.44, 0.2, 1, 0.6, -1, 1, 1, 0], rimdark: [0.018, 0.018, 0.02, 0.35, 0.6, 0.5, -1, 1, 1, 0], mech: [0.07, 0.07, 0.075, 0.6, 1, 0, 0, 1, 1, 1], carbon: [0.018, 0.018, 0.02, 0.35, 0.4, 1, -1, 1, 1, 0], chrome: [0.72, 0.72, 0.74, 0.06, 1, 0, -1, 1, 1, 0],
  reverse: [0.5, 0.5, 0.5, 0.15, 0, 1, -1, 1, 1, 0], rubber: [0.012, 0.012, 0.012, 0.8, 0, 0, -1, 1, 1, 0], cage: [0.2, 0.2, 0.21, 0.45, 0, 0.3, -1, 1, 1, 0], cloth: [0.03, 0.03, 0.032, 0.95, 0, 0, 6, 8, 8, 1], lens: [0.7, 0.7, 0.72, 0.03, 0, 1, -1, 1, 1, 0], screen: [0.002, 0.002, 0.002, 0.2, 0, 0.5, -1, 1, 1, 0],
}
export const MAT_NAMES = Object.keys(M)

const DENT = /* glsl */ `
  uniform vec4 uDent[${DENTS}], uPush[${DENTS}]; uniform int uDentN;
  void dent(inout vec3 p, inout vec3 n, vec3 rest){ vec3 D = vec3(0.0), g; for (int i = 0; i < uDentN; i++) { vec3 r = rest - uDent[i].xyz; float R = uDent[i].w, q = dot(r, r) / (R * R); if (q >= 1.0) continue; float w = (1.0 - q) * (1.0 - q); vec3 P = uPush[i].xyz; float cr = 1.0 + min(uPush[i].w, 0.032 / max(length(P), 0.03)) * (sin(dot(rest, vec3(61.0, 43.0, 57.0))) * 0.5 + sin(dot(rest, vec3(-29.0, 71.0, 37.0))) * 0.35); D += P * w * cr; g = r * (-4.0 * (1.0 - q) / (R * R)); n -= g * dot(P * cr, n); } p += D; n = normalize(n); }`

const VERT = /* glsl */ `${LIT_VERT}
  attribute float _mat, _ao; uniform vec4 uA[${MAT_NAMES.length}], uB[${MAT_NAMES.length}], uC[${MAT_NAMES.length}]; centroid varying vec3 vP, vN, vL, vLn; varying vec2 vUv; varying vec4 vC, vM, vD; ${DENT}
  void main(){ int m = int(_mat + 0.5); vec4 a = uA[m], b = uB[m], c = uC[m]; vC = vec4(a.rgb, _ao); vM = vec4(a.a, b.xy, _mat); vD = vec4(b.z, c.xyz); vUv = uv; vL = position; vec3 p = position, n = normal; if (uDentN > 0) dent(p, n, position); vLn = n;
    vec3 w = (modelMatrix * vec4(p, 1.0)).xyz; n = normalize(mat3(modelMatrix) * n); vP = w; vN = n; vec4 mv = viewMatrix * vec4(w, 1.0); gl_Position = projectionMatrix * mv; ${SHADOW_OUT} }`

// water beads: small lenses that sit still on top and run on the sides
const BEADS = /* glsl */ `
  vec3 beads(vec3 l, vec3 ln, float amt, float t){ vec3 an = abs(ln); float px = length(fwidth(l)); vec2 q = an.y > max(an.x, an.z) ? l.xz : an.x > an.z ? l.zy : l.xy; float side = 1.0 - smoothstep(0.35, 0.75, an.y); vec3 o = vec3(0.0);
    for (int k = 0; k < 3; k++) { float sz = k == 0 ? 0.021 : k == 1 ? 0.0115 : 0.0065, seen = smoothstep(0.3, 0.1, px / sz); if (seen <= 0.0) continue; vec2 g = q / sz; if (k == 0) { g.y *= mix(1.0, 0.55, side); float cx = floor(g.x); g.y += side * t * (1.5 + 5.0 * hash(vec2(cx, 3.0))) * step(0.72, hash(vec2(cx, 9.0))); } vec2 id = floor(g), f = fract(g) - 0.5; vec3 r = hash3(id + float(k) * 41.0); f -= (r.xy - 0.5) * 0.62; float R = 0.08 + 0.26 * r.z * r.z + 0.04 * float(k == 0), d = length(f) / R; if (r.y > amt * (k == 0 ? 0.55 : 0.85) || d > 1.0) continue; o = vec3(f / R * d * 0.85, 1.0 - 0.25 * d) * seen; }
    return o; }`

const FRAG = /* glsl */ `${LIT_PARS} ${LIGHT} ${REFL_READ} ${BEADS}
  uniform highp sampler2DArray tCar; uniform vec4 uLamps, uBase, uFlake, uBroken, uDent[${DENTS}], uPush[${DENTS}]; uniform int uDentN; uniform float uScratch; uniform vec3 uPaint2, uTrim; uniform float uHeat, uDirt, uCarWet, uOwn, uWheel, uPearl, uInside, uIndoor, uTyre; uniform vec4 uRoom, uRoom2; uniform sampler2D tDash, tMirror, tLivery; uniform vec4 uFinish; uniform mat4 uMirrorM; uniform vec2 uLive; centroid varying vec3 vP, vN, vL, vLn; varying vec2 vUv; varying vec4 vC, vM, vD;
  vec3 dt(float l, vec2 u){ return texture(tCar, vec3(u, l)).rgb; }
  vec2 env(float r, float c){ vec4 k = r * vec4(-1.0, -0.0275, -0.572, 0.022) + vec4(1.0, 0.0425, 1.04, -0.04); float a = min(k.x * k.x, exp2(-9.28 * c)) * k.x + k.y; return vec2(-1.04, 1.04) * a + k.zw; }
  // heated iron: dull red, orange, then yellow
  vec3 glow(float h){ return vec3(1.0, 0.18, 0.02) * pow(h, 3.0) * 5.0 + vec3(1.0, 0.55, 0.12) * pow(max(h - 0.45, 0.0), 2.0) * 22.0; }
  // twill weave: tows two over, two under, each a little cylinder of fibres
  vec3 weave(vec2 u, out vec2 n){ vec2 g = u * 420.0, c = floor(g), f = fract(g) - 0.5; float o = mod(c.x + c.y, 4.0); bool warp = o < 2.0; float x = warp ? f.x : f.y; n = warp ? vec2(x * 1.1, 0.0) : vec2(0.0, x * 1.1); float fib = 0.85 + 0.3 * hash(floor((warp ? vec2(g.x * 9.0, c.y) : vec2(g.y * 9.0, c.x)))); return vec3(warp ? 1.0 : 0.55) * fib * (1.0 - 1.2 * x * x); }
  // the picture behind the car, blended so that bright sky does not swallow the edges of dark trees
  vec3 rearView(vec2 u){ vec2 s = vec2(704.0, 220.0), q = u * s - 0.5, f = fract(q); ivec2 i = ivec2(floor(q)), m = ivec2(s) - 1; vec4 a = vec4(0.0); f = f * f * (3.0 - 2.0 * f); for (int k = 0; k < 4; k++) { ivec2 o = ivec2(k & 1, k >> 1); vec3 c = texelFetch(tMirror, clamp(i + o, ivec2(0), m), 0).rgb; float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) / (1.0 + dot(c, vec3(0.3, 0.6, 0.1)) * uKey * 4.0); a += vec4(c, 1.0) * w; } return a.rgb / max(a.a, 1e-5); }
  // the livery sheet holds the car drawn from five sides; sizes match cars/livery.js
  vec4 livery(){ const float K = 401.5686, K2 = 445.2174; const vec2 S = vec2(2048.0, 2560.0); vec3 n = vLn, a = abs(n), p = vL, X = dFdx(vL), Y = dFdy(vL); vec2 u, gx, gy;
    if (n.y > max(a.x, a.z)) { u = vec2((2.6 - p.z) * K, 1630.0 + p.x * K); gx = vec2(-X.z, X.x) * K; gy = vec2(-Y.z, Y.x) * K; }
    else if (a.x >= a.z) { float s = n.x > 0.0 ? -1.0 : 1.0; u = vec2(s < 0.0 ? (2.6 - p.z) * K : (p.z + 2.5) * K, (s < 0.0 ? 600.0 : 1200.0) - p.y * K); gx = vec2(s * X.z, -X.y) * K; gy = vec2(s * Y.z, -Y.y) * K; }
    else { float s = n.z > 0.0 ? 1.0 : -1.0; u = vec2((s > 0.0 ? 0.0 : 1024.0) + (1.15 + s * p.x) * K2, 2560.0 - p.y * K2); gx = vec2(s * X.x, -X.y) * K2; gy = vec2(s * Y.x, -Y.y) * K2; }
    return textureGrad(tLivery, u / S, gx / S, gy / S); }
  // is this spot inside the cabin, out of the rain? uRoom: half width, back, front, half width between the door linings
  bool inRoom(){ float f = uRoom.z + (vL.y < 0.8 ? 0.27 : 0.0); return vL.z > uRoom.y && vL.z < f && (uIndoor > 0.5 ? abs(vL.x) < uRoom.x : abs(vL.x) < uRoom.w && vL.y > 0.2 && vL.y < 0.9); }
  void main(){
    int id = int(vM.w + 0.5); vec3 N = normalize(vN), V = normalize(uCamPos - vP), L = uSunDir; if (!gl_FrontFacing) N = -N; float dist = distance(uCamPos, vP); vec3 Ng = N, alb = vC.rgb, em = vec3(0.0); float ao = vC.a, rough = vM.x, metal = vM.y, coat = vM.z; ao = uWheel > 0.5 ? mix(ao, 1.0, 0.45) : mix(ao, ao * ao, 0.5);
    vec3 dx = dFdx(vP), dy = dFdy(vP); vec2 du = dFdx(vUv), dv = dFdy(vUv);
    if (vD.x > -0.5 && id != 9) { vec2 u = vUv * vD.yz; vec3 t = dt(vD.x, u); vec3 a = cross(dy, N), b = cross(N, dx), T = a * du.x + b * dv.x, B = a * du.y + b * dv.y; float k = inversesqrt(max(max(dot(T, T), dot(B, B)), 1e-20)), fade = smoothstep(3.0, 0.4, max(length(du * vD.yz), length(dv * vD.yz)) * 6.0); vec2 nn = (t.xy * 2.0 - 1.0) * vD.w * fade; N = normalize(N + (T * nn.x + B * nn.y) * k); if (id == 21) { rough = mix(0.35, 0.95, t.b); } if (id == 5 || id == 27 || id == 7) rough = mix(rough, t.b, 0.5); if (id == 16) { float hole = smoothstep(0.35, 0.6, t.b); alb *= mix(0.05, 1.0, hole); em += glow(uHeat) * hole; rough = 0.35; } }
    float spark = 0.0; vec3 Nc = Ng;
    if (id <= 1) {
      alb = id == 0 ? uBase.rgb : uPaint2; metal = id == 0 ? uBase.a : 0.9; 
      // metal flakes, each a mirror at its own angle; they thin out with distance so the paint never boils
      vec3 an = abs(vLn); vec2 q = an.y > max(an.x, an.z) ? vL.xz : an.x > an.z ? vL.zy : vL.xy; float fp = max(max(length(dFdx(q)), length(dFdy(q))) * 0.8, 2e-4), lv = log2(fp / 0.00045), b0 = max(floor(lv), 0.0), ft = clamp(lv - b0, 0.0, 1.0); vec3 H = normalize(L + V), fn = vec3(0.0); 
      for (int i = 0; i < 2; i++) { float c = 0.0009 * exp2(b0 + float(i)); vec3 r = hash3(floor(q / c) + float(i) * 7.0 + b0 * 13.0); vec3 m = normalize(Ng + (r - 0.5) * 0.75); float w = i == 0 ? 1.0 - ft : ft; fn += (r - 0.5) * w; spark += pow(max(dot(m, H), 0.0), 260.0) * w * step(r.z, uFlake.x) * smoothstep(3.0, 0.0, lv); }
      N = normalize(Ng + fn * 0.12 * uFlake.x * smoothstep(3.0, 0.7, dist)); rough = mix(0.42, 0.28, metal);
      float fc = 1.0 - max(dot(Ng, V), 0.0); alb = mix(alb, uFlake.yzw, uPearl * pow(fc, 1.6)); alb *= mix(1.0, 0.55, fc * fc * metal); // colour deepens towards the edges
      coat *= uFinish.y; rough = mix(rough, uFinish.z, uFinish.w);
      if (uFinish.x > 0.5) { vec4 d = livery(); if (d.a > 0.003) { vec3 g = sqrt(alb) * (1.0 - d.a) + d.rgb; alb = g * g; metal *= 1.0 - d.a; spark *= 1.0 - d.a; N = normalize(mix(N, Ng, d.a)); rough = mix(rough, max(uFinish.z, 0.35), d.a); } }
      // orange peel in the clearcoat
      vec2 pq = q * 160.0; Nc = normalize(Ng + (vec3(vnoise(pq), vnoise(pq + 19.0), vnoise(pq + 41.0)) - 0.5) * 0.012 * smoothstep(5.0, 0.8, dist));
    } else if (id == 22 || (id == 2 && uTrim.x > 0.5 && uWheel < 0.5)) {
      vec3 an = abs(vLn); vec2 q = an.y > max(an.x, an.z) ? vL.xz : an.x > an.z ? vL.zy : vL.xy, wn; vec3 w = weave(q, wn); float f = smoothstep(0.004, 0.0008, length(fwidth(q))); vec3 T = normalize(cross(Ng, vec3(0.31, 0.2, 0.93))), B = cross(Ng, T); N = normalize(Ng + (T * wn.x + B * wn.y) * f); alb = vec3(0.022) * mix(vec3(0.75), w, f); metal = 0.55; rough = 0.38; coat = id == 22 ? 1.0 : 0.7;
    }
    // scraped paint: long scratches everywhere the car has rubbed, bare metal and creases inside dents
    if (uScratch > 0.004 && id <= 2 && uWheel < 0.5) { float bare = 0.0, near = 0.0; for (int i = 0; i < uDentN; i++) { vec3 r = vL - uDent[i].xyz; float R = uDent[i].w * 0.9, q = dot(r, r) / (R * R); if (q < 1.0) near = max(near, (1.0 - q) * smoothstep(0.02, 0.2, length(uPush[i].xyz))); }
      vec2 q = abs(vLn.x) > abs(vLn.z) ? vec2(vL.z, vL.y) : vec2(vL.x, vL.y); float band = smoothstep(0.85, 0.5, vL.y) * smoothstep(0.15, 0.3, vL.y), a = vnoise(vec2(q.x * 3.0, q.y * 210.0)) * vnoise(vec2(q.x * 1.3 + 7.0, q.y * 47.0)), b = vnoise(q * vec2(14.0, 90.0) + 3.0); bare = smoothstep(0.72 - 0.42 * near - 0.2 * uScratch * band, 0.8 - 0.35 * near - 0.2 * uScratch * band, a * 0.75 + b * 0.35 * (0.3 + near)); bare *= max(near * 1.4, uScratch * band); bare = clamp(bare, 0.0, 1.0);
      alb = mix(alb, mix(vec3(0.2, 0.2, 0.21), vec3(0.02), step(0.5, float(id)) * 0.6), bare); metal = mix(metal, 0.8, bare); rough = mix(rough, 0.5, bare); coat *= 1.0 - bare; spark *= 1.0 - bare; N = normalize(N + (vnoise(vL.zy * 300.0) - 0.5) * 0.3 * bare); }
    // lamps, dark where they are broken
    float lampOk = 1.0 - (vL.z > 0.0 ? (vL.x > 0.0 ? uBroken.x : uBroken.y) : (vL.x > 0.0 ? uBroken.z : uBroken.w)); if (id >= 11 && id <= 13) { alb *= mix(0.15, 1.0, lampOk); coat *= lampOk; }
    if (id == 13) em += vec3(0.75, 0.88, 1.0) * uLamps.x * 14.0 * lampOk; else if (id == 12) em += vec3(1.0, 0.012, 0.006) * (uLamps.x * 0.5 + uLamps.y * 5.0 + 0.02) * lampOk; else if (id == 11) em += vec3(1.0, 0.3, 0.01) * (vL.x > 0.0 ? uLamps.z : uLamps.w) * 5.0;
    if (id == 9) { if (uLive.x > 0.5) { vec3 t = texture(tDash, vUv).rgb; em += t * t * mix(0.9, 0.34, uNight) / max(uKey * 2.0, 0.5) * 2.2; } else { vec3 t = dt(vD.x, vUv); em += vec3(1.0, 0.32, 0.03) * t.r * t.r * (0.35 + 0.5 * uNight); } }
    if (id == IDSCREEN) { if (uLive.y > 0.5) { em += rearView(vUv) * 0.85; } }
    if (id == 17) { // sidewall: raised rings, ribs and a maker's name
      float r = length(vL.yz) * uTyre, a = atan(vL.z, vL.y); float ring = smoothstep(0.0025, 0.0, abs(r - 0.352)) + smoothstep(0.002, 0.0, abs(r - 0.288)); float rb = smoothstep(0.35, 0.65, abs(sin(a * 90.0))) * smoothstep(0.362, 0.368, r); N = normalize(N + V * 0.0 + Ng * 0.0 + vec3(0.0, 0.25, 0.0) * (ring - rb * 0.6)); alb *= 1.0 + ring * 1.2; }
    // road grime: heavy low down and behind the wheels, thin on top
    float grime = 0.0; if (uDirt > 0.005 && uWheel < 0.5 && id != 9 && !inRoom()) { vec2 q = vL.zy * 7.0 + vL.x * 3.0; float n0 = vnoise(q) * 0.6 + vnoise(q * 4.1) * 0.4, low = smoothstep(0.75, 0.15, vL.y), wh = exp(-pow((vL.z - 0.85) / 0.45, 2.0)) + exp(-pow((vL.z + 1.75) / 0.3, 2.0)); grime = clamp(uDirt * (low * 1.2 + wh * low * 1.1 + 0.18) * (0.55 + n0), 0.0, 0.94) * smoothstep(0.1, 0.5, ao + 0.2); } else if (uWheel > 0.5) grime = uDirt * 0.55 * smoothstep(0.8, 0.3, ao + 0.2 * vnoise(vL.yz * 40.0));
    if (grime > 0.0) { alb = mix(alb, vec3(0.105, 0.082, 0.058) * mix(1.0, 0.5, uCarWet), grime); metal *= 1.0 - grime; coat *= 1.0 - grime; rough = mix(rough, 0.95, grime); spark *= 1.0 - grime; N = normalize(mix(N, Ng, grime)); }
    // rain on the skin, but not on what is under the glass
    bool dry = uWheel < 0.5 && inRoom(); float cr = 0.03; if (!dry && uCarWet > 0.02 && uWheel < 0.5 && ao > 0.35 && id != 9) { rough = mix(rough, min(rough, 0.25), uCarWet * 0.7); alb *= mix(1.0, 0.7, uCarWet * (1.0 - metal) * (1.0 - coat)); coat = max(coat, uCarWet * 0.8); if (dist < 9.0) { vec3 b = beads(vL, vLn, uCarWet, uTime); if (b.z > 0.0) { vec3 an = abs(vLn), U = an.y > max(an.x, an.z) ? vec3(1, 0, 0) : an.x > an.z ? vec3(0, 0, 1) : vec3(1, 0, 0), W = an.y > max(an.x, an.z) ? vec3(0, 0, 1) : vec3(0, 1, 0); vec3 wn = mat3(modelMatrix1) * (U * b.x + W * b.y); Nc = normalize(Nc + wn * smoothstep(9.0, 4.0, dist)); } } } else if (uWheel > 0.5 && uCarWet > 0.02) { rough = mix(rough, 0.55, uCarWet * 0.7); alb *= 1.0 - 0.3 * uCarWet; }

    vec3 bx = dFdx(Ng), by = dFdy(Ng); float bend = min(0.7 * (dot(bx, bx) + dot(by, by)), 0.35); rough = pow(rough * rough * rough * rough + bend, 0.25); cr = pow(cr * cr * cr * cr + bend, 0.25);
    float ndv = max(dot(N, V), 0.02), ndl = max(dot(N, L), 0.0), vis = ndl > 0.0 || coat > 0.0 ? sunVis(vP + Ng * 0.004) : 0.0; vec3 F0 = mix(vec3(0.04), alb, metal), H = normalize(L + V); float a = max(rough * rough, 0.004), ground = carShade(vP - vec3(0.0, 0.3, 0.0)); vec3 amb = skyLight(N); amb = mix(amb, uBounce * 0.35, (1.0 - ground) * clamp(0.5 - N.y, 0.0, 1.0));
    vec3 sp, lamp = lampLight(vP, N, V, max(a, 0.03), sp); if (dry) { lamp *= 0.05; sp *= 0.03; } vec3 c = alb * (1.0 - metal) * (uSunCol * ndl * vis * 0.3183 + amb * ao + lamp) + sp * mix(vec3(1.0), alb * 12.0, metal);
    c += alb * metal * 0.22 * (uSunCol * ndl * vis * 0.3183 + amb * ao + lamp); // flakes scatter some light like chalk
    c += uSunCol * vis * ndl * min(ggx(max(dot(N, H), 0.0), ndv, ndl, a), 60.0) * (F0 + (1.0 - F0) * pow(1.0 - max(dot(V, H), 0.0), 5.0));
    vec3 R = reflect(-V, N); vec2 e = env(rough, ndv); float so = clamp(pow(ndv + ao, exp2(-16.0 * rough - 1.0)) - 1.0 + ao, 0.0, 1.0); c += probe(R, rough) * (F0 * e.x + e.y) * so; c += uSunCol * vis * spark * 5.0 * alb * uFlake.x;
    if (coat > 0.01) { float cv = max(dot(Nc, V), 0.02), F = fresnel(cv, 0.045) * coat; vec3 Rc = reflect(-V, Nc); vec3 rf; float keep; vec3 k = probe(Rc, cr); if (uOwn > 0.5 && uProbing < 0.5 && (keep = readCar(Ng, rf)) > 0.0) { float same = smoothstep(0.02, 0.0, 1.0 - dot(Nc, Ng)) * smoothstep(0.02, 0.002, bend); k = mix(k, rf, same * keep); } c = c * (1.0 - F) + k * F * so; float cl = max(dot(Nc, L), 0.0); c += uSunCol * vis * cl * min(ggx(max(dot(Nc, H), 0.0), cv, max(cl, 0.02), max(cr * cr, 0.0025)), 900.0) * F; }
    if (id == 14 && uLive.y > 0.5) { vec4 q = uMirrorM * vec4(reflect(-V, Ng), 0.0); vec2 u = q.xy / max(q.w, 1e-4) * 0.5 + 0.5; float in1 = step(0.0, q.w) * smoothstep(0.0, 0.06, min(min(u.x, 1.0 - u.x), min(u.y, 1.0 - u.y))); c = mix(c, rearView(clamp(u, 0.0, 1.0)) * 0.88, in1); }
    if (dry && uLive.x > 0.5) c += alb * vec3(1.0, 0.7, 0.42) * uNight * 0.3 / max(uKey * 2.0, 0.5) * exp(-2.2 * distance(vL, vec3(vL.x * 0.6, 0.8, uRoom2.x))) * (0.4 + 0.6 * ao); // the instruments light the cabin at night
    if (uInside > 0.5 && ao < 0.95 && uWheel < 0.5) c += alb * (1.0 - metal) * uAmb * 0.16 * smoothstep(1.2, 0.5, length(vL - vec3(0.0, 0.7, uRoom2.y)) * 0.6);
    gl_FragColor = vec4(outc(c + em), 0.0); }`.replace('IDSCREEN', MAT_NAMES.indexOf('screen')) // alpha 0 marks a moving thing, so reflections never reuse it from the wrong place

// the same shader, stopped before the lighting, drawn flat onto the livery sheet: colour first, then coat, roughness and metal
export function bakeMaterial(car, shared, rev) {
  const stop = 'vec3 bx = dFdx(Ng), by = dFdy(Ng);', vert = VERT.replace('attribute float _mat, _ao;', 'attribute float _mat, _ao; attribute vec3 sheet;').replace('void main(){', 'void main(){ vec4 flat4;').replace(/gl_Position = projectionMatrix \* mv;/, `gl_Position = projectionMatrix * mv; gl_Position = vec4(sheet.xy * 2.0 - 1.0, ${rev ? '0.5 + 0.45 * sheet.z' : '-0.9 * sheet.z'}, 1.0);`)
  return new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...lightUniforms(shared), ...car.u, uBake: { value: 1 }, uOwn: { value: 0 } }, lights: true, vertexShader: vert, fragmentShader: `uniform mat4 modelMatrix1; uniform float uBake;\n${FRAG.replace('if (!gl_FrontFacing) N = -N;', 'if (dot(N, V) < 0.0) N = -N;').replace(stop, `if (uBake > 0.5) { gl_FragColor = uBake < 1.5 ? vec4(pow(clamp(alb, 0.0, 1.0), vec3(1.0 / 2.2)), 1.0) : vec4(clamp(coat, 0.0, 1.0), clamp(rough, 0.05, 1.0), clamp(metal, 0.0, 1.0), 1.0); return; } ${stop}`)}` })
}

const GLASS_FRAG = /* glsl */ `${LIT_PARS} ${LIGHT} ${REFL_READ} ${BEADS} uniform float uCarWet, uDirt, uOwn, uInside, uSlip; uniform vec4 uCrack[4], uWipe, uPivot[2], uPivotB[2]; uniform sampler2D tBack; uniform vec2 uBackPx; centroid varying vec3 vP, vN, vL, vLn; varying vec2 vUv; varying vec4 vC, vM, vD;
  // seconds since a blade last crossed this spot; large where none reaches
  float swept(vec2 p){ float s = 60.0; for (int i = 0; i < 2; i++) { if (float(i) >= uWipe.w) break; vec2 d = p - uPivot[i].xy; float r = length(d); if (r > uPivot[i].z || r < uPivotB[i].y) continue; float a = (atan(d.x, -d.y) - uPivotB[i].x) / uPivot[i].w; if (abs(a) > 1.0) continue; float c = acos(-a), t0 = mod(uWipe.x - c, 6.2832), t1 = mod(uWipe.x - 6.2832 + c, 6.2832); s = min(s, min(t0, t1) / uWipe.y + uWipe.z); } return s; }
  // drops seen from the seat: fresh specks, fat ones that shiver, and runs driven up the glass by the wind
  vec3 rainOn(vec2 p, float amt, float age, float px){ vec3 o = vec3(0.0); float grow = smoothstep(0.0, 1.6, age * (0.25 + amt)); for (int k = 0; k < 4; k++) { float sz = k == 0 ? 0.026 : k == 1 ? 0.0145 : k == 2 ? 0.0078 : 0.0044, seen = smoothstep(0.55, 0.2, px / sz); if (seen <= 0.0) continue; vec2 g = p / sz; float run = 0.0, cx = floor(g.x); if (k < 2) { run = step(0.55, hash(vec2(cx, 5.0 + float(k)))); g.x += 0.18 * sin(g.y * 0.35 + cx) * run; g.y *= mix(1.0, 0.4, run * smoothstep(1.0, 12.0, uSlip)); g.y += uTime * 0.0 + uTime * run * (0.6 + 2.4 * hash(vec2(cx, 8.0))) * smoothstep(3.0, 40.0, uSlip) * 3.0; }
      vec2 id = floor(g), f = fract(g) - 0.5; vec3 r = hash3(id + float(k) * 57.0 + floor(uTime * 0.35 + hash(id) * 9.0) * (k > 1 ? 13.0 : 0.0)); f -= (r.xy - 0.5) * 0.5; float R = (0.12 + 0.24 * r.z) * mix(0.55, 1.0, grow), d = length(f * vec2(1.0, 1.0 - 0.25 * run)) / R; if (r.y > amt * grow * (k == 0 ? 0.22 : k == 1 ? 0.36 : 0.5)) continue; float tail = run * step(0.0, f.y) * smoothstep(R * 0.7, 0.0, abs(f.x)) * smoothstep(0.7, 0.0, f.y) * 0.35; if (d < 1.0) { float e = d * d; o = vec3(f / R * seen, seen); } else if (tail > 0.02 && o.z < tail) o = vec3(f.x / R * 0.6, 0.0, tail * seen); } return o; }
  void main(){ vec3 N = normalize(vN), V = normalize(uCamPos - vP), L = uSunDir; if (dot(N, V) < 0.0) N = -N; float dist = distance(uCamPos, vP), vis = sunVis(vP), ndv = max(dot(N, V), 0.02); vec3 Nc = N; float film = uDirt * 0.25 * (0.5 + vnoise(vL.xy * 9.0 + vL.z * 5.0));
    vec3 drop = vec3(0.0); float clean = 60.0; if (uWipe.w > 0.5 && vL.z > 0.0) clean = swept(vL.xz); if (uInside > 0.5) { if (uCarWet > 0.02) { vec2 q = abs(vLn.y) > 0.45 ? vL.xz : vec2(vL.z, -vL.y * 1.3); drop = rainOn(q, clamp(uCarWet * 0.75 + uRain * 0.35, 0.0, 1.0), clean, length(fwidth(q))); } } else if (uCarWet > 0.02 && dist < 9.0 && clean > 0.5) { vec3 b = beads(vL, vLn, uCarWet, uTime); if (b.z > 0.0) { vec3 T = normalize(cross(vec3(0, 1, 0), N)), B = cross(N, T); Nc = normalize(N + (T * b.x + B * b.y) * 0.8); film += 0.08; } }
    // impact stars: radial splits and rings
    float ck = 0.0; for (int i = 0; i < 4; i++) { if (uCrack[i].w <= 0.0) continue; vec3 q = vL - uCrack[i].xyz; float r = length(q), an = atan(q.y, abs(q.x) > abs(q.z) ? q.x : q.z); if (r > uCrack[i].w) continue; float j = vnoise(vec2(an * 4.0, float(i) * 7.0)) , sp = smoothstep(0.02 / max(r, 0.02) * 0.12, 0.0, abs(fract(an * 2.2 + j * 1.5 + 0.12 * vnoise(vec2(r * 40.0, an * 3.0))) - 0.5) - 0.0), rg = smoothstep(0.004, 0.0, abs(fract(r * 9.0 + vnoise(vec2(an * 5.0, 1.0)) * 0.7) - 0.5) * 0.1); ck = max(ck, (sp + rg * 0.7) * smoothstep(uCrack[i].w, uCrack[i].w * 0.4, r)); }
    float F = fresnel(max(dot(Nc, V), 0.02), 0.05), a = mix(uInside > 0.5 ? 0.05 : 0.42, 1.0, F * 0.6); vec3 R = reflect(-V, Nc), H = normalize(L + V); vec3 rf; float keep; vec3 k = probe(R, 0.02); if (uOwn > 0.5 && uInside < 0.5 && (keep = readCar(N, rf)) > 0.0) k = mix(k, rf, keep * step(0.9999, dot(Nc, N))); vec3 c = k * F * (uInside > 0.5 ? 0.35 : 1.0); c += uSunCol * vis * min(ggx(max(dot(Nc, H), 0.0), ndv, max(dot(Nc, L), 0.02), 0.003), 700.0) * F * max(dot(Nc, L), 0.0);
    vec3 dust = vec3(0.16, 0.14, 0.11) * (uSunCol * max(dot(N, L), 0.0) * vis * 0.3183 + skyLight(N)); c += dust * film; a = max(a, film); c = mix(c, (uAmb + uSunCol * vis * 0.12) * 0.7, clamp(ck, 0.0, 1.0) * 0.8); a = max(a, ck * 0.85);
    if (uInside > 0.5) { // a film of water smears the view just behind the blade; each drop is a tiny lens
      float smear = uCarWet * uRain * smoothstep(0.28, 0.0, clean) * 0.35, haze = uCarWet * 0.05; vec2 u = gl_FragCoord.xy * uBackPx; if (drop.z > 0.01) { vec3 ax = abs(vLn.y) > 0.45 ? vec3(drop.x, 0.0, drop.y) : vec3(0.0, -drop.y, drop.x), W = mat3(modelMatrix1) * ax; float e = min(dot(drop.xy, drop.xy), 1.0); vec3 b = probe(normalize(-V - W * (0.35 + 1.25 * e)), 0.08); b *= 1.0 - 0.75 * e * e * e; b += uSunCol * vis * 0.4 * smoothstep(0.985, 1.0, dot(normalize(N + W * 0.8), H)); c = mix(c, b, drop.z * 0.94); a = mix(a, 1.0, drop.z * 0.94); } else if (smear > 0.01) { vec3 b = (texture(tBack, u + vec2(0.006, 0.0)).rgb + texture(tBack, u - vec2(0.006, 0.0)).rgb + texture(tBack, u + vec2(0.0, 0.009)).rgb) / 3.0; c = mix(c, b, smear); a = mix(a, 1.0, smear); } c = mix(c, uAmb * 0.4, haze * 0.4); }
    gl_FragColor = vec4(outc(c), a); }`

const PARTS = ['body', 'hood', 'rear', 'doorL', 'doorR', 'cabin', 'cluster', 'steer', 'throttle', 'brake', 'bay', 'engA', 'engB', 'engC', 'engD', 'kitstock', 'kittrack', 'kitattack']
export const WHEELS = ['FL', 'FR', 'RL', 'RR']
const WHITE = dataTexture(new Uint8Array([0, 0, 0, 0]), 1, 1, THREE.RGBAFormat, THREE.UnsignedByteType)

// One kind of car, loaded once and shared by every car of that kind.
export class CarModel {
  static async load(name) {
    const [g, info] = await Promise.all([new GLTFLoader().loadAsync(`${BASE}cars/${name}.glb`), fetch(`${BASE}cars/${name}.json`).then((r) => r.json())])
    const m = new CarModel(); m.name = name; m.info = info; m.parts = {}; m.pivot = {}
    // the file numbers materials by its own list; turn that into ours
    const map = info.mats.map((k) => MAT_NAMES.indexOf(k))
    g.scene.traverse((o) => {
      if (!o.isMesh) return
      const n = o.name.replace(/_?(\d)$/, (_, d) => (/^(proxy|far)/.test(o.name) ? _ : `.${d}`)), at = o.geometry.attributes._mat; if (!at.done) { for (let i = 0; i < at.count; i++) at.setX(i, map[Math.round(at.getX(i))]); at.done = true }
      m.parts[n] = o.geometry; m.pivot[n] = o.position.clone(); const wheel = /^(wheel|caliper)/.test(n)
      if (!wheel) o.geometry.translate(o.position.x, o.position.y, o.position.z) // body panels keep their place on the car, for paint and dents
    })
    return m
  }
  // the wheel without its own rim, for the shop's designs: same tyre and disc, minus the bright parts
  bare(key) {
    const src = this.parts[key]; if (!src) return; if ((this.bares ??= {})[key]) return this.bares[key]; const drop = new Set(['rim', 'rimdark', 'chrome'].map((k) => MAT_NAMES.indexOf(k))), M_ = src.attributes._mat, I = src.index.array, out = []
    for (let i = 0; i < I.length; i += 3) if (!drop.has(Math.round(M_.getX(I[i])))) out.push(I[i], I[i + 1], I[i + 2]); const g = new THREE.BufferGeometry(); for (const k in src.attributes) g.setAttribute(k, src.attributes[k]); g.setIndex(out); return (this.bares[key] = g)
  }
  // a shop rim scaled to this wheel; right-hand wheels get a mirrored copy so blades and lettering face forward
  rim(rims, name, key) {
    const id = `${name}|${key}`; if ((this.rimSet ??= {})[id]) return this.rimSet[id]; const s = this.parts[key].attributes, side = MAT_NAMES.indexOf('tyreside'), left = /L$/.test(key); let w = 0, R = 9; for (let i = 0; i < s._mat.count; i++) if (Math.round(s._mat.getX(i)) === side) { w = Math.max(w, Math.abs(s.position.getX(i))); R = Math.min(R, Math.hypot(s.position.getY(i), s.position.getZ(i))) }
    const kx = (w / rims.w) * (left ? 1 : -1), kr = (R * 1.045) / rims.R, make = (src) => { if (!src) return; const g = src.clone(), p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < p.count; i++) { p.setXYZ(i, p.getX(i) * kx, p.getY(i) * kr, p.getZ(i) * kr); v.set(n.getX(i) / kx, n.getY(i) / kr, n.getZ(i) / kr).normalize(); n.setXYZ(i, v.x, v.y, v.z) } if (!left) { const I = g.index.array; for (let i = 0; i < I.length; i += 3) { const t = I[i]; I[i] = I[i + 1]; I[i + 1] = t } } return g }
    return (this.rimSet[id] = [make(rims.parts[name]), make(rims.parts[`${name}.1`])])
  }
  proxy() { const g = this.parts.proxy, i = g.index.array, p = g.attributes.position, t = new Float32Array(i.length * 3), tone = []; for (let k = 0; k < i.length; k++) { t[k * 3] = p.getX(i[k]); t[k * 3 + 1] = p.getY(i[k]); t[k * 3 + 2] = p.getZ(i[k]); if (k % 3 === 0) tone.push(g.attributes._mat.getX(i[k])) } return { tris: t, tone } }
}

const HINGE = [['hood', 'x'], ['rear', 'x'], ['doorL', 'y', 1], ['doorR', 'y', -1]]
// the shop's rims, shared by every car
export class Rims {
  static async load() { const m = await CarModel.load('rims'); return { parts: m.parts, R: m.info.R, w: m.info.w } }
}
const table = (k) => MAT_NAMES.map((n) => new THREE.Vector4(...k(M[n])))
export const LOOK = { base: [0.42, 0.006, 0.01, 1], paint2: [0.02, 0.02, 0.022], flake: 0.8, pearl: 0.25, pearlTint: [0.75, 0.12, 0.02], carbon: true, leather: [0.09, 0.012, 0.008], rim: [0.42, 0.42, 0.44], caliper: [0.5, 0.02, 0.012] }

export class Car {
  constructor(model, shared, tCar, tracer, { own = false } = {}) {
    this.model = model; this.own = own; this.object = new THREE.Group(); this.object.matrixAutoUpdate = false; this.nodes = {}; this.lod = -1
    const v = (value) => ({ value }), i = model.info
    this.u = {
      uA: v(table((m) => [m[0], m[1], m[2], m[3]])), uB: v(table((m) => [m[4], m[5], m[6], 0])), uC: v(table((m) => [m[7], m[8], m[9], 0])), tCar: v(tCar), tRefl: tracer?.road.u.tRefl ?? v(WHITE), uReflPx: tracer?.road.u.uReflPx ?? v(new THREE.Vector4(1, 1, 1, 1)),
      uLamps: v(new THREE.Vector4()), uBase: v(new THREE.Vector4()), uFlake: v(new THREE.Vector4()), uPaint2: v(new THREE.Vector3()), uTrim: v(new THREE.Vector3()), uPearl: v(0), uHeat: v(0), uDirt: v(0), uCarWet: v(0), uOwn: v(own ? 1 : 0), uWheel: v(0), uIndoor: v(0), uTyre: v(0.3955 / i.radius), tLivery: v(WHITE), uFinish: v(new THREE.Vector4(0, 1, 0, 0)), uRoom: v(new THREE.Vector4(0.8, -0.75, 1.68, 0)), uRoom2: v(new THREE.Vector4(1.3, 0.8, 0, 0)), uInside: v(0), tDash: v(WHITE), tMirror: v(WHITE), uMirrorM: v(new THREE.Matrix4()), uLive: v(new THREE.Vector2()), tBack: v(WHITE), uBackPx: v(new THREE.Vector2(1, 1)), uSlip: v(0), uWipe: v(new THREE.Vector4()), uPivot: v([new THREE.Vector4(), new THREE.Vector4()]), uPivotB: v([new THREE.Vector4(), new THREE.Vector4()]), modelMatrix1: v(new THREE.Matrix4()),
      uDent: v(Array.from({ length: DENTS }, () => new THREE.Vector4())), uPush: v(Array.from({ length: DENTS }, () => new THREE.Vector4())), uDentN: v(0), uBroken: v(new THREE.Vector4()), uScratch: v(0), uCrack: v(Array.from({ length: 4 }, () => new THREE.Vector4())),
    }
    const mk = (extra, frag = FRAG, o = {}) => new THREE.ShaderMaterial({ uniforms: { ...lightUniforms(shared), ...this.u, ...extra }, lights: true, vertexShader: VERT, fragmentShader: `uniform mat4 modelMatrix1;\n${frag}`, ...o })
    this.mat = mk({}); this.mat.side = THREE.DoubleSide; this.trim = mk({ uIndoor: v(1) }); this.trim.side = THREE.DoubleSide
    this.glass = mk({}, GLASS_FRAG, { transparent: true, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide, depthWrite: false })
    this.depth = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: `${DENT} void main(){ vec3 p = position, n = normal; if (uDentN > 0) dent(p, n, position); gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }' })
    const at = (name, pivot) => { const g = new THREE.Group(); g.position.copy(pivot); const inner = new THREE.Group(); inner.position.copy(pivot).negate(); g.add(inner); this.nodes[name] = g; this.object.add(g); return inner }
    this.meshes = []
    const mesh = (key, parent, mat, glass) => { const levels = [model.parts[key], model.parts[`${key}.1`], model.parts[`${key}.2`]]; if (!levels[0]) return; const m = new THREE.Mesh(levels[0], mat); m.userData.levels = levels; m.userData.key = key; m.frustumCulled = false; m.castShadow = !glass; m.receiveShadow = true; m.renderOrder = glass ? 950 : own ? 2 : 4; if (!glass) { m.customDepthMaterial = this.depth; m.onBeforeShadow = () => { m.geometry = m.userData.levels[2] ?? m.userData.levels[1] ?? m.userData.levels[0] }; m.onAfterShadow = () => { m.geometry = m.userData.now } } parent.add(m); this.meshes.push(m) }
    for (const p of PARTS) { if (!model.parts[p]) continue; const inner = at(p, model.pivot[p]); mesh(p, inner, /^(cabin|cluster|steer|throttle|brake)/.test(p) ? this.trim : this.mat); mesh(`${p}_glass`, inner, this.glass, true) }
    this.wheels = WHEELS.map((k, w) => {
      const heat = v(0), mat = mk({ uHeat: heat, uWheel: v(1) }); mat.side = THREE.DoubleSide; const hub = new THREE.Group(), spin = new THREE.Group(); hub.position.copy(model.pivot[`wheel${k}`]); hub.add(spin); this.object.add(hub); mesh(`wheel${k}`, spin, mat); const tyre = this.meshes.at(-1); mesh(`caliper${k}`, hub, mat)
      return { hub, spin, heat, mat, tyre, home: hub.position.clone(), left: w % 2 === 0 }
    })
    if (model.parts.far) { this.far = new THREE.Mesh(model.parts.far, this.mat); this.far.frustumCulled = false; this.far.castShadow = true; this.far.visible = false; this.far.renderOrder = 4; this.object.add(this.far) }
    this.cover = model.parts.bay ? (model.info.bay ?? 'hood') : null; this.open = false; this.swing = {}; for (const [n] of HINGE) if (model.parts[n]) { const g = model.parts[n]; g.computeBoundingBox(); this.swing[n] = (g.boundingBox.min.z + g.boundingBox.max.z) / 2 < model.pivot[n].z ? 1 : -1 }
    for (const p of ['throttle', 'brake']) if (model.parts[p]) { model.parts[p].computeBoundingBox(); this.swing[p] = (model.parts[p].boundingBox.min.y + model.parts[p].boundingBox.max.y) / 2 < model.pivot[p].y ? -1 : 1 }
    this.steerAxis = new THREE.Vector3(...i.steerAxis).normalize(); this.look(LOOK); this.setLod(0); this.outfit({})
    if (own && tracer) this.traced(tracer)
    this.entry = { m: this.object.matrix, type: 0, tint: new THREE.Color(...LOOK.base.slice(0, 3)), fresh: true }
  }
  // a copy of the outer skin in the ray-tracing pass
  traced(tracer) {
    const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...tracer.shared, ...tracer.u, ...this.u }, vertexShader: `attribute float _mat, _ao; varying vec3 vP, vN; varying float vA; ${DENT} void main(){ vec3 p = position, n = normal; if (uDentN > 0) dent(p, n, position); vec4 w = modelMatrix * vec4(p, 1.0); vP = w.xyz; vN = mat3(modelMatrix) * n; vA = _ao; gl_Position = projectionMatrix * viewMatrix * w; }`, fragmentShader: `${tracer.head} varying vec3 vP, vN; varying float vA; float facing(vec3 n){ return 0.5 + 0.48 * dot(n, vec3(0.62, 0.55, 0.559)); } void main(){ vec3 N = normalize(vN), V = normalize(uCamPos - vP); if (dot(N, V) < 0.0) N = -N; if (vA < 0.2) { gl_FragColor = vec4(0.0); return; } vec2 x = noise2(); vec3 c = traceScene(vP + N * 0.02, reflect(-V, N), 0.0, x.y, 0); vec3 was = (uCarP[0] * (uCarInv[0] * vec4(vP, 1.0))).xyz; gl_FragColor = settle(c, was, 2.0, facing(N), 0.55); }` })
    this.ghosts = []
    for (const o of this.meshes) { if (!/^(body|hood|rear|door)/.test(o.userData.key)) continue; const g = new THREE.Mesh(o.geometry, m); g.matrixAutoUpdate = false; g.frustumCulled = false; g.renderOrder = 1; tracer.scene.add(g); this.ghosts.push([g, o]) }
  }
  // garage choices that change the shape: body kit and rims
  outfit({ kit = 'stock', rim = 'works', slot = this.slot ?? 0 }, rims) {
    this.slot = slot
    for (const k of ['stock', 'track', 'attack']) { const n = this.nodes[`kit${k}`]; if (n) n.userData.on = k === kit } this.kit = kit; this.rimName = rim
    this.wheels.forEach((w, i) => { const key = `wheel${WHEELS[i]}`, m = w.tyre, own = rim === 'works' || !rims, P = this.model; m.userData.levels = own ? [P.parts[key], P.parts[`${key}.1`], P.parts[`${key}.2`]] : [P.bare(key), P.bare(`${key}.1`), P.parts[`${key}.2`]]; m.geometry = m.userData.now = m.userData.levels[Math.max(0, Math.min(1, this.lod))]
      if (own) { if (w.rim) w.rim.visible = false; return } if (!w.rim) { const r = (w.rim = new THREE.Mesh(undefined, w.mat)); r.userData.key = 'rim'; r.frustumCulled = false; r.castShadow = false; r.receiveShadow = true; r.renderOrder = this.own ? 2 : 4; r.layers.mask = m.layers.mask; w.spin.add(r); this.meshes.push(r) } w.rim.visible = true; w.rim.userData.levels = P.rim(rims, rim, key); w.rim.geometry = w.rim.userData.now = w.rim.userData.levels[Math.max(0, Math.min(1, this.lod))] })
    this.showNodes()
  }
  showNodes() { for (const [n, g] of Object.entries(this.nodes)) { if (g.userData.gone) continue; if (g.userData.on !== undefined) g.visible = g.userData.on && this.lod < 2; else if (n !== 'bay' && !n.startsWith('eng')) g.visible = this.lod < 2 } this.showEngine() }
  // the chosen engine, drawn only while something lets you see it
  showEngine(open = this.open) { this.open = open; if (!this.cover) return; const on = this.cover === 'always' ? this.lod === 0 : open && this.lod < 2; this.nodes.bay.visible = on; ['A', 'B', 'C', 'D'].forEach((k, i) => { const g = this.nodes[`eng${k}`]; if (g) g.visible = on && i === this.slot }) }
  setLivery(tex) { this.u.tLivery.value = tex ?? WHITE; this.u.uFinish.value.x = tex ? 1 : 0 }
  room(r) { this.u.uRoom.value.set(r[0], r[1], r[2], r[3]); this.u.uRoom2.value.set(r[4], r[5], 0, 0) }
  seat(model, shared, fit, kit) { const d = (this.driver = new DriverFigure(model, shared, { ...fit, axis: this.model.info.steerAxis }, kit)); this.object.add(d.mesh); const w = this.nodes.steer; if (w) { w.position.set(...fit.wheel); w.children[0].position.copy(w.position).negate(); this.turn0 = fit.turn0 ?? 0 } for (const p of ['throttle', 'brake']) { const n = this.nodes[p]; if (n && fit.pedals) n.position.add(new THREE.Vector3(...fit.pedals)) } this.meshes.length && d.setLod(this.lod); return d }
  dispose(tracer) {
    const P = this.model, common = new Set([...Object.values(P.parts), ...Object.values(P.bares ?? {}), ...Object.values(P.rimSet ?? {}).flat(), ...(this.driver?.model.lods ?? [])]); this.object.traverse((o) => { if (o.geometry && !common.has(o.geometry)) o.geometry.dispose() }) // only what belongs to this one car
    this.driver?.dispose(); this.dash?.dispose(); if (this.wipers) for (const g of this.wipers.arms) g.dispose(); for (const [g] of this.ghosts ?? []) { tracer.scene.remove(g); g.material.dispose() } this.mat.dispose(); this.trim.dispose(); this.glass.dispose(); this.depth.dispose() }
  look(l) { const u = this.u, A = u.uA.value, set = (k, c) => A[MAT_NAMES.indexOf(k)].set(c[0], c[1], c[2], A[MAT_NAMES.indexOf(k)].w); u.uBase.value.set(...l.base); u.uPaint2.value.set(...l.paint2); u.uFlake.value.set(l.flake, ...l.pearlTint); u.uPearl.value = l.pearl; u.uTrim.value.x = l.carbon ? 1 : 0; const f = u.uFinish.value; f.y = l.coat ?? 1; f.z = l.rough ?? 0; f.w = l.own ?? 0; set('leather', l.leather); set('rim', l.rim); set('caliper', l.caliper); this.entry?.tint.setRGB(l.base[0], l.base[1], l.base[2]) }
  setLod(k) { if (k === this.lod) return; this.lod = k; this.driver?.setLod(k); if (this.far) { this.far.visible = k > 1; this.showNodes(); for (const w of this.wheels) w.hub.visible = k < 2 } if (k > 1) return; for (const m of this.meshes) { const L = m.userData.levels; m.geometry = m.userData.now = L[k] ?? L[1] ?? L[0] } }
  // put torn-off panels back, for a replay that jumps to before they went
  mend() { for (const g of Object.values(this.nodes)) { const h = g.userData.home; if (!h) continue; h.parent.add(g); g.position.copy(h.p); g.quaternion.copy(h.q); g.scale.copy(h.s); g.userData.gone = false; g.userData.home = null } this.was = null; this.showNodes() }
  // dents, cracks, broken lamps, and panels that hang loose or have gone
  wear(D) {
    if (!D) return; const u = this.u; if (D.version !== this.seen || D !== this.was) { this.seen = D.version; this.was = D; u.uDentN.value = D.dents.length; D.dents.forEach((d, i) => { u.uDent.value[i].set(...d.at, d.R); u.uPush.value[i].set(...d.push, d.crumple) }); for (let i = 0; i < 4; i++) { const c = D.cracks[i]; u.uCrack.value[i].set(...(c ? [...c.at, c.r] : [0, 0, 0, 0])) } u.uBroken.value.set(...D.lamps.map((k) => 1 - k)); u.uScratch.value = Math.min(1, D.scratch + D.dents.length * 0.05) }
    for (const [n, ax, sign] of HINGE) { const g = this.nodes[n]; if (!g) continue; const st = D.panels[n]; if (st === 2) { if (!g.userData.gone) g.visible = false; continue } if (this.lod < 2) g.visible = true; const a = Math.max(D.loose[n] ?? 0, n === this.cover ? this.raise ?? 0 : 0); g.rotation.set(0, 0, 0); g.rotation[ax] = (sign ?? this.swing[n]) * a * (n[0] === 'd' ? 0.9 : 0.85) }
    if (this.cover && this.cover !== 'always') this.showEngine(D.panels[this.cover] === 2 || (D.loose[this.cover] ?? 0) > 0.03 || (this.raise ?? 0) > 0.02)
  }
  // s: { p, q, steer, wheels: [{ y, steer, spin, camber, heat }], throttle, brake, ... } straight from the simulation
  // from the seat, the glass marks what it covers in the alpha channel, so fog meant for the distance leaves the drops alone
  indoors(on) { this.u.uInside.value = on ? 1 : 0; this.glass.blendSrcAlpha = on ? THREE.OneFactor : THREE.ZeroFactor; if (this.driver) this.driver.u.uHide.value = on ? 1 : 0 }
  update(s, dt = 0) {
    const o = this.object, u = this.u; o.position.set(...s.p); o.quaternion.set(...s.q); o.updateMatrix(); u.modelMatrix1.value.copy(o.matrix)
    this.wheels.forEach((w, i) => { const a = s.wheels[i]; w.hub.position.set(w.home.x, w.home.y + a.y, w.home.z); w.hub.rotation.set(0, a.steer, (w.left ? 1 : -1) * (a.camber ?? 0), 'YXZ'); w.spin.rotation.x = a.spin; w.heat.value = a.heat ?? 0; w.hub.visible = !a.off && this.lod < 2 }); this.wear(s.damage)
    this.nodes.steer?.quaternion.setFromAxisAngle(this.steerAxis, (s.hand ?? 0) + (this.turn0 ?? 0)); if (this.nodes.throttle) this.nodes.throttle.rotation.x = this.swing.throttle * (s.throttle ?? 0) * 0.17; if (this.nodes.brake) this.nodes.brake.rotation.x = this.swing.brake * (s.brake ?? 0) * 0.12
    u.uLamps.value.set(s.lights ?? 0, s.brakeLight ?? (s.brake > 0.03 ? 1 : 0), s.left ?? 0, s.right ?? 0); u.uDirt.value = s.dirt ?? 0; u.uCarWet.value = s.wet ?? 0
    if (this.driver?.mesh.visible) this.driver.update(s, dt); o.updateMatrixWorld(true); if (this.ghosts) for (const [g, m] of this.ghosts) { g.geometry = m.userData.levels[1] ?? m.geometry; g.matrixWorld.copy(m.matrixWorld); g.matrix.copy(m.matrixWorld); g.visible = m.visible && o.visible }
  }
}
