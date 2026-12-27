import { DEFAULT_BINDS } from './input.js'

const KEY = 'cinder-psalm.v1'
export const FRESH = {
  // gears[i]: what you carried into level i on this run. reached: furthest level opened.
  run: null, difficulty: 'normal', reached: 0, best: {}, gears: {}, seen: {},
  opt: { quality: 'high', adaptive: true, fov: 100, sens: 1, padSens: 1, invertY: false, shake: 1, flashes: false, blood: true, stop: true, hints: true, assist: true, rumble: true, master: 0.8, sfx: 0.9, music: 0.6, binds: DEFAULT_BINDS },
}
export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}'), o = s.opt ?? {}
    const binds = Object.fromEntries(Object.entries(DEFAULT_BINDS).map(([k, v]) => [k, Array.isArray(o.binds?.[k]) && o.binds[k].every((c) => typeof c === 'string') ? o.binds[k] : v]))
    return { ...structuredClone(FRESH), ...s, opt: { ...structuredClone(FRESH.opt), ...o, binds } }
  } catch { return structuredClone(FRESH) }
}
export function writeSave(s) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: play on without saving */ } }
export const wipeSave = () => { try { localStorage.removeItem(KEY) } catch { /* nothing to remove */ } }
// Better time only counts as a record on its own; kills and secrets keep their best separately.
export function record(s, id, r) { const b = s.best[id]; s.best[id] = { time: Math.min(b?.time ?? Infinity, r.time), kills: Math.max(b?.kills ?? 0, r.kills), total: r.total, secrets: Math.max(b?.secrets ?? 0, r.secrets), of: r.of, deaths: Math.min(b?.deaths ?? Infinity, r.deaths) }; return { time: !b || r.time < b.time } }
