// Close-cropped hair as fur shells: thin copies of the scalp, each keeping only the strands that reach its height.
import * as THREE from 'three'

// Hairline height by depth, relative to the head joint: nape, behind the ear, above the ear, sideburn, temple, forehead.
const LINE = [[-0.12, -0.02], [-0.07, -0.012], [-0.03, 0.018], [0.0, 0.052], [0.02, 0.035], [0.036, 0.04], [0.046, 0.088], [0.07, 0.112], [0.1, 0.122], [0.14, 0.126]]
const line = (z) => { for (let i = 1; i < LINE.length; i++) if (z < LINE[i][0]) { const [a, b] = [LINE[i - 1], LINE[i]], t = Math.max(0, (z - a[0]) / (b[0] - a[0])); return a[1] + (b[1] - a[1]) * t } return LINE.at(-1)[1] }
export function hairMask(g, head) {
  const p = g.attributes.position, m = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - head[0], y = p.getY(i) - head[1], z = p.getZ(i) - head[2]
    const n = Math.sin(x * 160) * 0.0016 + Math.sin(z * 210 + 1) * 0.0014
    const ear = Math.abs(x) > 0.076 && y < 0.05 ? 0 : 1 // keep the ears clear
    m[i] = Math.min(1, Math.max(0, (y - line(z) + n + 0.005) / 0.026)) * ear
  }
  g.setAttribute('hair', new THREE.BufferAttribute(m, 1))
  // where a beard grows: jaw, chin and upper lip, fading into cheek and neck
  const s = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t) }, b = new Float32Array(p.count)
  for (let i = 0; i < p.count; i++) {
    const x = Math.abs(p.getX(i) - head[0]), y = p.getY(i) - head[1], z = p.getZ(i) - head[2], top = -0.012 + x * 0.55
    const lips = Math.exp(-((x / 0.027) ** 4)) * Math.exp(-(((y + 0.026) / 0.009) ** 4)) * s(0.05, 0.07, z)
    b[i] = s(top + 0.012, top - 0.01, y) * s(-0.105, -0.075, y) * s(0.01, 0.035, z) * (1 - lips)
  }
  g.setAttribute('beard', new THREE.BufferAttribute(b, 1))
}
export function buildHair(model, shells = 10, length = 0.0036) {
  const src = model.meshes.head.geometry, hair = src.attributes.hair, idx = src.index, keep = []
  for (let i = 0; i < idx.count; i += 3) { const t = [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)]; if (t.some((v) => hair.getX(v) > 0.02)) keep.push(...t) }
  const map = new Map(), order = []
  const loc = keep.map((v) => { if (!map.has(v)) { map.set(v, order.length); order.push(v) } return map.get(v) })
  const n = order.length, g = new THREE.BufferGeometry(), out = { position: [], normal: [], uv: [], hair: [], skinIndex: [], skinWeight: [], shell: [] }, index = []
  for (let s = 0; s < shells; s++) {
    for (const v of order) {
      for (const k of ['position', 'normal', 'uv', 'hair', 'skinIndex', 'skinWeight']) { const a = src.attributes[k]; for (let c = 0; c < a.itemSize; c++) out[k].push(a.getComponent(v, c)) }
      out.shell.push((s + 1) / shells)
    }
    for (const i of loc) index.push(i + s * n)
  }
  for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2], ['hair', 1], ['skinWeight', 4], ['shell', 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(out[k], size))
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(out.skinIndex, 4)); g.setIndex(index)
  const m = new THREE.MeshPhysicalMaterial({ color: model.look.hair, roughness: 0.82, specularIntensity: 0.22, envMapIntensity: 0.4, alphaToCoverage: true })
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float hair, shell; varying float vS, vH; varying vec2 vU;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvS = shell; vH = hair; vU = uv; transformed += normalize(normal + vec3(0.0, -0.35, -0.25) * shell) * shell * ${length.toFixed(4)} * (0.12 + 0.88 * hair * hair);`)
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vS, vH; varying vec2 vU; vec3 h3(vec2 p){ vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }')
      .replace('#include <map_fragment>', `vec2 q = vU * vec2(470.0, 610.0), c = floor(q); vec3 r = h3(c); float px = max(length(dFdx(q)), length(dFdy(q)));
        float d = length(fract(q) - 0.3 - 0.4 * r.xy), tall = (0.4 + 0.6 * r.z) * (0.3 + 0.7 * vH), grow = smoothstep(r.x * 0.9, r.x * 0.9 + 0.12, vH * 1.05);
        // single strands up close; an even, thinning density once they are smaller than a pixel
        float w = mix(0.5, 0.17, clamp(vS / tall, 0.0, 1.0)), near = smoothstep(w + 0.12, w - 0.12, d) * step(vS, tall) * grow, far = mix(0.85, 0.12, vS) * smoothstep(0.05, 0.85, vH);
        diffuseColor.a = mix(near, far, smoothstep(0.8, 2.4, px)); if (diffuseColor.a < 0.04) discard;
        diffuseColor.rgb *= (0.3 + 0.75 * vS) * mix(0.75 + 0.5 * r.y, 1.0, smoothstep(0.8, 2.4, px));`)
  }
  const mesh = new THREE.SkinnedMesh(g, m); mesh.bind(model.skeleton, new THREE.Matrix4()); mesh.frustumCulled = false; mesh.receiveShadow = true
  return mesh
}
