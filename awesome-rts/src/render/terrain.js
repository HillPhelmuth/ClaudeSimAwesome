import * as THREE from 'three'
import { CS } from '../sim/grid.js'
import { hash2 } from '../sim/num.js'
import { PROP_MODELS, partGeo } from './buildmodels.js'
import { FOW, HEAD, NOISE, U, gradient, plainMat, share } from './mats.js'
import { PAINT as P } from './unitmodels.js'
import { shape } from './shape.js'

export const WATER = -0.72
// Everything about the ground that is drawn: the land, rivers and ice, forests, bridges, growth, flames and smoke.
// What changes during a match reaches the shaders through three small textures with one texel per cell.
export class Terrain {
  constructor(m, q) {
    this.m = m; this.q = q; this.root = new THREE.Group(); this.junk = []
    const N = m.W * m.H, tex = (data) => { const t = new THREE.DataTexture(data, m.W, m.H, THREE.RGBAFormat); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; this.junk.push(t); return t }
    this.a = new Uint8Array(N * 4); this.b = new Uint8Array(N * 4); this.c = new Uint8Array(N * 4); this.inWoods = new Uint8Array(N)
    U.cellA.value = this.ta = tex(this.a); U.cellB.value = this.tb = tex(this.b); U.cellC.value = this.tc = tex(this.c); U.size.value.set(m.W * CS, m.H * CS)
    this.tall = new Uint16Array((m.W + 1) * (m.H + 1)); this.tt = new THREE.DataTexture(this.tall, m.W + 1, m.H + 1, THREE.RedFormat, THREE.HalfFloatType); this.tt.magFilter = this.tt.minFilter = THREE.LinearFilter; this.junk.push(this.tt); U.tall.value = this.tt
    this.phase = 0; this.first = true; this.light = new THREE.Color('#ffffff')
    this.land(); this.water(); this.trees(); this.sprouts(); this.litter(); this.rocks(); this.bridges(); this.flames(); this.smokes()
  }
  add(geo, mat, o = {}) { const x = new THREE.Mesh(geo, mat); x.frustumCulled = false; Object.assign(x, o); this.root.add(x); this.junk.push(geo, mat); return x }

