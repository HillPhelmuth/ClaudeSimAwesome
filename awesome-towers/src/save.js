import { ITEM_IDS } from './content/items.js'

const KEY = 'hollowspire.v1'
const FRESH = { owned: [], equip: [], cls: 'ranger', cleared: {}, best: {}, tips: {}, opt: { quality: 'high', adaptive: true, fov: 70, sens: 1, invertY: false, shake: 1, master: 0.8, sfx: 0.9, music: 0.55, numbers: true, tips: true, difficulty: 'normal' } }
export function loadSave() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? '{}')
    return { ...structuredClone(FRESH), ...s, owned: (s.owned ?? []).filter((i) => ITEM_IDS.includes(i)), equip: (s.equip ?? []).filter((i) => ITEM_IDS.includes(i)).slice(0, 4), opt: { ...FRESH.opt, ...s.opt } }
  } catch { return structuredClone(FRESH) }
}
export function writeSave(s) { try { localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* private mode: play on without saving */ } }
export const wipeSave = () => { try { localStorage.removeItem(KEY) } catch { /* nothing to remove */ } }
