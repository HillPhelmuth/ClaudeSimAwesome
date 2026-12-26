// Names and scores. Style pays: rotation is worth little if the landing is scrappy, and long clean grabs beat busy hands.
import { clamp } from './noise.js'
// a spin counts once it is three quarters of the way round to the next half turn
const near = (v, s) => Math.floor(v / s + 0.28) * s
// a jump with nothing done on it is named for what it was: only a real cliff counts as one, however far down the hill you land
const plain = (a) => { const k = a.from?.kind; return k === 'pipe' ? 'Pipe air' : k === 'gap' ? 'Road gap' : k === 'hip' ? 'Hip air' : k === 'ridge' ? 'Ridge drop' : !k && a.cliff > 3.5 ? 'Cliff drop' : k === 'booter' ? 'Booter' : a.time > 1.35 ? 'Big air' : 'Straight air' }
export function scoreAir(a, clean, r) {
  const sp = near(Math.abs(a.spin), 180), fl = Math.round(Math.abs(a.flip) / 360), parts = [], grabs = Object.entries(a.grabs ?? {}).filter(([, t]) => t > 0.22).sort((x, y) => y[1] - x[1]), hold = grabs.reduce((s, [, t]) => s + t, 0)
  if (a.dir < 0) parts.push('Switch')
  const right = a.spin < 0, front = right === !!r.goofy === (a.dir > 0)
  if (sp >= 180) parts.push(front ? 'Frontside' : 'Backside')
  if (fl) parts.push((fl > 1 ? ['', '', 'Double ', 'Triple '][Math.min(3, fl)] : '') + (sp >= 360 ? 'Cork' : a.flip > 0 ? 'Frontflip' : 'Backflip')); if (sp >= 180) parts.push(String(sp)); if (grabs[0]) parts.push(grabs[0][0])
  const height = Math.max(0, a.height ?? 0); if (!sp && !fl && !grabs.length) { if (height < 0.9 && a.time < 0.75) return null; parts.push(plain(a)) }
  const base = 40 * a.time * a.time * 1.6 + height * 30 + sp * 0.55 + fl * 260 + Math.min(hold, 1.6) * 190 + (a.cliff ?? 0) * 26, off = Math.abs(Math.abs(a.spin) - sp) / 90
  const style = clamp(clean * (1 - 0.45 * off) + Math.min(hold / Math.max(0.5, a.time), 0.8) * 0.25, 0.05, 1.2); return { name: parts.join(' '), score: Math.round(base * (0.25 + 0.95 * style)), style, clean, time: a.time, height, dist: a.dist, spin: sp, flip: fl, lost: a.lost ?? 0, rough: a.rough ?? 0, cliff: a.cliff ?? 0, from: a.from?.name }
}
export function scoreRail(R, off, r) { const n = Math.abs(R.press) > 0.5 ? (R.press > 0 ? 'Nose press' : 'Tail press') : off > 0.62 ? (R.t > 0.9 && R.rail.kind === 'box' ? 'Boardslide' : 'Boardslide') : off > 0.3 ? 'Smith' : '50-50', m = Math.abs(R.sp) * R.t; void r; return { name: n, score: Math.round(30 + m * (off > 0.5 ? 22 : 13) * (R.rail.kind === 'round' ? 1.3 : 1)), style: 1, clean: 1, time: R.t, rail: true, dist: m } }
