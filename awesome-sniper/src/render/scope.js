// The view through the glass: reticle in the first focal plane, eye-box shadow, focus, parallax, mirage and the dark tube round it.
import * as THREE from 'three'
import { FILM, Frame, mat } from './post.js'
import { NOISE } from './glsl.js'

const SPAN = 12 // milliradians from the middle to the edge of the reticle picture
export function reticle(unit) {
  const N = 2048, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = c.height = N; const px = N / (SPAN * 2), M = unit === 'moa' ? 0.290888 : 1, X = (v) => N / 2 + v * M * px; g.fillStyle = '#fff'; g.strokeStyle = '#fff'
  const line = (x0, y0, x1, y1, w) => { g.lineWidth = w * px; g.beginPath(); g.moveTo(X(x0), X(y0)); g.lineTo(X(x1), X(y1)); g.stroke() }, text = (s, x, y, h) => { g.font = `600 ${h * px}px "Segoe UI", Arial, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, X(x), X(y)) }, dot = (x, y, r) => { g.beginPath(); g.arc(X(x), X(y), r * px, 0, 7); g.fill() }
  if (unit === 'moa') {
    dot(0, 0, 0.032); const t = 0.03; line(-40, 0, -1, 0, t); line(1, 0, 40, 0, t); line(0, -40, 0, -1, t); line(0, 1, 0, 40, t)
    for (let i = 1; i <= 38; i++) { const L = i % 10 === 0 ? 1.7 : i % 2 === 0 ? 0.9 : 0.45; for (const s of [-1, 1]) { line(s * i, -L / 2, s * i, L / 2, t); line(-L / 2, s * i, L / 2, s * i, t) } } for (let i = 10; i <= 30; i += 10) { text(i, i, -2.2, 0.46); text(i, -i, -2.2, 0.46); text(i, 2.4, i, 0.46) }
    for (let y = 4; y <= 36; y += 4) { const w = Math.min(4 + y * 0.42, 18); for (let x = 2; x <= w; x += 2) for (const s of [-1, 1]) dot(s * x, y, x % 4 === 0 ? 0.045 : 0.03) }
  } else if (unit === 'box') { for (const s of [-1, 1]) for (const u of [-1, 1]) { line(s * 3, u * 3, s * 3, u * 1.4, 0.14); line(s * 3, u * 3, s * 1.4, u * 3, 0.14) } dot(0, 0, 0.12)
  } else {
    dot(0, 0, 0.03); const t = 0.03; line(-11, 0, -0.2, 0, t); line(0.2, 0, 11, 0, t); line(0, -11, 0, -0.2, t); line(0, 0.2, 0, 11, t)
    for (let i = 1; i <= 50; i++) { const v = i * 0.2, one = i % 5 === 0, L = one ? 0.46 : 0.2; for (const s of [-1, 1]) { line(s * v, -L / 2, s * v, L / 2, t); line(-L / 2, s * v, L / 2, s * v, t) } } for (let i = 1; i <= 10; i++) for (const s of [-1, 1]) { line(s * (i - 0.5), -0.15, s * (i - 0.5), 0.15, t); line(-0.15, s * (i - 0.5), 0.15, s * (i - 0.5), t) }
    for (let i = 2; i <= 10; i += 2) { text(i, i, -0.52, 0.36); text(i, -i, -0.52, 0.36); text(i, 0.55, i - 0.0, 0.34); text(i, 0.55, -i, 0.34) }
    for (let y = 1; y <= 9; y++) { const w = Math.min(1 + y * 0.55, 5); for (let x = 0.5; x <= w + 0.01; x += 0.5) for (const s of [-1, 1]) { if (x === 0.5 && y % 2 === 0) continue; if (x % 1 === 0) { line(s * x - 0.09, y, s * x + 0.09, y, t); line(s * x, y - 0.09, s * x, y + 0.09, t) } else dot(s * x, y, 0.028) } }
  }
  const o = new THREE.CanvasTexture(c); o.flipY = false; o.generateMipmaps = true; o.minFilter = THREE.LinearMipmapLinearFilter; o.anisotropy = 4; return o
}
export class ScopeLens {
  constructor(engine) {
    const p = (this.p = engine.post), G = engine.G; this.e = engine; this.frame = new Frame(engine.r, engine.q.glass); this.side = { t: new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }) }; this.ret = {}
    // eye: where the pupil sits against the exit pupil, in exit-pupil widths. k: field, power, focus metres, lit reticle
    this.s = { eye: [0, 0], relief: 0, shift: [0, 0], roll: 0, lit: 0, mirage: [0, 0, 0], focus: 300, fov: 0.0152, power: 25, radius: 0.47, objective: 0.056, wet: 0, unit: 'mil', side: 1, night: 0, tilt: 0 }
    this.m = mat({ ...p.nf, tC: null, tP: this.side.t.texture, tB: p.ups[0].texture, tR: null, uExp: 1, uAspect: 1.78, uTime: G.uTime, uPx: new THREE.Vector2(), uK: new THREE.Vector4(), uE: new THREE.Vector4(), uS: new THREE.Vector4(), uM: new THREE.Vector4(), uO: new THREE.Vector4(), uV: new THREE.Vector4(), uPost: 1 }, `
      varying vec2 vUv; uniform sampler2D tC, tP, tB, tR; uniform float uExp, uAspect, uTime; uniform vec2 uPx; uniform float uPost; uniform vec4 uK, uE, uS, uM, uO, uV; ${NOISE} ${FILM}
      // k: field, power, focus, objective. e: eye x, y, relief, radius. s: shift x, y, roll, lit. m: mirage strength, across, up, wet. o: fade, hurt, flash, dark
      vec4 look(vec2 q){ return texture2D(tC, q * 0.5 + 0.5); }
      void main(){
        vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) - uS.xy; vec2 q = p / uE.w; float r = length(q), aa = fwidth(r); vec3 c;
        vec3 side = texture2D(tP, vUv).rgb * uExp; float a0 = ign(gl_FragCoord.xy) * 6.28;
        if (r < 1.0) {
          vec2 u = q * (1.0 + 0.012 * r * r), seen = u; float z0 = look(u).a, far = 1.0 / clamp(z0, 2.0, 5000.0), foc = 1.0 / uK.z, soft = uK.w * 3.0; /* a real lens blurs about a third of this: too little to notice on a screen */
          // mirage: warm air drifting across at the distance the glass is focused on
          if (uM.x > 0.0) { float hz = smoothstep(0.0, 0.0045, 1.0 / 90.0 - far) * uM.x; vec2 w = u * uK.x * 0.5 * 1000.0; vec2 f1 = vec2(w.x * 0.9 - uM.y * uTime, w.y * 2.6 - uM.z * uTime), f2 = vec2(w.x * 2.1 - uM.y * 1.9 * uTime, w.y * 5.2 - uM.z * 2.2 * uTime + 7.0); float n1 = vn(f1) - 0.5, n2 = vn(f2) - 0.5; vec2 d = vec2((vn(f1.yx + 3.7) - 0.5) * 0.45 + n2 * 0.25, n1 + n2 * 0.6); u += d * hz * 0.00011 / uK.x * 2.0; }
          float defocus = soft * abs(far - foc) * 0.5 / (uK.x * 0.5) + uE.z * 0.004; for (int i = 0; i < 8; i++) { float a = a0 + float(i) * 2.39996, k = 0.15 * sqrt((float(i) + 0.5) / 8.0); float zb = look(u + vec2(cos(a), sin(a)) * k).a, db = soft * (1.0 / clamp(zb, 2.0, 5000.0) - foc) / uK.x; if (db > k) defocus = max(defocus, min(db, 0.16)); } vec3 s = vec3(0.0); float ca = 0.0013 * r * r; if (defocus > 0.0016) { float w = 0.0; for (int i = 0; i < 16; i++) { float a = a0 + float(i) * 2.39996, k = sqrt((float(i) + 0.5) / 16.0); vec4 t = look(u + vec2(cos(a), sin(a)) * k * min(defocus, 0.16)); float dt = soft * abs(1.0 / clamp(t.a, 2.0, 5000.0) - foc) / uK.x, ok = smoothstep(k * defocus * 0.55, k * defocus * 0.9 + 0.0005, dt + 0.0006); s += t.rgb * ok; w += ok; } c = w > 0.5 ? s / w : look(u).rgb; } else { c = vec3(look(u * (1.0 + ca)).r, look(u).g, look(u * (1.0 - ca)).b); vec3 b = (look(u + vec2(uPx.x * 2.0, 0.0)).rgb + look(u - vec2(uPx.x * 2.0, 0.0)).rgb + look(u + vec2(0.0, uPx.x * 2.0)).rgb + look(u - vec2(0.0, uPx.x * 2.0)).rgb) * 0.25; c = clamp(c + (c - b) * 0.4, min(c, b) * 0.9, max(c, b) * 1.1 + 0.001); }
          c += texture2D(tB, u * 0.5 + 0.5).rgb * 0.05; c *= vec3(0.97, 1.0, 0.965) * uExp;
          // reticle etched in the first focal plane: it lives in the picture's own angles, moved a hair by parallax
          vec2 m = (seen * uK.x * 500.0 + uE.xy * uK.w * 1000.0 * (foc - far) * 0.5); float roll = uS.z; m = mat2(cos(roll), sin(roll), -sin(roll), cos(roll)) * m; vec2 ru = vec2(m.x, -m.y) / ${(SPAN * 2).toFixed(1)} + 0.5; float ink = max(ru.x, ru.y) < 1.0 && min(ru.x, ru.y) > 0.0 ? texture2D(tR, ru, -0.6).a : 0.0; vec2 am = abs(m); float fw = fwidth(m.x) * 0.8, post = max(smoothstep(fw, -fw, am.y - 0.17) * step(10.5, am.x), smoothstep(fw, -fw, am.x - 0.17) * step(10.5, am.y)); ink = max(ink, post * uPost); vec3 inkc = mix(vec3(0.0), vec3(1.6, 0.06, 0.03), uS.w * step(max(am.x, am.y), 6.0)); c = mix(c, inkc, clamp(ink * 1.15, 0.0, 1.0) * 0.96);
          // eye-box: move the head and a dark crescent slides in from the other side, sooner at high power
          vec2 e = uE.xy; float grip = 1.0 + 0.9 * uE.z, sh = length(q * mix(0.55, 0.62, uE.z) * grip + e); float open = smoothstep(1.02, 0.7, sh); c *= open; c *= smoothstep(1.0, 0.985, r) * mix(1.0, 0.72, smoothstep(0.75, 1.0, r)); c += vec3(0.02, 0.024, 0.02) * smoothstep(0.9, 1.0, r) * open * uExp * 0.02; }
        else { c = side; }
        // the eyepiece itself, near and out of focus
        float ring = smoothstep(1.0 - 2.5 * aa, 1.0 - aa, r) * smoothstep(1.17, 1.105, r); if (ring > 0.0) { float a = atan(q.y, q.x); vec3 metal = vec3(0.012) + vec3(0.05, 0.053, 0.06) * smoothstep(1.03, 1.07, r) * (0.35 + 0.65 * smoothstep(-0.2, 1.0, sin(a))) * (0.7 + 0.3 * sin(a * 90.0) * smoothstep(1.06, 1.1, r)); metal *= min(dot(side, vec3(0.33)) * 4.0 + 0.15, 1.6); c = mix(c, metal, ring); }
        if (r > 1.105) c *= mix(0.0, 1.0, smoothstep(1.1, 1.6, r)) * 0.5; float r2 = dot(p, p) * 4.0; c *= 1.0 + uO.z * 2.0; float hv = smoothstep(0.35, 1.7, sqrt(r2)) * uO.y; c = mix(c, vec3(dot(c, vec3(0.33))) * vec3(0.75, 0.3, 0.26), hv * 0.75) * (1.0 - hv * 0.5); c *= 1.0 - uO.w * smoothstep(0.0, 1.4, sqrt(r2));
        gl_FragColor = vec4(grade(c, h21(vUv * 917.0 + fract(uTime) * 31.0)) * (1.0 - uO.x), 1.0); }`)
    this.m.uniforms.uWB = p.wb; this.blur = mat({ t: null, uPx: new THREE.Vector2() }, 'varying vec2 vUv; uniform sampler2D t; uniform vec2 uPx; void main(){ vec3 s = vec3(0.0); float w = 0.0; for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { float k = exp(-float(i * i + j * j) * 0.18); s += min(texture2D(t, vUv + vec2(float(i), float(j)) * uPx * 2.0).rgb, vec3(6.0)) * k; w += k; } gl_FragColor = vec4(s / w, 1.0); }'); this.sideKey = null
  }
  size(H) { const s = Math.round((this.s.radius * 2 * H * this.e.q.scope * this.p.scale) / 8) * 8; this.frame.size(Math.max(64, s), Math.max(64, s)); this.side.t.setSize(160, 90) }
  // what the other eye half sees: a small soft picture, taken from the last wide view
  soften(air) { const u = this.blur.uniforms; u.t.value = air.texture; u.uPx.value.set(1 / air.width, 1 / air.height).multiplyScalar(4); this.p.pass(this.blur, this.side.t) }
  finish(target = null) {
    const p = this.p, s = this.s, u = this.m.uniforms, f = this.frame, v = p.view; p.bloom(f); u.tC.value = f.air.texture; u.tR.value = this.ret[s.unit] ??= reticle(s.unit); u.uPost.value = s.unit === 'box' || s.plain ? 0 : 1; u.uExp.value = p.exposure; u.uAspect.value = p.W / p.H; u.uPx.value.set(1 / f.w, 1 / p.H); u.uK.value.set(s.fov, s.power, s.focus, s.objective); u.uE.value.set(s.eye[0], s.eye[1], s.relief, s.radius); u.uS.value.set(s.shift[0], s.shift[1], s.roll, s.lit); u.uM.value.set(s.mirage[0], s.mirage[1], s.mirage[2], s.wet); u.uO.value.set(v.fade, v.hurt, v.flash, v.dark); p.pass(this.m, target); p.r.setRenderTarget(null)
  }
}
