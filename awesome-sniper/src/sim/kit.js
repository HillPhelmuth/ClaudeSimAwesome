// What you carry, what it weighs, and what each thing is good for.
import { RIFLES, SCOPES } from './arms.js'
import { SUITS } from './sight.js'
export const LIMIT = 27, FREE = 12 // kilograms: the most you may take, and what you hardly notice
export const ITEMS = {
  tripod: { name: 'Tripod', mass: 1.9, text: 'Steady support sitting, kneeling or standing.' }, laser: { name: 'Laser rangefinder', mass: 0.4, text: 'Reads distance. Fog, rain and leaves can fool it.' },
  scope: { name: 'Spotting scope', mass: 1.5, text: '20 to 60 power. See further, and see mirage.' }, drone: { name: 'Quadcopter', mass: 1.4, text: '14 minutes of battery. Can be heard and seen. Grounded above 11 m/s of wind.' },
  bandage: { name: 'Field dressings', mass: 0.4, text: 'Stops bleeding. Two uses.' }, hood: { name: 'Scope hood and mesh', mass: 0.2, text: 'No glint. Costs a little light.' }, mat: { name: 'Drag mat', mass: 1.1, text: 'Keeps muzzle blast from raising dust when you lie down.' },
}
export const NEEDS = ['laser', 'bandage'] // packed unless taken out
export const PACK = { rifle: 'kestrel', scope: 'mil', can: true, loads: { match: 30, ap: 0 }, suit: 'forest', items: ['laser', 'scope', 'bandage', 'hood'], entry: null, hide: null }
export function weigh(k) { const R = RIFLES[k.rifle], S = SCOPES[k.scope]; let m = 4.2 + R.mass + S.mass + (k.can && R.suppressor === true ? 0.55 : 0) + (SUITS[k.suit]?.mass ?? 1.4); for (const [l, n] of Object.entries(k.loads)) if (R.loads[l]) m += R.loads[l].round * n * 1.25; for (const i of k.items) m += ITEMS[i].mass; return m }
export function fixPack(k) { const R = RIFLES[k.rifle] ? k.rifle : 'kestrel', L = RIFLES[R].loads, loads = {}; for (const id of Object.keys(L)) loads[id] = Math.max(0, Math.min(120, Math.round(k.loads?.[id] ?? 0))); if (!Object.values(loads).some((n) => n > 0)) loads[Object.keys(L)[0]] = 30; return { ...PACK, ...k, rifle: R, scope: SCOPES[k.scope] ? k.scope : 'mil', loads, suit: SUITS[k.suit] ? k.suit : 'forest', items: [...new Set((k.items ?? PACK.items).filter((i) => ITEMS[i]))] } }
