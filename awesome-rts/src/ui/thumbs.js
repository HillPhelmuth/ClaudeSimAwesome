import * as THREE from 'three'
import { BUILDINGS } from '../content/buildings.js'
import { FACTIONS } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { MODULE_MODELS, WALL_PARTS, buildGeo, partGeo } from '../render/buildmodels.js'
import { gradient } from '../render/mats.js'
import { unitGeo } from '../render/unitmodels.js'

// Little portraits for the buttons, taken from the same models that stand on the field.
const made = new Map(); let R = null
function studio() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(112, 112, false); r.setPixelRatio(1); const s = new THREE.Scene(), c = new THREE.PerspectiveCamera(26, 1, 0.1, 100); s.add(new THREE.HemisphereLight('#cfe2ff', '#5b5060', 1.9)); const d = new THREE.DirectionalLight('#ffe9cc', 3.4); d.position.set(3, 5, 4); s.add(d); const b = new THREE.DirectionalLight('#8fc4ff', 1.6); b.position.set(-4, 2, -3); s.add(b)
  return { r, s, c, m: new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: gradient() }) }
}
export function thumb(id) {
  if (made.has(id)) return made.get(id)
  R ??= studio(); const [k, t] = id.split(':'), d = k === 'u' ? UNITS[t] : k === 'b' ? BUILDINGS[t] : null, g = k === 'u' ? unitGeo(t) : k === 'm' ? partGeo(MODULE_MODELS[t]) : d.wall ? partGeo(WALL_PARTS[t].post) : buildGeo(t)
  const tint = new THREE.Color(FACTIONS[d?.f ?? 'foundry'].color), col = g.attributes.color, part = g.attributes.aPart; for (let i = 0; i < col.count; i++) if (part.getW(i) > 0.5 && part.getW(i) < 1.5) col.setXYZ(i, col.getX(i) * tint.r, col.getY(i) * tint.g, col.getZ(i) * tint.b)
  const mesh = new THREE.Mesh(g, R.m), b = g.boundingBox, m = b.getCenter(new THREE.Vector3()), S = b.getSize(new THREE.Vector3()), r = Math.max(S.y * 0.62, Math.hypot(S.x, S.z) * 0.42, 0.4); R.s.add(mesh); const a = k === 'u' ? 0.55 : 0.6, e = k === 'u' ? 0.32 : 0.5, D = r / Math.tan((13 * Math.PI) / 180) * 1.03
  R.c.position.set(m.x + Math.sin(a) * Math.cos(e) * D, m.y + Math.sin(e) * D, m.z + Math.cos(a) * Math.cos(e) * D); R.c.lookAt(m); R.r.render(R.s, R.c); const url = R.r.domElement.toDataURL('image/webp', 0.9); R.s.remove(mesh); g.dispose(); made.set(id, url); return url
}
export async function makeThumbs(step) {
  const ids = [...Object.keys(UNITS).filter((t) => UNITS[t].f !== 'rime').map((t) => 'u:' + t), ...Object.keys(BUILDINGS).map((t) => 'b:' + t), ...Object.keys(MODULE_MODELS).map((t) => 'm:' + t)]; let t = performance.now()
  for (const [i, id] of ids.entries()) { thumb(id); if (performance.now() - t > 40) { step?.(i / ids.length); await new Promise((r) => setTimeout(r)); t = performance.now() } }
  R?.r.dispose(); R?.r.forceContextLoss(); R = null
}
