// What a bullet does to what it meets. Thickness counts as millimetres of armour steel, worn down by speed and angle.
import { clamp, lerp } from './noise.js'

// steel: armour-steel millimetres per metre of the stuff. bounce: steepest grazing angle (radians from the surface) that can still skip a bullet.
export const STUFF = {
  flesh: { steel: 9, bounce: 0, sound: 'flesh' }, cloth: { steel: 3, bounce: 0, sound: 'flesh' }, vest: { steel: 560, bounce: 0.1, sound: 'plate' }, helmet: { steel: 700, bounce: 0.3, sound: 'plate' },
  wood: { steel: 14, bounce: 0.09, sound: 'wood' }, tree: { steel: 17, bounce: 0.06, sound: 'wood' }, glass: { steel: 130, bounce: 0.14, sound: 'glass' }, sheet: { steel: 650, bounce: 0.2, sound: 'metal' }, steel: { steel: 1000, bounce: 0.34, sound: 'metal' }, armour: { steel: 1250, bounce: 0.4, sound: 'metal' },
  brick: { steel: 48, bounce: 0.16, sound: 'stone' }, stone: { steel: 95, bounce: 0.28, sound: 'stone' }, concrete: { steel: 80, bounce: 0.24, sound: 'stone' }, earth: { steel: 26, bounce: 0.14, sound: 'dirt' }, water: { steel: 9, bounce: 0.12, sound: 'water' }, leaves: { steel: 0.25, bounce: 0, sound: 'leaves' },
}
// Millimetres of armour steel this bullet can still go through at its present speed
export const reach = (load, speed) => load.pierce * Math.pow(speed / load.v0, 1.7) * (load.quiet ? 1 : 1)
// `cos` is between the path and the surface normal (1 = square on). Returns { out: 'stop' | 'through' | 'bounce', speed, spread }
export function strike(load, speed, stuff, thick, cos, roll = Math.random) {
  const m = STUFF[stuff], graze = Math.asin(clamp(cos)), cap = reach(load, speed), need = (thick / Math.max(0.12, cos)) * m.steel
  if (m.bounce && graze < m.bounce * (load.kind === 'ap' ? 0.75 : 1) && roll() < lerp(1, 0.35, graze / m.bounce) && need > cap * 0.2) return { out: 'bounce', speed: speed * lerp(0.72, 0.4, graze / m.bounce), spread: 0.03 + 0.12 * roll() }
  if (need >= cap) return { out: 'stop', speed: 0, spread: 0 }
  const left = Math.pow(1 - need / cap, 0.6); return { out: 'through', speed: speed * left, spread: (1 - left) * (load.kind === 'ap' ? 0.025 : 0.09) * (0.3 + roll()) }
}
