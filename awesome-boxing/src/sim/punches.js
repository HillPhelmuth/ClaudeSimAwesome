// Punch data. Fist paths, hip speed and weight shift are measured from the CMU captures (scripts/assets/retarget.js).
import paths from './paths.json' with { type: 'json' }

const LEAD_IN = 17 // frames kept before impact; longer wind-ups are trimmed
const def = {
  jab: { takes: ['jab', 'jab2'], mass: 1.9, cost: 0.011, kind: 'straight', label: 'Jab' },
  cross: { takes: ['cross', 'cross2'], mass: 2.7, cost: 0.02, kind: 'straight', label: 'Cross' },
  leadHook: { takes: ['leadHook', 'leadHook2'], mass: 2.8, cost: 0.023, kind: 'hook', label: 'Lead hook' },
  rearHook: { takes: ['rearHook'], mass: 2.9, cost: 0.025, kind: 'hook', label: 'Rear hook' },
  leadUpper: { takes: ['leadUpper'], mass: 2.1, cost: 0.024, kind: 'upper', label: 'Lead uppercut' },
  rearUpper: { takes: ['rearUpper'], mass: 2.3, cost: 0.026, kind: 'upper', label: 'Rear uppercut' },
  jabBody: { takes: ['jabBody'], mass: 1.9, cost: 0.013, kind: 'straight', body: true, label: 'Body jab' },
  crossBody: { takes: ['crossBody'], mass: 2.7, cost: 0.022, kind: 'straight', body: true, label: 'Body cross' },
  leadHookBody: { takes: ['leadHookBody'], mass: 2.8, cost: 0.024, kind: 'hook', body: true, label: 'Body hook' },
  rearHookBody: { takes: ['rearHookBody'], mass: 2.9, cost: 0.026, kind: 'hook', body: true, label: 'Rear body hook' },
}
export const PUNCHES = Object.fromEntries(Object.entries(def).map(([name, d]) => [name, { ...d, name, hand: paths[d.takes[0]].hand,
  takes: d.takes.map((t) => { const p = paths[t], start = Math.max(0, p.hit - LEAD_IN); return { clip: t, start, hit: p.hit, hitTime: (p.hit - start) / p.fps, fps: p.fps, fist: p.fist, spin: p.spin, shift: p.shift, end: (Math.min(p.fist.length - 1, p.hit + 22) - start) / p.fps } }) }]))
export const BODY_OF = { jab: 'jabBody', cross: 'crossBody', leadHook: 'leadHookBody', rearHook: 'rearHookBody', leadUpper: 'leadHookBody', rearUpper: 'crossBody' }

// Resting glove places, in the boxer's own frame (x = their left, y = up, z = towards the opponent).
// Drazen keeps a tight high guard; Vale carries a lower, longer lead hand and moves more. Both keep the rear glove on the jaw.
export const STYLES = { high: { L: [0.1, 1.5, 0.37], R: [-0.095, 1.51, 0.26], bounce: 0.12 }, slick: { L: [0.13, 1.39, 0.43], R: [-0.085, 1.525, 0.27], bounce: 0.9, elusive: 0.34 } }
export const GUARD = STYLES.high
const sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t) }
// Fist position at time t (seconds since launch, already speed-adjusted), bent so impact lands on `aim`.
// `tight` pulls the arc in towards the straight line: hooks thrown with no room, and every jab and cross to the head.
export function fistAt(take, hand, t, aim, guard = GUARD, tight = 0) {
  const f = Math.min(take.fist.length - 1.001, take.start + t * take.fps), i = Math.floor(f), u = f - i, a = take.fist[i], b = take.fist[i + 1], h = take.fist[take.hit]
  const p = [0, 1, 2].map((k) => a[k] + (b[k] - a[k]) * u), w = t < take.hitTime ? sm(t / take.hitTime) : sm(1 - (t - take.hitTime) / 0.22)
  for (let k = 0; k < 3; k++) p[k] += (aim[k] - h[k]) * w
  const g = guard[hand], m = Math.min(sm(t / 0.07), sm((take.end - t) / 0.16))
  if (tight) { const u = sm(t / take.hitTime), c = tight * 0.45 * (t < take.hitTime ? 1 : w); for (let k = 0; k < 3; k++) p[k] += (g[k] + (aim[k] - g[k]) * u - p[k]) * c }
  return p.map((v, k) => g[k] + (v - g[k]) * m)
}
