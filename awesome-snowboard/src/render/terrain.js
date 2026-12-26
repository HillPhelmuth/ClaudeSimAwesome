// Terrain drawn as a quadtree of one small grid. Each vertex slides onto its coarser neighbour before the switch, so there are no cracks or pops.
import * as THREE from 'three'
import { GROUND } from './ground.js'
import { DEFORM } from './deform.js'
import { SKY_LOOKUP } from './sky.js'
import { LAMPS } from './assets.js'

const WOOD0 = 420, WOOD1 = 1100 // metres over which drawn trees hand over to a painted coat
const Q = 16, LEAF = 2, LEVELS = 15, ROOT = 32768, MAXN = 3600
export const SHADE = `
  uniform sampler2D tShade, tSky; uniform vec3 uSunDir, uSunCol, uAmb, uBounce, uHorizon; uniform float uTime, uWarm, uStorm, uWet; uniform vec3 uCamPos;
  float cloudShadow(vec2 p){ return 1.0; }`
const FRAG = `
  #include <common>
  #include <packing>
  #include <lights_pars_begin>
  #include <shadowmap_pars_fragment>
  varying vec3 vP; varying float vView;
  uniform sampler2D tNorm, tSlope; uniform highp sampler2D tLat; uniform highp sampler2DArray tDetail; uniform float uFresh; uniform vec4 uRoad; uniform vec3 uWind;
  ${GROUND} ${DEFORM} ${SHADE} ${SKY_LOOKUP} ${LAMPS}
  float lum(vec3 c){ return dot(c, vec3(0.3, 0.55, 0.15)); }
  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec3 hash3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
  // layers: 0 snow, 1 drifted snow, 2 rock colour, 3 rock normal, 4 cliff colour, 5 cliff normal, 6 asphalt
  vec3 det(float l, vec2 u){ return texture(tDetail, vec3(u, l)).rgb; } vec3 col(float l, vec2 u){ vec3 c = det(l, u); return c * c; }
  vec2 nrm(float l, vec2 u){ return det(l, u).xy * 2.0 - 1.0; }
  // ice crystals: each cell holds a tiny mirror; only those facing the half-way direction flash
  float glint(vec2 p, vec3 h, float dist){ float s = 0.0; float lv = log2(max(dist, 1.0) * 0.55), f = fract(lv), b = floor(lv); for (int i = 0; i < 2; i++) { float c = 0.0042 * pow(2.0, b + float(i)); vec2 g = p / c, id = floor(g); vec3 r = hash3(id + b * 13.0 + float(i) * 13.0); vec3 n = normalize(vec3((r.xy - 0.5) * 0.95, 1.0).xzy); vec2 o = fract(g) - 0.3 - 0.4 * r.yz; float k = smoothstep(0.9975, 0.9998, dot(n, h)) * smoothstep(0.24, 0.04, length(o)); s += k * (i == 0 ? 1.0 - f : f); } return s; }
  void main(){
    vec2 p = vP.xz; float dist = vView; vec3 V = normalize(uCamPos - vP); bool inside = max(abs(p.x), abs(p.y)) < 4080.0; vec4 m = inside ? texture2D(tMat, matUv(p)) : vec4(0.45, 0.0, 0.05, smoothstep(0.35, 0.75, length(vec2(dFdx(vP.y), dFdy(vP.y))) / max(length(vec2(dFdx(vP.x), dFdy(vP.x))) + length(vec2(dFdx(vP.z), dFdy(vP.z))), 1e-3) * 0.7));
    vec4 nb = inside ? texture2D(tNorm, matUv(p)) : vec4(0.0, 0.0, 0.8, 0.0); vec2 g = nb.xy; if (!inside) { vec3 fn = normalize(cross(dFdy(vP), dFdx(vP))); fn *= sign(fn.y); g = -fn.xz / max(fn.y, 0.08); }
    float ao = mix(1.0, nb.z, 0.85), depth = m.r * 2.4, groomed = m.g, ice = m.b;
    vec4 sf = texture2D(tSoft, p / 64.0 + 0.001953125), cr = texture2D(tCrag, p / 256.0 + 0.001953125); g += sf.gb * softAmp(m) + cr.gb * 5.5 * m.a; g += cr.gb * 0.9 * (1.0 - groomed) * smoothstep(0.15, 0.6, m.a + ice * 0.4);
    // built features: slope from the 25 cm sheet
    float built = 0.0; if (inside && dist < 900.0) { int q = patchAt(p); if (q >= 0) { vec2 u = (p - uPatch[q].xy) / 0.25; if (u.x > 1.0 && u.y > 1.0 && u.x < uPatchS[q].x - 1.0 && u.y < uPatchS[q].y - 1.0) { vec2 gp = textureLod(tSlope, (u + uPatch[q].zw) / uAtlas, 0.0).rg; g += gp; built = clamp(length(gp) * 0.8, 0.0, 1.0); } } }
    vec3 Ng = normalize(vec3(-g.x, 1.0, -g.y));
    // exposed rock: steep ground, or bare crest, with snow caught on its ledges
    vec3 rk = det(2.0, vP.xz * 0.037 + vP.yy * 0.019), rk2 = det(4.0, vP.xz * 0.11 + vP.yy * vec2(0.07, -0.05)); float ledge = cr.r * 0.55 + sf.r * 0.16 + (rk.g - 0.45) * 1.3 + (rk2.g - 0.5) * 0.7 * smoothstep(1200.0, 100.0, dist); float rock = smoothstep(0.36, 0.5, m.a + ledge * 0.35 - smoothstep(0.55, 0.92, Ng.y) * 0.42 - uFresh * 0.5);
    // pressed snow
    vec4 D = vec4(0.0); vec2 gd = vec2(0.0); float thin = 0.0; if (dist < 40.0) { D = deformAt(p); float e = uDefPx * uDefS * 1.1; float h0 = dig(D), a = dig(deformAt(p + vec2(e, 0.0))), c = dig(deformAt(p + vec2(0.0, e))); gd = clamp(vec2(a - h0, c - h0) / e, -2.5, 2.5); thin = clamp(length(gd) * D.g * 8.0, 0.0, 1.0); }
    vec2 wu = (p - uDefWC) / uDefWS + 0.5; vec4 W = texture2D(tDefW, clamp(wu, 0.0, 1.0)) * step(abs(wu.x - 0.5), 0.495) * step(abs(wu.y - 0.5), 0.495); float mixW = smoothstep(18.0, 30.0, dist); if (dist > 18.0) { float px = 480.0 / 2048.0; vec2 q = vec2(px / 480.0, 0.0); vec2 gw = vec2(W.r - texture2D(tDefW, wu + q.xy).r, W.r - texture2D(tDefW, wu + q.yx).r) / px; gd = mix(gd, clamp(gw, -1.2, 1.2) * smoothstep(260.0, 120.0, dist), mixW); D = mix(D, W, mixW); }
    float press = clamp(D.a, 0.0, 1.0), churn = clamp(D.b, 0.0, 1.0); g += gd;
    // surface grain
    float near = smoothstep(60.0, 4.0, dist), mid = smoothstep(500.0, 40.0, dist); vec2 mn = nrm(0.0, p * 0.55) * 0.16 * near + (nrm(1.0, p * 0.043 + 0.3) * 0.26 * mid + nrm(1.0, p * 0.0091) * 0.2 * smoothstep(2500.0, 200.0, dist)) * (1.0 - groomed) + nrm(0.0, p * 2.3 + 0.2) * (0.1 + 0.5 * churn) * near;
    float band = 0.0; float cord = groomed * (1.0 - press) * (1.0 - built) * (1.0 - smoothstep(0.05, 0.22, uFresh)); if (cord > 0.01 && dist < 700.0) {
      // smooth (cubic) lookup: groomer ridges are 8.5 cm apart, so any kink in the lane field would show as a warped fingerprint
      vec2 lu = (p + 4096.0) / 8.0; ivec2 li = ivec2(floor(lu)); vec2 f = fract(lu), f2 = f * f, f3 = f2 * f; mat4 W; W[0].xy = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0; W[1].xy = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0; W[2].xy = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0; W[3].xy = f3 / 6.0;
      W[0].zw = -0.5 * (1.0 - f) * (1.0 - f); W[1].zw = 1.5 * f2 - 2.0 * f; W[2].zw = 0.5 + f - 1.5 * f2; W[3].zw = 0.5 * f2; float lane = 0.0; vec2 pd = vec2(0.0); for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) { float q = texelFetch(tLat, li + ivec2(i - 1, j - 1), 0).r; lane += q * W[i].x * W[j].y; pd += q * vec2(W[i].z * W[j].y, W[i].x * W[j].w); } pd /= 8.0;
      float ok = smoothstep(0.35, 0.1, abs(length(pd) - 1.0)), w = length(vec2(dot(pd, dFdx(p)), dot(pd, dFdy(p)))) / 0.085, fine = smoothstep(0.42, 0.1, w); mn *= 1.0 - 0.6 * cord * near; mn += pd * cos(lane / 0.085 * 6.2831853) * 0.55 * cord * fine * ok;
      float sw = 0.05 + w * 0.085, seam = exp(-pow((fract(lane / 5.2) - 0.5) * 5.2 / sw, 2.0)) * (0.05 / sw) * mid; mn += pd * seam * 0.7 * cord * ok;
      // the groomer went up one strip and down the next, so the ridges lean opposite ways and the piste wears light and dark stripes
      float strip = lane / 10.4, tri = abs(fract(strip) - 0.5) * 2.0 - 0.5, aa = max(0.02, w * 0.085 / 5.2); band = clamp(tri / aa, -1.0, 1.0) * cord * ok * smoothstep(700.0, 420.0, dist) * (1.0 - smoothstep(0.4, 1.0, aa)); vec2 al = vec2(-pd.y, pd.x); mn += al * (dot(al, g) < 0.0 ? -1.0 : 1.0) * band * 0.045; }
    mn *= 1.0 - 0.75 * ice * (1.0 - churn); vec3 N = normalize(vec3(-g.x - mn.x, 1.0, -g.y - mn.y));

    // light
    float vis = inside ? texture2D(tShade, (p + 4096.0) / 8192.0).r : 1.0;
    #if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
      vis *= getSunShadow(sunShadowMap[0], sunLightShadows[0], 0);
    #endif
    vec3 L = uSunDir, H = normalize(L + V); float ndl = dot(N, L), ndv = max(dot(N, V), 0.02); vec3 sky = mix(uBounce, uAmb, N.y * 0.5 + 0.5);
    float shut = clamp(D.r * 1.6, 0.0, 0.75) * near; ao *= 1.0 - shut * 0.6; float forest = inside ? nb.w : 0.0; ao *= 1.0 - 0.35 * forest;
    // snow: light enters, wanders and leaves nearby. Red dies first, so shade and trenches go blue and lit edges glow.
    vec3 wrap = vec3(0.26, 0.3, 0.36); vec3 dif = clamp((ndl + wrap) / ((1.0 + wrap) * (1.0 + wrap)), 0.0, 1.0); vec3 alb = mix(vec3(0.93, 0.945, 0.96), vec3(0.86, 0.875, 0.89), uWarm * 0.7 * (1.0 - smoothstep(0.5, 1.5, depth) * 0.4)); alb = mix(alb, alb * vec3(0.9, 0.95, 1.0), press * 0.35); alb *= 1.0 + band * vec3(0.05, 0.042, 0.03); alb = mix(alb, vec3(0.62, 0.74, 0.84), ice * (0.45 + 0.35 * sf.r) * (1.0 - churn * 0.6));
    vec3 c = alb * (uSunCol * dif * vis * 0.318 * 3.1416 * 0.32 + sky * ao * mix(vec3(1.0), vec3(0.78, 0.92, 1.12), clamp(shut + 0.25 * (1.0 - vis), 0.0, 1.0)));
    float back = pow(clamp(dot(V, -L), 0.0, 1.0), 3.0); c += uSunCol * vec3(0.42, 0.72, 1.0) * (0.1 * back + 0.05) * (thin + clamp(D.g * 4.0, 0.0, 1.0) * 0.7) * vis * near; c += uSunCol * vis * vec3(0.8, 0.9, 1.0) * 0.045 * pow(1.0 - ndv, 3.0) * (0.3 + back);
    // sheen of packed crystals, slick on ice and wet snow
    float ro = mix(mix(0.62, 0.42, groomed * (1.0 - press) * 0.6 + press * 0.5), mix(0.16, 0.24, churn), ice); ro = mix(ro, 0.34, uWarm * 0.6 * (1.0 - depth * 0.2)); float a2 = ro * ro; a2 *= a2; float ndh = max(dot(N, H), 0.0), dn = ndh * ndh * (a2 - 1.0) + 1.0, F = 0.02 + 0.98 * pow(1.0 - max(dot(V, H), 0.0), 5.0); float sp = a2 / (3.1416 * dn * dn) * F * 0.25 / max(0.12, ndv * 0.6 + 0.2) * max(ndl, 0.0); c += uSunCol * vis * min(sp, 6.0) * (1.0 - 0.3 * churn);
    vec3 R = reflect(-V, N); R.y = abs(R.y); float fr = 0.02 + 0.98 * pow(1.0 - ndv, 5.0); c += texture2D(tSky, skyUv(R)).rgb * fr * mix(0.12, 0.85, max(ice * (1.0 - churn), uWarm * 0.35)) * ao;
    if (dist < 130.0 && uSunCol.g > 0.02) { float gl = glint(p + N.xz * 0.02, H, dist) * (1.0 - ice * 0.6) * (0.5 + 0.8 * (1.0 - press)) * smoothstep(130.0, 60.0, dist); c += uSunCol * vis * gl * 2.0; }
    // rock, side-projected so cliffs keep their grain
    if (rock > 0.003) {
      vec3 bl = pow(abs(Ng), vec3(5.0)); bl /= bl.x + bl.y + bl.z; float s = 0.09, s2 = 0.013; vec3 rc = col(4.0, vP.zy * s) * bl.x + col(2.0, vP.xz * s) * bl.y + col(4.0, vP.xy * s) * bl.z; vec3 rf = col(2.0, vP.zy * s2) * bl.x + col(2.0, vP.xz * s2) * bl.y + col(2.0, vP.xy * s2) * bl.z; float gy = lum(rc); rc = mix(vec3(gy), rc, 0.35) * vec3(0.93, 0.96, 1.0) * (0.22 + 3.2 * lum(rf));
      vec2 na = nrm(5.0, vP.zy * s) * bl.x + nrm(5.0, vP.xy * s) * bl.z, nb2 = nrm(3.0, vP.xz * s) * bl.y; if (dist < 90.0) { float k = smoothstep(90.0, 25.0, dist); na += (nrm(5.0, vP.zy * 0.41) * bl.x + nrm(5.0, vP.xy * 0.41) * bl.z) * k; rc *= mix(1.0, 0.55 + 3.0 * lum(col(2.0, vP.xz * 0.5 + vP.yy * 0.37)), k * 0.6); }
      vec2 nl = (nrm(5.0, vP.zy * 0.021) * bl.x + nrm(3.0, vP.xz * 0.021) * bl.y + nrm(5.0, vP.xy * 0.021) * bl.z) * smoothstep(3000.0, 300.0, dist); vec3 Nr = normalize(Ng + vec3(bl.z * (na.x + nl.x) + nb2.x, (na.y + nl.y) * 0.9, bl.x * (na.x + nl.x) + nb2.y) * 0.95);
      float strata = sin(vP.y * 0.21 + rf.r * 30.0 + cr.r * 5.0 + sf.r * 3.0) * 0.5 + 0.5; rc *= 0.86 + 0.24 * strata; float dust = smoothstep(0.62, 0.86, Nr.y + (gy - 0.12) * 0.9 + uFresh * 0.4) * 0.85; rc = mix(rc * 0.62, vec3(0.86, 0.88, 0.91), dust);
      vec3 rl = rc * (uSunCol * max(dot(Nr, L), 0.0) * vis * 0.318 + mix(uBounce, uAmb, Nr.y * 0.5 + 0.5) * ao); c = mix(c, rl, smoothstep(0.0, 0.7, rock)); }
    // far woods: single trees melt into a dark mottled coat
    { float wood = inside ? forest : smoothstep(1320.0, 780.0, vP.y + 900.0 * (det(1.0, p * 0.00031 + 0.13).b - 0.5) + 500.0 * (det(0.0, p.yx * 0.00083).b - 0.5)) * smoothstep(0.8, 0.5, m.a) * smoothstep(0.36, 0.56, det(1.0, p.yx * 0.00047 + 0.61).b + 0.3 * smoothstep(200.0, 620.0, vP.y)); float k = wood * smoothstep(${WOOD0.toFixed(1)}, ${WOOD1.toFixed(1)}, dist); if (k > 0.01) { float fa = smoothstep(1800.0, 6000.0, dist), t = mix(det(1.0, p * 0.021).b * 0.6 + det(0.0, p * 0.087).b * 0.6, det(1.0, p * 0.0043 + 0.37).b * 0.5 + det(0.0, p.yx * 0.0017).b * 0.4 + det(1.0, vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) * 0.0113).b * 0.3, fa) + sf.r * 0.12; k *= smoothstep(0.98 - wood * 0.75 - fa * 0.12, 1.12 - wood * 0.62 + fa * 0.12, t + 0.25); vec3 g0 = vec3(0.016, 0.026, 0.02) * (0.6 + t); c = mix(c, g0 * (uSunCol * (0.15 + 0.85 * max(ndl, 0.0)) * vis * 0.318 + sky * 0.8) + sky * 0.03 * uFresh, k * mix(0.93, 0.74, fa)); } }
    // cleared road through the village
    float rd = smoothstep(0.35, -0.35, abs(p.y - uRoad.y) - uRoad.w) * step(abs(p.x - uRoad.x), uRoad.z) * (1.0 - smoothstep(0.02, 0.1, uFresh)); if (rd > 0.01) { vec3 as = col(6.0, p * 0.23); float sn = smoothstep(0.42, 0.62, det(1.0, p * 0.09).b + 0.28 * abs(sin(p.y * 1.4))); vec3 ar = as * 0.7 * (uSunCol * max(L.y, 0.0) * vis * 0.318 + uAmb * ao); c = mix(c, ar, rd * (1.0 - sn * 0.75)); }
    c += mix(alb, vec3(0.1), rock) * lampLight(vP, N) * ao;
    // spindrift: loose snow streaming over the ground in a wind
    if (uStorm > 0.25 && dist < 220.0) { vec2 wd = normalize(uWind.xz + 1e-3), q = vec2(dot(p, wd), dot(p, vec2(-wd.y, wd.x))); float sp1 = length(uWind.xz) * 0.9 + 3.0, a1 = det(0.0, vec2(q.x * 0.018 - uTime * sp1 * 0.018, q.y * 0.11 + 0.05 * sin(q.x * 0.21 + uTime * 0.7))).b, b1 = det(1.0, vec2(q.x * 0.05 - uTime * sp1 * 0.06, q.y * 0.23)).b; float df = smoothstep(0.42, 0.8, a1 * 0.65 + b1 * 0.45) * smoothstep(0.25, 0.8, uStorm) * smoothstep(220.0, 60.0, dist); c = mix(c, uAmb * 1.25 + uSunCol * vis * 0.2, df * 0.6); }
    gl_FragColor = vec4(max(c, 0.0), 1.0);
  }`