  // ---------------------------------------------------------------- land
  land() {
    const { m } = this, W1 = m.W + 1, V = W1 * (m.H + 1), pos = new Float32Array(V * 3), idx = []
    for (let z = 0, i = 0; z <= m.H; z++) for (let x = 0; x <= m.W; x++, i++) {
      const e = Math.min(x, z, m.W - x, m.H - z), j = e > 1 ? 0.7 : 0
      pos[i * 3] = (x + (hash2(x, z, 91) - 0.5) * j) * CS; pos[i * 3 + 1] = m.vh[i]; pos[i * 3 + 2] = (z + (hash2(x, z, 92) - 0.5) * j) * CS
    }
    for (let z = 0; z < m.H; z++) for (let x = 0; x < m.W; x++) { const a = z * W1 + x, b = a + 1, c = a + W1, d = c + 1; if (Math.abs(m.vh[a] - m.vh[d]) < Math.abs(m.vh[b] - m.vh[c])) idx.push(a, c, d, a, d, b); else idx.push(a, c, b, b, c, d) }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals()
    const mat = new THREE.MeshLambertMaterial({ color: '#ffffff' })
    mat.onBeforeCompile = (s) => {
      share(s)
      s.vertexShader = 'varying vec3 vW; varying vec3 vN;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position; vN = normal;')
      s.fragmentShader = HEAD + 'varying vec3 vW; varying vec3 vN;\n' + NOISE + FOW + s.fragmentShader
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec2 uvc = vW.xz / uSize; vec4 ca = texture2D(uCellA, uvc), cb = texture2D(uCellB, uvc), cc = texture2D(uCellC, uvc);
          float n = fb(vW.xz * 0.22), n2 = vn(vW.xz * 1.6), n3 = vn(vW.xz * 5.0), steep = 1.0 - smoothstep(0.62, 0.86, normalize(vN).y + (n2 - 0.5) * 0.12);
          float big = fb(vW.xz * 0.055 + 9.0);
          vec3 dirt = mix(vec3(0.17, 0.125, 0.11), vec3(0.37, 0.28, 0.22), n * 0.55 + n3 * 0.2 + big * 0.25); dirt = mix(dirt, vec3(0.42, 0.4, 0.4), smoothstep(0.8, 0.9, n3) * 0.7);
          vec3 turf = mix(vec3(0.13, 0.21, 0.13), vec3(0.36, 0.4, 0.17), n * 0.45 + big * 0.35 + n2 * 0.2); turf = mix(turf, vec3(0.5, 0.42, 0.2), smoothstep(0.55, 0.75, big) * 0.5) * (0.86 + 0.26 * vn(vW.xz * vec2(9.0, 4.0)));
          vec3 col = mix(dirt, turf, smoothstep(0.2, 0.46, cc.r * 0.9 + (n - 0.5) * 0.7 + (n2 - 0.5) * 0.25));
          float strata = vn(vec2(vW.y * 2.6 + n * 2.0, (vW.x + vW.z) * 0.12)); vec3 rock = mix(vec3(0.19, 0.2, 0.25), vec3(0.4, 0.41, 0.47), strata * 0.7 + n3 * 0.3);
          col = mix(col, rock, steep); if (vW.y < -0.35) col = mix(col, vec3(0.16, 0.2, 0.22), smoothstep(-0.35, -1.1, vW.y));
          col = mix(col, mix(vec3(0.045), vec3(0.12, 0.1, 0.09), n3), smoothstep(0.1, 0.7, ca.g + (n2 - 0.5) * 0.3) * 0.92);
          float sn = smoothstep(0.0, 0.3, ca.r * 1.12 - 0.12 - (n * 0.42 + n2 * 0.18) * (1.0 - ca.r * 0.7)) * (1.0 - steep * 0.8);
          vec3 snow = mix(vec3(0.66, 0.75, 0.9), vec3(0.93, 0.96, 1.0), 0.45 + 0.35 * n + 0.2 * n3); snow *= 0.94 + 0.06 * sin((vW.x * uWind.x + vW.z * uWind.y) * 2.2 + n2 * 5.0);
          col = mix(col, snow, sn);
          float gr = ca.a; if (gr > 0.02) { vec3 gc = mix(uGrowA, uGrowB, step(0.5, cb.a)); vec2 ce = cel(vW.xz * 0.62 + n2 * 0.5); float vein = 1.0 - smoothstep(0.02, 0.13, ce.y), pulse = 0.55 + 0.45 * sin(uTime * 1.8 - length(vW.xz - uSize * 0.5) * 0.25 + n * 6.0);
            float gm = smoothstep(0.02, 0.22, gr - (1.0 - gr) * n2 * 0.35); col = mix(col, gc * (0.34 + 0.42 * n3) + gc * vein * (0.5 + pulse * 0.8), gm * 0.94); }
          if (cc.a > 0.03 && ca.r > 0.8) col = mix(col, vec3(0.8, 0.88, 1.0) * (0.72 + 0.4 * step(0.5, n2)), smoothstep(0.05, 0.3, cc.a) * 0.6);
          diffuseColor.rgb = col;`)
        .replace('#include <opaque_fragment>', `
          float warm = cc.g * uDark; outgoingLight += diffuseColor.rgb * vec3(1.0, 0.55, 0.22) * warm * 0.9;
          outgoingLight += vec3(1.5, 0.45, 0.08) * cb.g * (0.5 + 0.5 * vn(vW.xz * 3.0 + uTime * 4.0)) * (0.4 + ca.g);
          float edge = abs(cc.b - 0.5) / max(fwidth(cc.b), 0.004); outgoingLight = mix(outgoingLight, vec3(1.25, 0.6, 0.15), (1.0 - smoothstep(0.6, 1.7, edge)) * (0.25 + uRing * 0.6)); outgoingLight += vec3(0.16, 0.07, 0.01) * step(0.5, cc.b) * uRing;
          outgoingLight = fowOf(outgoingLight, vW.xz);
          #include <opaque_fragment>`)
    }
    this.ground = this.add(g, mat, { receiveShadow: true })
  }

  // ---------------------------------------------------------------- rivers
  water() {
    const { m } = this, pos = [], W = m.W; const wet = (x, z) => x >= 0 && z >= 0 && x < W && z < m.H && (m.kind[z * W + x] === 2 || m.kind[z * W + x] === 3)
    for (let z = 0; z < m.H; z++) for (let x = 0; x < W; x++) { let ok = false; for (let k = -1; k <= 1 && !ok; k++) for (let i = -1; i <= 1 && !ok; i++) ok = wet(x + i, z + k); if (!ok) continue; const a = x * CS, b = z * CS; pos.push(a, WATER, b, a, WATER, b + CS, a + CS, WATER, b + CS, a, WATER, b, a + CS, WATER, b + CS, a + CS, WATER, b) }
    if (!pos.length) return
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.computeVertexNormals()
    const mat = new THREE.MeshLambertMaterial({ color: '#ffffff', transparent: true })
    mat.onBeforeCompile = (s) => {
      share(s); s.vertexShader = 'varying vec3 vW;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vW = position;')
      s.fragmentShader = HEAD + 'varying vec3 vW;\n' + NOISE + FOW + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          vec2 p = vW.xz; vec4 ca = texture2D(uCellA, p / uSize); float bed = texture2D(uTall2, (p * 0.5 + 0.5) / (uSize * 0.5 + 1.0)).r, deep = smoothstep(-0.9, -2.2, bed);
          float w1 = vn(p * 0.5 + vec2(uTime * 0.5, uTime * 0.23)), w2 = vn(p * 1.3 - vec2(uTime * 0.7, -uTime * 0.3)); vec3 water = mix(vec3(0.09, 0.24, 0.29), vec3(0.03, 0.1, 0.17), deep) + vec3(0.32, 0.45, 0.5) * smoothstep(0.62, 0.9, w1 * 0.55 + w2 * 0.45) * 0.55;
          float th = ca.b, form = smoothstep(0.06, 0.3, th - (vn(p * 0.9) - 0.5) * 0.16); vec2 ce = cel(p * 0.32), cf = cel(p * 0.95 + 4.0); float crack = (1.0 - smoothstep(0.0, 0.05, ce.y)) + 0.5 * (1.0 - smoothstep(0.0, 0.05, cf.y));
          vec3 ice = mix(vec3(0.2, 0.42, 0.52), vec3(0.62, 0.8, 0.9), smoothstep(0.25, 0.75, th)) * (0.88 + 0.2 * fb(p * 0.5)); ice = mix(ice, th < 0.55 ? vec3(0.07, 0.2, 0.28) : vec3(0.85, 0.95, 1.0), saturate(crack) * 0.6);
          ice = mix(ice, vec3(0.9, 0.95, 1.0), smoothstep(0.45, 0.75, fb(p * 0.28) + ca.r * 0.18) * smoothstep(0.35, 0.8, th) * 0.75);
          diffuseColor.rgb = mix(water, ice, form); diffuseColor.a = mix(0.72 + 0.26 * deep, 1.0, form); float foam = smoothstep(-1.05, -0.72, bed); diffuseColor.rgb += vec3(0.35) * foam * (1.0 - form) * step(0.5, w2);`)
        .replace('#include <opaque_fragment>', 'outgoingLight = fowOf(outgoingLight, vW.xz);\n#include <opaque_fragment>')
    }
    this.river = this.add(g, mat, { receiveShadow: true, renderOrder: 1 })
  }

  // ---------------------------------------------------------------- forests
  trees() {
    const { m } = this, spots = []; for (let i = 0; i < m.tree.length; i++) if (m.tree[i]) spots.push(i)
    const wood = '#5b4636', leaf = ['#2f5b46', '#38684e', '#28503f']
    const g0 = shape((s) => { s.cyl(0.2, 0.12, 1.4, wood, { at: [0, 0.7, 0], n: 5 }); for (let i = 0; i < 3; i++) s.cone(1.25 - i * 0.3, 1.9 - i * 0.2, leaf[i], { at: [0, 1.75 + i * 1.05, 0], rot: [0, i, 0], n: 7 }) })
    const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, g0.attributes[k])
    this.treeAt = new Int32Array(m.tree.length).fill(-1); const at = new Float32Array(spots.length * 4), tn = new Float32Array(spots.length * 2)
    spots.forEach((c, i) => { const x = c % m.W, z = (c - x) / m.W, jx = (hash2(x, z, 41) - 0.5) * 1.1, jz = (hash2(x, z, 42) - 0.5) * 1.1, wx = (x + 0.5) * CS + jx, wz = (z + 0.5) * CS + jz; this.treeAt[c] = i; at.set([wx, this.height(wx, wz) - 0.1, wz, 0.72 + hash2(x, z, 43) * 0.55], i * 4); tn[i * 2] = hash2(x, z, 44) * 6.28; tn[i * 2 + 1] = hash2(x, z, 45) })
    this.treeSize = at.slice(); this.iTree = new THREE.InstancedBufferAttribute(at, 4); this.iTree.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iTree', this.iTree); g.setAttribute('iTurn', new THREE.InstancedBufferAttribute(tn, 2)); g.instanceCount = spots.length
    const place = `attribute vec4 iTree; attribute vec2 iTurn; varying vec3 vW; varying float vNy; varying vec3 vBase;
      vec3 stand(vec3 p){ float c = cos(iTurn.x), s = sin(iTurn.x); return vec3(p.x * c + p.z * s, p.y, -p.x * s + p.z * c); }\n`
    const pos = `vec3 transformed = stand(position) * iTree.w * vec3(1.0, 0.85 + iTurn.y * 0.35, 1.0); float sway = transformed.y * transformed.y * 0.006; transformed.x += sin(uTime * 1.6 + iTree.x * 0.4) * sway * (1.0 + uWind.x * 2.0); transformed.z += cos(uTime * 1.3 + iTree.z * 0.4) * sway * (1.0 + uWind.y * 2.0); transformed += iTree.xyz; vW = transformed; vBase = iTree.xyz;`
    const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient() }), depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking })
    mat.onBeforeCompile = (s) => {
      share(s); s.vertexShader = HEAD + place + s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = stand(objectNormal); vNy = objectNormal.y;').replace('#include <begin_vertex>', pos)
      s.fragmentShader = HEAD + 'varying vec3 vW; varying float vNy; varying vec3 vBase;\n' + NOISE + FOW + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
          vec2 uvc = vBase.xz / uSize; vec4 ca = texture2D(uCellA, uvc), cb = texture2D(uCellB, uvc), cc = texture2D(uCellC, uvc);
          if (cc.a > 0.2 && vW.y > vBase.y + 0.5 && h21(gl_FragCoord.xy) < cc.a * 0.72) discard;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.95, 1.0), smoothstep(0.25, 0.6, vNy + (vn(vW.xz * 2.0) - 0.5) * 0.5) * smoothstep(0.1, 0.6, ca.r) * 0.92); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05), smoothstep(0.05, 0.6, cb.g) * 0.75);`)
        .replace('#include <opaque_fragment>', 'outgoingLight += vec3(1.8, 0.5, 0.08) * cb.g * vn(vW.xz * 2.5 + vec2(0.0, uTime * 3.0) + vW.y * 2.0); outgoingLight = fowOf(outgoingLight, vW.xz);\n#include <opaque_fragment>')
    }
    depth.onBeforeCompile = (s) => { share(s); s.vertexShader = HEAD + place + s.vertexShader.replace('#include <begin_vertex>', pos) }
    this.wood = this.add(g, mat, { castShadow: this.q.trees, customDepthMaterial: depth }); this.junk.push(depth)
  }
  // tufts of growth on every other cell; the shader folds away those that stand on clean ground
  sprouts() {
    const { m } = this, at = []
    for (let z = 3; z < m.H - 3; z++) for (let x = 3; x < m.W - 3; x++) if (m.kind[z * m.W + x] === 0 && hash2(x, z, 51) < this.q.sprouts) { const wx = (x + hash2(x, z, 52)) * CS, wz = (z + hash2(x, z, 53)) * CS; at.push(wx, this.height(wx, wz), wz, 0.6 + hash2(x, z, 54) * 0.8) }
    if (!at.length) return
    const g0 = shape((s) => { for (let i = 0; i < 3; i++) { const a = i * 2.1; s.rod([Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1], [Math.sin(a) * 0.4, 0.75 + i * 0.12, Math.cos(a) * 0.4], 0.07, P.plum, { n: 3, r1: 0.03 }).ball(0.13, '#ffffff', { at: [Math.sin(a) * 0.42, 0.85 + i * 0.12, Math.cos(a) * 0.42], d: 0 }) } })
    const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, g0.attributes[k]); g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.instanceCount = at.length / 4
    const mat = new THREE.ShaderMaterial({ uniforms: {}, vertexShader: HEAD + `attribute vec4 iAt; attribute vec3 color; varying vec3 vC; varying vec2 vXZ;
        void main(){ vec2 uvc = iAt.xz / uSize; float gr = texture2D(uCellA, uvc).a, who = texture2D(uCellB, uvc).a; float k = smoothstep(0.45, 0.95, gr) * iAt.w; vec3 p = position * k; p.x += sin(uTime * 1.5 + iAt.x) * p.y * 0.14; vXZ = iAt.xz;
          vec3 gc = mix(uGrowA, uGrowB, step(0.5, who)); vC = (color.r > 0.9 ? gc * 2.6 : gc * 0.5) * (0.65 + 0.35 * normal.y); gl_Position = k < 0.02 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p + iAt.xyz, 1.0); }`,
      fragmentShader: HEAD + 'varying vec3 vC; varying vec2 vXZ;\n' + FOW + 'void main(){ gl_FragColor = vec4(fowOf(vC, vXZ), 1.0); }' })
    share(mat); this.tufts = this.add(g, mat)
  }
  // grass and pebbles, which the shader folds away under snow, ash and growth
  litter() {
    const { m } = this, at = [], pt = []
    for (let z = 2; z < m.H - 2; z++) for (let x = 2; x < m.W - 2; x++) { const i = z * m.W + x; if (m.kind[i] !== 0 || m.tree[i]) continue; for (let k = 0; k < 2; k++) { const r = hash2(x, z, 71 + k); if (r > this.q.sprouts * 1.5) continue; const wx = (x + hash2(x, z, 73 + k)) * CS, wz = (z + hash2(x, z, 75 + k)) * CS, y = this.height(wx, wz), s = 0.6 + hash2(x, z, 77 + k) * 0.8; if (m.grass[i] > 24 + r * 40) at.push(wx, y, wz, s); else if (r < this.q.sprouts * 0.5) pt.push(wx, y, wz, s) } }
    const mk = (list, g0, key, lean) => {
      if (!list.length) return
      const g = new THREE.InstancedBufferGeometry(); for (const k of ['position', 'normal', 'color']) g.setAttribute(k, g0.attributes[k]); g.setAttribute('iAt', new THREE.InstancedBufferAttribute(new Float32Array(list), 4)); g.instanceCount = list.length / 4
      const mat = new THREE.ShaderMaterial({ uniforms: { uSun: { value: this.light } }, side: THREE.DoubleSide, vertexShader: HEAD + `uniform vec3 uSun; attribute vec4 iAt; attribute vec3 color; varying vec3 vC; varying vec2 vXZ;
          void main(){ vec2 uvc = iAt.xz / uSize; vec4 ca = texture2D(uCellA, uvc); float k = iAt.w * (1.0 - smoothstep(0.1, ${lean ? '0.62' : '0.5'}, ca.r)) * (1.0 - smoothstep(0.1, 0.5, ca.a)) * ${lean ? '(1.0 - smoothstep(0.05, 0.4, ca.g)) * smoothstep(0.04, 0.3, texture2D(uCellC, uvc).r)' : '1.0'}; float a = iAt.x * 7.0 + iAt.z, c = cos(a), s = sin(a); vec3 p = vec3(position.x * c + position.z * s, position.y, -position.x * s + position.z * c) * k; vec3 n = vec3(normal.x * c + normal.z * s, normal.y, -normal.x * s + normal.z * c);
            ${lean ? 'p.x += (sin(uTime * 1.7 + iAt.x * 0.5) * 0.12 + uWind.x * 0.25) * p.y; p.z += uWind.y * 0.25 * p.y;' : ''} vXZ = iAt.xz; vC = color * uSun * ${lean ? '(0.35 + position.y * 1.1)' : '(0.45 + 0.65 * max(0.0, dot(n, vec3(-0.5, 0.76, -0.33))))'}; gl_Position = k < 0.03 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(p + iAt.xyz, 1.0); }`,
        fragmentShader: HEAD + 'varying vec3 vC; varying vec2 vXZ;\n' + FOW + 'void main(){ gl_FragColor = vec4(fowOf(vC, vXZ), 1.0); }' })
      share(mat); this[key] = this.add(g, mat)
    }
    mk(at, shape((s) => { for (let i = 0; i < 5; i++) { const a = i * 1.257, r = 0.12 + (i % 2) * 0.1; s.cone(0.075, 0.42 + (i % 3) * 0.13, ['#8f9a4a', '#6f8a42', '#a8a052'][i % 3], { at: [Math.sin(a) * r, 0.2, Math.cos(a) * r], rot: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35], n: 3 }) } }), 'grass', 1)
    mk(pt, shape((s) => { s.rock(0.24, '#7c7a80', { at: [0, 0.06, 0], squash: 0.6 }).rock(0.13, '#8d8a8c', { at: [0.3, 0.03, 0.12], squash: 0.6 }) }), 'stones', 0)
  }
  rocks() {
    const { m } = this, spots = []; const W = m.W
    for (let z = 2; z < m.H - 2; z++) for (let x = 2; x < W - 2; x++) if (m.kind[z * W + x] === 1 && hash2(x, z, 61) < 0.3) spots.push([x, z])
    const g = partGeo(PROP_MODELS.crag); for (const k of ['aPart', 'aPivot']) g.deleteAttribute(k)
    const mat = plainMat(), x = new THREE.InstancedMesh(g, mat, Math.max(1, spots.length)), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), V = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0)
    spots.forEach(([cx, cz], i) => { const wx = (cx + 0.5) * CS, wz = (cz + 0.5) * CS, k = 0.55 + hash2(cx, cz, 62) * 0.75; M.compose(V.set(wx, this.height(wx, wz) - 0.35, wz), Q.setFromAxisAngle(up, hash2(cx, cz, 63) * 6.3), S.set(k, k, k)); x.setMatrixAt(i, M) })
    x.count = spots.length; x.receiveShadow = true; x.castShadow = true; x.frustumCulled = false; this.root.add(x); this.junk.push(g, mat)
  }

  // ---------------------------------------------------------------- bridges
  bridges() {
    const strip = (f) => { const g = partGeo(f); g.deleteAttribute('aPart'); g.deleteAttribute('aPivot'); this.junk.push(g); return g }, plank = strip(PROP_MODELS.plank), rail = strip(PROP_MODELS.rail), pier = strip(PROP_MODELS.pier), mat = plainMat(); this.junk.push(mat)
    this.spans = this.m.bridges.map((b, bi) => {
      const L = b.len + 3, n = Math.round(L / 1), w = b.w, whole = new THREE.Group(), broken = new THREE.Group(), a = Math.atan2(b.dx, b.dz), rows = Math.round(w / 1.05), M = new THREE.Matrix4(), rot = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), a)
      const pose = (side, y, along, k = 1, tilt = 0) => M.compose(new THREE.Vector3(b.x + b.dz * side + b.dx * along, y, b.z - b.dx * side + b.dz * along), rot.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, 0, tilt * 0.6))), new THREE.Vector3(k, 1, 1))
      const fill = (group, geo, list) => { const x = new THREE.InstancedMesh(geo, mat, list.length); list.forEach((p, i) => x.setMatrixAt(i, pose(...p))); x.castShadow = x.receiveShadow = true; x.frustumCulled = false; group.add(x) }
      const planks = [], rails = [], piers = [], bits = []
      for (let i = 0; i < n; i += 1.7) { const along = -L / 2 + i + 0.85, arch = 0.18 + 0.32 * (1 - (along / (L / 2)) ** 2); for (let k = 0; k < rows; k++) { const side = (k - (rows - 1) / 2) * 1.02; planks.push([side, arch, along]); if (Math.abs(along) > L * 0.3 && hash2(i * 10, k, bi) < 0.8) bits.push([side, arch - (hash2(k, i * 10, 5) < 0.3 ? 0.5 : 0), along, 1, (hash2(i * 10, k, 6) - 0.5) * 0.7]) } for (const d of [-1, 1]) if (i % 2 < 1.7) piers.push([d * w * 0.42, arch - 0.1, along]) }
      for (let k = 0; k < L; k += 1.02) for (const d of [-1, 1]) { const along = -L / 2 + k + 0.5; rails.push([d * w * 0.5, 0.18 + 0.32 * (1 - (along / (L / 2)) ** 2), along]) }
      fill(whole, plank, planks); fill(whole, pier, piers.filter((_, i) => i % 4 < 2)); fill(broken, plank, bits); fill(broken, pier, piers.filter((p, i) => i % 4 < 2 && Math.abs(p[2]) > L * 0.2)); const r = new THREE.InstancedMesh(rail, mat, rails.length); rails.forEach((p, i) => { pose(...p); M.multiply(new THREE.Matrix4().makeRotationY(Math.PI / 2)); r.setMatrixAt(i, M) }); r.castShadow = true; r.frustumCulled = false; whole.add(r)
      this.root.add(whole, broken); return { whole, broken, b, L }
    })
  }
  deck(x, z) { for (const s of this.spans) { const b = s.b, a = (x - b.x) * b.dx + (z - b.z) * b.dz, c = Math.abs((x - b.x) * b.dz - (z - b.z) * b.dx); if (Math.abs(a) < s.L / 2 && c < b.w / 2 + 0.6 && s.whole.visible) return 0.3 + 0.32 * (1 - (a / (s.L / 2)) ** 2) } return null }

  // ---------------------------------------------------------------- flames and smoke
  sprites(n, vert, frag, blending) {
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('iAt', at); g.instanceCount = 0
    const mat = new THREE.ShaderMaterial({ uniforms: {}, transparent: true, depthWrite: false, blending, vertexShader: HEAD + 'attribute vec4 iAt; varying vec2 vUv; varying vec4 vI;\n' + NOISE + vert, fragmentShader: HEAD + 'varying vec2 vUv; varying vec4 vI;\n' + NOISE + FOW + frag }); share(mat); this.add(g, mat, { renderOrder: 5 }); return { g, at, n }
  }
  flames() {
    this.fireS = this.sprites(700, 'void main(){ vUv = vec2(position.x + 0.5, position.y); vI = iAt; float s = 1.5 + iAt.w * 2.1; vec4 mv = viewMatrix * vec4(iAt.xyz, 1.0); mv.xy += vec2(position.x * s * 1.15, position.y * s * 1.5 - 0.2); mv.z += 0.6; gl_Position = projectionMatrix * mv; }',
      `void main(){ vec2 p = vUv; float t = uTime * 2.4 + vI.x * 3.1; float n = vn(vec2(p.x * 3.0 + vI.z, p.y * 2.6 - t)) * 0.65 + vn(vec2(p.x * 7.0, p.y * 5.0 - t * 1.7)) * 0.35; float w = (1.0 - p.y) * 0.5 * (0.7 + 0.3 * sin(t * 1.7)); float f = smoothstep(0.0, 0.35, w - abs(p.x - 0.5 + (n - 0.5) * 0.35 * p.y) + n * 0.22 - p.y * 0.12); f *= smoothstep(0.0, 0.08, p.y);
        if (f < 0.03) discard; float v = texture2D(uCellB, vI.xz / uSize).r; gl_FragColor = vec4(mix(vec3(1.6, 0.28, 0.03), vec3(2.6, 1.7, 0.5), f * (1.0 - p.y)) * f * mix(1.0, smoothstep(0.4, 0.9, v), uFow), 1.0); }`, THREE.AdditiveBlending)
  }
  smokes() {
    this.smokeS = this.sprites(this.q.smoke, 'void main(){ vUv = vec2(position.x + 0.5, position.y); vI = iAt; float s = 6.0; vec4 mv = viewMatrix * vec4(iAt.xyz + vec3(uWind.x, 0.0, uWind.y) * sin(uTime * 0.3 + iAt.x) * 1.2, 1.0); mv.xy += (position.xy - vec2(0.0, 0.35)) * s; gl_Position = projectionMatrix * mv; }',
      'void main(){ vec2 p = vUv - 0.5; float d = length(p) * 2.0, n = fb(vUv * 3.0 + vI.xz * 0.7 + uTime * 0.12); float a = smoothstep(1.0, 0.15, d + (n - 0.5) * 0.9) * vI.w * 0.5; if (a < 0.01) discard; vec3 c = mix(vec3(0.3, 0.3, 0.33), vec3(0.62, 0.64, 0.68), n); gl_FragColor = vec4(fowOf(c, vI.xz), a); }', THREE.NormalBlending)
  }

  // ---------------------------------------------------------------- reading the match
  height(x, z) {
    const { m } = this, W1 = m.W + 1, gx = Math.min(Math.max(x / CS, 0), m.W - 0.001), gz = Math.min(Math.max(z / CS, 0), m.H - 0.001), i = Math.floor(gx), k = Math.floor(gz), fx = gx - i, fz = gz - k, a = k * W1 + i, h = m.vh
    return (h[a] * (1 - fx) + h[a + 1] * fx) * (1 - fz) + (h[a + W1] * (1 - fx) + h[a + W1 + 1] * fx) * fz
  }
  // Where something at (x, z) stands: on the ground, the ice, a bridge, or up to its neck in the river.
  standing(w, x, z) {
    const g = w.g, i = g.cell(x, z), k = w.m.kind[i]; if (k !== 2 && k !== 3) return this.height(x, z)
    const d = this.deck(x, z); if (d !== null) return Math.max(d, this.height(x, z)); const ice = w.s.g.ice[i], h = this.height(x, z)
    if (k === 3) return ice > 35 ? Math.max(h, WATER + 0.05) : h; return Math.max(h, ice > 18 ? WATER + 0.04 : WATER - 0.75)
  }
  // Fold one third of the cell state into the textures per call, easing towards the truth so nothing pops.
  read(w, view, dt) {
    const G = w.s.g, N = G.tree.length, { a, b, c } = this, snap = this.first ? 1 : Math.min(1, dt * 7), bit = view.all ? 3 : 1 << view.ally, ease = (arr, j, to) => { const v = arr[j], d = to - v; if (d) arr[j] = snap >= 1 ? to : v + (Math.abs(d) < 5 ? Math.sign(d) : d * snap) }
    const mine = 1 << view.team, phases = this.first ? [0, 1, 2] : [this.phase = (this.phase + 1) % 3]
    for (const ph of phases) {
      if (ph === 0) { for (let i = 0, j = 0; i < N; i++, j += 4) { ease(a, j, G.snow[i] * 2.55); ease(a, j + 1, G.burnt[i]); ease(a, j + 2, G.ice[i] * 2.55); ease(a, j + 3, G.grow[i] * 2.55) } this.ta.needsUpdate = true }
      else if (ph === 1) { for (let i = 0, j = 0; i < N; i++, j += 4) { ease(b, j, G.vis[i] & bit ? 255 : G.seen[i] & bit ? 118 : 0); ease(b, j + 1, Math.min(255, G.fire[i] * 3)); b[j + 2] = G.smoke[i]; b[j + 3] = G.gteam[i] ? (w.s.teams[G.gteam[i] - 1].ally === view.ally ? 0 : 255) : b[j + 3] } this.tb.needsUpdate = true }
      else { for (let i = 0, j = 0; i < N; i++, j += 4) { c[j] = G.grass[i] * 2.55; ease(c, j + 1, G.heat[i] ? 255 : 0); c[j + 2] = G.pow[i] & mine ? 255 : 0; ease(c, j + 3, G.tree[i] ? (this.inWoods[i] ? 255 : 0) : G.rubble[i] * 3.5) } this.tc.needsUpdate = true; this.inWoods.fill(0) }
    }
    if (this.first || w.s.tick !== this.tick) {
      this.tick = w.s.tick
      if (this.first || w.s.tick % 5 === 0) this.change(w)
      if (w.s.tick % 3 === 0 || this.first) this.burning(w)
    }
    this.first = false
  }
  change(w) { // trees that were cut, burnt or run over; bridges that went up or down
    const { tree } = w.s.g, at = this.iTree.array; let hit = false
    for (let i = 0; i < tree.length; i++) { const t = this.treeAt[i]; if (t < 0) continue; const k = tree[i] <= 0 ? 0 : this.treeSize[t * 4 + 3] * (0.55 + 0.45 * Math.min(1, tree[i] / 70)); if (Math.abs(at[t * 4 + 3] - k) > 0.01) { at[t * 4 + 3] += (k - at[t * 4 + 3]) * (this.first ? 1 : 0.6); if (k === 0 && at[t * 4 + 3] < 0.05) at[t * 4 + 3] = 0; hit = true } }
    if (hit) this.iTree.needsUpdate = true
    let key = ''; for (const b of w.s.bridges) key += b.hp > 0 ? 1 : 0
    if (key !== this.key || this.first) { this.key = key; this.spans.forEach((s, i) => { const up = w.s.bridges[i].hp > 0; s.whole.visible = up; s.broken.visible = !up }); const W1 = this.m.W + 1; for (let z = 0; z <= this.m.H; z++) for (let x = 0; x <= this.m.W; x++) { const h = this.m.vh[z * W1 + x], d = h < 0 ? this.deck(x * CS, z * CS) : null; this.tall[z * W1 + x] = THREE.DataUtils.toHalfFloat(d ?? h) } this.tt.needsUpdate = true }
  }
  burning(w) {
    const { fire, smoke, tree, vis } = w.s.g, W = this.m.W, F = this.fireS, S = this.smokeS; let f = 0, s = 0; void vis
    for (let i = 0; i < fire.length; i++) {
      if (fire[i] && f < F.n) { const x = ((i % W) + 0.5) * CS, z = (Math.floor(i / W) + 0.5) * CS; F.at.array.set([x, this.height(x, z) + (tree[i] ? 0.8 : 0), z, fire[i] / 100 + (tree[i] ? 0.5 : 0)], f++ * 4) }
      if (smoke[i] > 34 && s < S.n && (i + Math.floor(i / W)) % 3 === 0) { const x = ((i % W) + 0.5) * CS, z = (Math.floor(i / W) + 0.5) * CS; S.at.array.set([x, Math.max(0, this.height(x, z)) + 1.6 + ((i * 7) % 5) * 0.35, z, Math.min(1, smoke[i] / 190)], s++ * 4) }
    }
    F.g.instanceCount = f; F.at.needsUpdate = true; S.g.instanceCount = s; S.at.needsUpdate = true
  }
  dispose() { for (const j of this.junk) j.dispose?.() }
}
