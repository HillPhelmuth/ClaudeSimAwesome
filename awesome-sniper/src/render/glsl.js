// Shader code that every material shares: ground height, one light model, shadows, wind and lamps.
import { CRAG, SOFT } from '../sim/terrain.js'
import { GUST } from '../sim/wind.js'
const f = (v) => v.toFixed(6)
export const PASS_V = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'
export const NOISE = `
  float h21(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  vec4 h42(vec2 p){ vec4 q = fract(vec4(p.xyxy) * vec4(0.1031, 0.1030, 0.0973, 0.1099)); q += dot(q, q.wzxy + 33.33); return fract((q.xxyz + q.yzzw) * q.zywx); }
  float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
  float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1,0)), f.x), mix(h21(i + vec2(0,1)), h21(i + 1.0), f.x), f.y); }`
const NORMMAP = `
#ifndef HAS_NORM
#define HAS_NORM
  uniform sampler2D tNorm;
#endif
`
export const SKY_LOOKUP = `
  vec2 skyUv(vec3 d){ float e = asin(clamp(d.y, -1.0, 1.0)) / 1.5707963; return vec2(atan(d.x, d.z) / 6.2831853 + 0.5, 0.5 + 0.5 * sign(e) * sqrt(abs(e))); }`
export const GROUND = `${NORMMAP}
  uniform highp sampler2D tH, tFar; uniform sampler2D tMat, tSoft, tCrag;
  float bspline(highp sampler2D t, vec2 u){
    vec2 i = floor(u), f = u - i, f2 = f * f, f3 = f2 * f, a0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, a1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, a2 = (1.0 + 3.0 * f + 3.0 * f2 - 3.0 * f3) / 6.0, a3 = f3 / 6.0; ivec2 k = ivec2(i);
    #define T(a, b) texelFetch(t, k + ivec2(a, b), 0).r
    return a0.y * (a0.x * T(-1,-1) + a1.x * T(0,-1) + a2.x * T(1,-1) + a3.x * T(2,-1)) + a1.y * (a0.x * T(-1,0) + a1.x * T(0,0) + a2.x * T(1,0) + a3.x * T(2,0)) + a2.y * (a0.x * T(-1,1) + a1.x * T(0,1) + a2.x * T(1,1) + a3.x * T(2,1)) + a3.y * (a0.x * T(-1,2) + a1.x * T(0,2) + a2.x * T(1,2) + a3.x * T(2,2));
    #undef T
  }
  // the same curve from four filtered reads, for things too many to pay sixteen
  float quick(vec2 u){ vec2 i = floor(u), f = u - i, f2 = f * f, f3 = f2 * f, a0 = (1.0 - 3.0 * f + 3.0 * f2 - f3) / 6.0, a1 = (4.0 - 6.0 * f2 + 3.0 * f3) / 6.0, a3 = f3 / 6.0, a2 = 1.0 - a0 - a1 - a3, g0 = a0 + a1, g1 = a2 + a3, h0 = (i - 0.5 + a1 / g0) / 2048.0, h1 = (i + 1.5 + a3 / g1) / 2048.0;
    return g0.y * (g0.x * textureLod(tH, vec2(h0.x, h0.y), 0.0).r + g1.x * textureLod(tH, vec2(h1.x, h0.y), 0.0).r) + g1.y * (g0.x * textureLod(tH, vec2(h0.x, h1.y), 0.0).r + g1.x * textureLod(tH, vec2(h1.x, h1.y), 0.0).r); }
  vec2 matUv(vec2 p){ return ((p + 2048.0) / 2.0 + 0.5) / 2048.0; }
  bool onMap(vec2 p){ return max(abs(p.x), abs(p.y)) < 2036.0; }
  float baseHeight(vec2 p){ float m = max(abs(p.x), abs(p.y)), w = smoothstep(1950.0, 2030.0, m), h = 0.0; if (w < 1.0) h = quick(clamp((p + 2048.0) / 2.0, 1.0, 2045.99)); if (w > 0.0) h = mix(h, bspline(tFar, clamp(p / 64.0 + 256.0, 1.0, 509.99)), w); return h; }
  float relief(vec2 p, float spacing, vec4 m){ float h = textureLod(tSoft, p / ${f(SOFT.period)} + ${f(0.5 / SOFT.n)}, log2(max(spacing, 0.125) / 0.125)).r * ${f(SOFT.amp)} * (1.0 - 0.88 * m.a); if (m.b > 0.004) h += textureLod(tCrag, p / ${f(CRAG.period)} + ${f(0.5 / CRAG.n)}, log2(max(spacing, 0.375) / 0.375)).r * ${f(CRAG.amp)} * m.b; return h; }
  float groundHeight(vec2 p, float spacing){ vec4 m = onMap(p) ? textureLod(tMat, matUv(p), 0.0) : vec4(0.0, 0.0, 0.25, 0.0); float h = baseHeight(p) + relief(p, spacing, m), o = smoothstep(2050.0, 3000.0, max(abs(p.x), abs(p.y))); if (o > 0.0) h += o * smoothstep(900.0, 1500.0, h) * (textureLod(tCrag, p / 2600.0, max(0.0, log2(spacing / 10.0))).r * 150.0 + textureLod(tCrag, p / 730.0 + 0.3, max(0.0, log2(spacing / 2.9))).r * 42.0); return h; }`
