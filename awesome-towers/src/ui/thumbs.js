import * as THREE from 'three'
import { CLASS_IDS } from '../content/classes.js'
import { ENEMIES } from '../content/enemies.js'
import { TOWERS } from '../content/towers.js'
import { Batch, resetPool } from '../render/batch.js'
import { defineEnemies, drawEnemy } from '../render/enemyModels.js'
import { defineFx } from '../render/fx.js'
import { defineHeroes, drawHero } from '../render/heroModels.js'
import { defineProps } from '../render/props.js'
import { defineTowers, drawTower } from '../render/towerModels.js'
import { newStatus } from '../sim/elements.js'
import { Hero } from '../sim/hero.js'

// Portraits for the menus and the build bar, drawn once with the real models.
export function makeThumbs(size = 144) {
  const canvas = document.createElement('canvas'), r = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, preserveDrawingBuffer: true }), s = new THREE.Scene(), cam = new THREE.PerspectiveCamera(28, 1, 0.1, 100), out = {}
  r.setSize(size, size, false); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.15
  s.add(new THREE.HemisphereLight('#b9c4ff', '#6a5060', 2.2)); const sun = new THREE.DirectionalLight('#ffe2b8', 3.4); sun.position.set(-3, 6, -5); s.add(sun)
  const B = new Batch(s); defineFx(B); defineProps(B); defineTowers(B); defineHeroes(B); defineEnemies(B)
  const shot = (key, h, wide, draw, yaw = 0.55, up = 0.25) => { resetPool(); B.begin(); draw(); B.end(); const d = Math.max(h, wide) * 1.32 / Math.tan(14 * Math.PI / 180) / 2; cam.position.set(-Math.sin(yaw) * d, h * 0.5 + d * up, -Math.cos(yaw) * d); cam.lookAt(0, h * 0.54, 0); r.render(s, cam); out[key] = canvas.toDataURL() }
  for (const id in TOWERS) { const def = TOWERS[id], hang = !def.surf.includes('floor'); shot(id, def.size[2], Math.max(def.size[0], def.size[1]) * 1.05, () => drawTower(B, { id: 1, type: id, def, pos: [0, hang ? def.size[2] : 0, 0], n: [0, hang ? -1 : 1, 0], yaw: 0.35, hp: 1, maxHp: 1, building: 0, disabled: 0, over: 0, lit: 0, charge: 0.7, emp: 0, kick: 0, cd: 0, hitT: 0, carried: null, stream: 0, flame: 0, aim: null }, 1.2, null, { ghost: true }), 0.3) }
  for (const id of CLASS_IDS) { const h = new Hero(0, id); h.grounded = true; h.face = 0; shot(id, 1.62, 1.2, () => drawHero(B, h, 0.6), 0.45, 0.12) }
  for (const id in ENEMIES) { const def = ENEMIES[id], w = (def.weak ?? []).map((x) => ({ ...x })); const e = { id: 1, type: id, def, pos: [0, id === 'flyer' ? 0.3 : 0, 0], vel: [0, 0, 0], yaw: 0, r: def.r, h: def.h, st: newStatus(), weak: w, stride: 0, flash: 0, ward: 0, climb: id === 'creeper' ? { n: [0, 1, 0], d: [0, 0, -1] } : null, frame: { r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, -1] }, shake: 0, hexT: 2, spawnT: 0 }; try { shot(id, { battery: 4, crab: 2.8, colossus: 13.5, ogre: 3 }[id] ?? def.h + 0.3, { battery: 4.4, crab: 7, colossus: 12 }[id] ?? 1.6, () => drawEnemy(B, e, 0.7), 0.5) } catch (err) { console.warn('No portrait for', id, err) } }
  B.dispose(); r.dispose(); r.forceContextLoss()
  return out
}
// Gear is shown with whatever it changes.
export const ITEM_ART = { mirrorwall: 'barricade', gravitycannon: 'cannon', spidermount: 'oil', twinsoul: 'sunlance', fence: 'tesla', nomad: 'ballista', coldfire: 'brazier', martyr: 'quake', echototem: 'totem', chromatic: 'prism', springnet: 'net', thornbloom: 'thorn', ricochet: 'ranger', windwake: 'ranger', decoy: 'ranger', orbithammer: 'warden', quakestep: 'warden', aegis: 'warden', leakyglider: 'alchemist', volatile: 'alchemist', livingember: 'alchemist', hailwalker: 'storm', thunderhead: 'storm', shatterstep: 'storm' }
