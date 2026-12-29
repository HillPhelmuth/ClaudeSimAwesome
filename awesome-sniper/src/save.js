// What is kept between visits: settings, keys, how each rifle is zeroed, what was packed, and the best result on every contract.
import { DEFAULT_BINDS } from './input.js'
import { fixPack, PACK } from './sim/kit.js'

const KEY = 'cold-bore.v1'
export const FRESH = {
  reached: 0, best: {}, packs: {}, zeros: {}, taught: false, seen: {}, tally: { shots: 0, hits: 0, far: 0 },
  opt: { help: 'spotter', quality: 'medium', adaptive: true, fov: 62, sens: 1, scopeSens: 1, padSens: 1, invertY: false, holdScope: false, blood: true, bulletCam: 'key', hud: true, captions: true, voices: false, rumble: true, shake: 1, master: 0.8, sfx: 1, ambient: 0.9, binds: DEFAULT_BINDS },
}
const num = (v, a, b, d) => (typeof v === 'number' && v >= a && v <= b ? v : d), copy = (o) => structuredClone(o)
export function clean(raw) {
  const f = copy(FRESH), s = raw && typeof raw === 'object' ? raw : {}, o = s.opt ?? {}, q = f.opt; for (const [k, v] of Object.entries(q)) if (k !== 'binds' && typeof o[k] === typeof v) q[k] = o[k]
  q.fov = num(q.fov, 50, 85, 62); for (const k of ['sens', 'scopeSens', 'padSens']) q[k] = num(q[k], 0.1, 5, 1); for (const k of ['master', 'sfx', 'ambient']) q[k] = num(q[k], 0, 1, FRESH.opt[k]); if (!['spotter', 'guided', 'raw'].includes(q.help)) q.help = 'spotter'; if (!['low', 'medium', 'high'].includes(q.quality)) q.quality = 'medium'; if (!['off', 'key', 'all'].includes(q.bulletCam)) q.bulletCam = 'key'
  q.binds = Object.fromEntries(Object.entries(DEFAULT_BINDS).map(([k, v]) => [k, Array.isArray(o.binds?.[k]) && o.binds[k].every((c) => typeof c === 'string') ? o.binds[k] : v])); f.reached = num(s.reached, 0, 5, 0); f.taught = !!s.taught; f.seen = s.seen && typeof s.seen === 'object' ? s.seen : {}; if (s.best && typeof s.best === 'object') for (const [k, b] of Object.entries(s.best)) if (b && typeof b.time === 'number') f.best[k] = b
  if (s.packs && typeof s.packs === 'object') for (const [k, p] of Object.entries(s.packs)) f.packs[k] = fixPack({ ...PACK, ...p }); if (s.zeros && typeof s.zeros === 'object') for (const [k, z] of Object.entries(s.zeros)) if (Array.isArray(z) && z.length === 2 && z.every((v) => Number.isFinite(v) && Math.abs(v) < 20)) f.zeros[k] = z
  if (s.tally) for (const k of Object.keys(f.tally)) f.tally[k] = num(s.tally[k], 0, 1e9, 0); return f
}
export function loadSave() { try { return clean(JSON.parse(localStorage.getItem(KEY) ?? '{}')) } catch { return copy(FRESH) } }
export function writeSave(s) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: play on without saving */ } }
export function wipeSave() { try { localStorage.removeItem(KEY) } catch { /* nothing to remove */ } }
// a finished contract. Fewer shots and a cleaner exit each keep their own best
export function record(s, id, r) { const b = s.best[id]; s.best[id] = { time: Math.min(b?.time ?? Infinity, r.time), shots: Math.min(b?.shots ?? Infinity, r.shots), ghost: !!(b?.ghost || r.ghost), far: Math.max(b?.far ?? 0, r.far), help: r.help }; return { time: !b || r.time < b.time, shots: !b || r.shots < b.shots } }
// each rifle and scope pair keeps the zero you gave it; until then the armourer's is a little off
export function zeroOf(s, rifle, scope) { const k = `${rifle}/${scope}`; if (s.zeros[k]) return s.zeros[k]; let h = 7; for (const c of k) h = (h * 31 + c.charCodeAt(0)) % 9973; const a = (h / 9973) * 6.283, d = 0.7 + ((h % 97) / 97) * 0.6; return [Math.cos(a) * d, Math.sin(a) * d] }