export const LIGHT = `${NORMMAP}
  uniform vec3 uSunDir, uSunCol, uAmb, uBounce, uCamPos; uniform float uTime, uWetness, uLod; uniform sampler2D tShade, tSky; uniform highp sampler2DShadow tShA, tShB; uniform mat4 uShA, uShB; uniform vec4 uShK; /* texel sizes, bias, on */
  uniform vec4 uLamp[8]; uniform vec3 uLampC[8], uLampD[8]; uniform float uLampN; uniform float uFlash;
  ${SKY_LOOKUP}
  // how much sky reaches a height h above the ground here: little under the crowns, all of it at their tops
  float skyOpen(vec2 p, float h){ if (max(abs(p.x), abs(p.y)) > 2036.0) return 1.0; return mix(textureLod(tNorm, ((p + 2048.0) / 2.0 + 0.5) / 2048.0, 0.0).z, 1.0, smoothstep(2.0, 17.0, h)); }
  // x: sun past the mountains, y: sun through the trees
  vec2 farShade(vec3 p, float up){ vec2 q = p.xz - uSunDir.xz * min(up / max(uSunDir.y, 0.08), 60.0); if (max(abs(q.x), abs(q.y)) > 2040.0) return vec2(1.0); return textureLod(tShade, (q + 2048.0) / 4096.0, 0.0).rg; }
  float pcf(highp sampler2DShadow t, vec3 c, float r){ float a = ign(gl_FragCoord.xy) * 6.2831853; vec2 d = vec2(cos(a), sin(a)) * r, e = vec2(-d.y, d.x); float s = texture(t, c); s += texture(t, vec3(c.xy + d, c.z)) + texture(t, vec3(c.xy - d, c.z)) + texture(t, vec3(c.xy + e * 0.6, c.z)) + texture(t, vec3(c.xy - e * 0.6, c.z)); return s * 0.2; }
  // real shadow where the shadow pictures reach, the coarse map beyond them. h is the height above the ground
  float sunVis(vec3 p, vec3 n, float h){
    vec2 fs = farShade(p, h); float far = fs.x * fs.y; if (uShK.w < 0.5 || fs.x < 0.01) return far; float g = max(dot(n, uSunDir), 0.0), off = 1.0 - 0.6 * g;
    vec3 a = (uShA * vec4(p + n * uShK.x * 2.2 * off, 1.0)).xyz; vec2 ea = abs(a.xy - 0.5); float ka = smoothstep(0.5, 0.44, max(ea.x, ea.y)); float v = 1.0, kb = 0.0;
    if (ka < 1.0) { vec3 b = (uShB * vec4(p + n * uShK.y * 2.0 * off, 1.0)).xyz; vec2 eb = abs(b.xy - 0.5); kb = smoothstep(0.5, 0.42, max(eb.x, eb.y)); float vb = kb > 0.0 ? pcf(tShB, vec3(b.xy, b.z + uShK.z), uShK.x * 0.0 + 0.0011) : 1.0; v = mix(far / max(fs.x, 1e-3), vb, kb); }
    if (ka > 0.0) v = mix(v, pcf(tShA, vec3(a.xy, a.z + uShK.z), 0.0013), ka); return v * fs.x; }
  vec3 lamps(vec3 p, vec3 n){ vec3 s = vec3(0.0); for (int i = 0; i < 8; i++) { if (float(i) >= uLampN) break; vec3 d = uLamp[i].xyz - p; float r2 = dot(d, d), R = uLamp[i].w, k = clamp(1.0 - r2 / (R * R), 0.0, 1.0); if (k <= 0.0) continue; d /= sqrt(r2); float c = dot(uLampD[i], uLampD[i]) > 0.1 ? smoothstep(0.86, 0.97, dot(-d, uLampD[i])) : 1.0; s += uLampC[i] * (c * k * k * clamp(dot(n, d) * 0.8 + 0.2, 0.0, 1.0) / (0.4 + r2)); } return s; }
  vec3 skyLight(vec3 n){ return mix(uBounce, uAmb, n.y * 0.5 + 0.5) + vec3(0.9, 0.95, 1.1) * uFlash * (0.4 + 0.6 * max(n.y, 0.0)); }
  // sun, sky, lamps and a soft highlight for a rough surface. thin: light that comes through leaves
  vec3 lightUp(vec3 p, vec3 alb, vec3 N, vec3 V, float ro, float ao, float vis, float thin){
    vec3 L = uSunDir; float nl = dot(N, L), wrap = thin * 0.35, d = clamp((nl + wrap) / ((1.0 + wrap) * (1.0 + wrap)), 0.0, 1.0), back = clamp(-nl * 0.6 + 0.4, 0.0, 1.0) * pow(clamp(dot(V, -L), 0.0, 1.0), 2.0);
    vec3 c = alb * (uSunCol * 0.318 * vis * d + skyLight(N) * ao + lamps(p, N)); c += alb * vec3(1.15, 1.1, 0.45) * uSunCol * 0.318 * vis * thin * (0.35 * clamp(-nl, 0.0, 1.0) + 1.1 * back);
    vec3 H = normalize(L + V); float a2 = ro * ro; a2 *= a2; float nh = max(dot(N, H), 0.0), q = nh * nh * (a2 - 1.0) + 1.0, F = 0.04 + 0.96 * pow(1.0 - max(dot(V, H), 0.0), 5.0), nv = max(dot(N, V), 0.05); c += uSunCol * vis * min(a2 / (3.1416 * q * q) * F * 0.25 / max(0.12, nv * 0.6 + 0.2), 8.0) * max(nl, 0.0);
    vec3 R = reflect(-V, N); R.y = abs(R.y); c += textureLod(tSky, skyUv(R), 0.0).rgb * (0.04 + 0.96 * pow(1.0 - nv, 5.0)) * pow(1.0 - ro, 2.0) * ao * (1.0 - 0.85 * thin); return c; }`
export const SWAY = `
  uniform float uTime; uniform sampler2D tGust; uniform vec4 uWind; /* direction xz, speed, gustiness */ uniform vec2 uCarry; uniform vec4 uPress[6];
  float gustAt(vec2 p){ return textureLod(tGust, (p - uCarry) / ${f(GUST.period)} + ${f(0.5 / GUST.n)}, 0.0).r; }
  // bend of a stalk or branch: k is how far up it is, w its own weakness
  vec3 sway(vec3 foot, float k, float w, float seed){ float g = gustAt(foot.xz), s = uWind.z * (1.0 + uWind.w * 1.7 * g), t = uTime * (1.4 + 0.12 * s) + seed * 6.28; float push = min(s * s * 0.0035 + s * 0.012, 0.75), f = (0.35 + 0.65 * uWind.w) * min(s * 0.022, 0.28); vec2 d = uWind.xy, e = vec2(-d.y, d.x); vec2 o = d * (push + f * sin(t * 1.7 + foot.x * 0.4 + foot.z * 0.3)) + e * f * 0.7 * sin(t * 2.3 + foot.z * 0.7); return vec3(o.x, -0.35 * dot(o, o), o.y) * k * w; }`