export class TerrainMesh {
  constructor(ground, deform, shared, q) {
    this.ground = ground; this.r0 = q.lod; const n = Q + 1, pos = new Float32Array(n * n * 3), idx = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pos.set([i, 0, j], (i + j * n) * 3); for (let j = 0; j < Q; j++) for (let i = 0; i < Q; i++) { const a = i + j * n, b = a + 1, c = a + n, d = c + 1; if ((i + j) & 1) idx.push(a, c, b, b, c, d); else idx.push(a, c, d, a, d, b) }
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); this.inst = new Float32Array(MAXN * 4); this.attr = new THREE.InstancedBufferAttribute(this.inst, 4); this.attr.usage = THREE.DynamicDrawUsage; g.setAttribute('node', this.attr); this.geo = g
    this.u = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.lights), ...ground.u, ...deform.u, ...shared, uEye: { value: new THREE.Vector4() }, uR0: { value: q.lod } }
    const vert = (depth) => `
      attribute vec4 node; uniform vec4 uEye; uniform float uR0; varying vec3 vP; varying float vView; ${GROUND} ${DEFORM}
      ${depth ? '' : '#include <common>\n#include <shadowmap_pars_vertex>'}
      void main(){ float sp = node.z / ${Q}.0; vec2 q = position.xz, p = node.xy + q * sp; float d = length(vec3(p - uEye.xz, uEye.w)), r = uR0 * node.z / ${LEAF.toFixed(1)}, k = clamp((d - r * 0.62) / (r * 0.34), 0.0, 1.0); q -= fract(q * 0.5) * 2.0 * k; p = node.xy + q * sp;
        float y = groundHeight(p, sp * (1.0 + k)); if (d < 40.0) y += dig(deformAt(p)) * smoothstep(38.0, 24.0, d); vP = vec3(p.x, y, p.y); vec4 mvPosition = viewMatrix * vec4(vP, 1.0); vView = -mvPosition.z; gl_Position = projectionMatrix * mvPosition;
        ${depth ? '' : `#if defined(USE_SHADOWMAP) && NUM_SUN_LIGHT_SHADOWS > 0
          vSunShadowWorldPosition = vec4(vP, -mvPosition.z); vSunShadowWorldNormal = vec3(0.0, 1.0, 0.0);
        #endif`}
      }`
    this.mat = new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: vert(false), fragmentShader: FRAG, lights: true })
    this.mesh = new THREE.Mesh(g, this.mat); this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 50; this.fr = new THREE.Frustum(); this.m4 = new THREE.Matrix4(); this.box = new THREE.Box3()
    // drifts, lips and trenches near the rider throw their own shadows through a small separate grid
    if (q.selfShadow) { const G = 112, S = 44, pg = new THREE.PlaneGeometry(S, S, G, G); pg.rotateX(-Math.PI / 2); const dm = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: this.u, vertexShader: `uniform vec4 uEye; ${GROUND} ${DEFORM} void main(){ vec2 p = position.xz + floor(uEye.xz / ${(S / G).toFixed(5)}) * ${(S / G).toFixed(5)}; float y = groundHeight(p, 0.4) + dig(deformAt(p)) - 0.05; gl_Position = projectionMatrix * viewMatrix * vec4(p.x, y, p.y, 1.0); }`, fragmentShader: 'void main(){ gl_FragColor = vec4(1.0); }' }); const s = new THREE.Mesh(pg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })); s.customDepthMaterial = dm; s.castShadow = true; s.frustumCulled = false; s.renderOrder = -10; this.caster = s }
  }
  update(cam) {
    const e = this.u.uEye.value, x = cam.position.x, z = cam.position.z, T = this.ground.world.terrain, gy = Math.abs(x) < 4000 && Math.abs(z) < 4000 ? T.base(x, z) : cam.position.y - 200, agl = Math.max(0, cam.position.y - gy - 4) * 0.8; e.set(x, cam.position.y, z, agl)
    this.m4.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); this.fr.setFromProjectionMatrix(this.m4, cam.coordinateSystem, cam.reversedDepth); let n = 0; const A = this.inst, mm = this.ground.mm, r0 = this.r0, box = this.box, fr = this.fr
    const visit = (nx, nz, size, lv) => {
      const k = Math.min(10, Math.max(0, lv - 4)), M = mm[k], cell = 32 * 2 ** k, i = Math.min(M.n - 1, Math.max(0, Math.floor((nx + 16384) / cell))), j = Math.min(M.n - 1, Math.max(0, Math.floor((nz + 16384) / cell))), q = i + j * M.n; box.min.set(nx, M.lo[q], nz); box.max.set(nx + size, M.hi[q], nz + size); if (!fr.intersectsBox(box)) return
      const dx = Math.max(nx - x, 0, x - nx - size), dz = Math.max(nz - z, 0, z - nz - size), d = Math.sqrt(dx * dx + dz * dz + agl * agl)
      if (lv === 0 || d > r0 * 2 ** (lv - 1)) { if (n < MAXN) { A[n * 4] = nx; A[n * 4 + 1] = nz; A[n * 4 + 2] = size; A[n * 4 + 3] = lv; n++ } return }
      const h = size / 2, a = x < nx + h ? 0 : h, b = z < nz + h ? 0 : h; visit(nx + a, nz + b, h, lv - 1); visit(nx + h - a, nz + b, h, lv - 1); visit(nx + a, nz + h - b, h, lv - 1); visit(nx + h - a, nz + h - b, h, lv - 1) // nearest first, so hidden ground is never shaded
    }
    visit(-ROOT / 2, -ROOT / 2, ROOT, LEVELS - 1); this.geo.instanceCount = n; this.attr.clearUpdateRanges(); this.attr.addUpdateRange(0, n * 4); this.attr.needsUpdate = true; this.nodes = n
  }
}
