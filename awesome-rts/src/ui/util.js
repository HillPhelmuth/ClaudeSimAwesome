import { FACTIONS, PLAYABLE } from '../content/factions.js'

export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`
export const HQ = { foundry: 'b:furnace', drift: 'b:hearth', bloom: 'b:heart' }
export const heroOf = (f, h) => (FACTIONS[f].heroes.includes(h) ? h : FACTIONS[f].heroes[0])
export const anyFaction = (f) => (f === 'any' ? PLAYABLE[Math.floor(Math.random() * 3)] : f)
export const newSeed = () => 1 + Math.floor(Math.random() * 2e9)
export const copyText = async (t) => { try { await navigator.clipboard.writeText(t); return true } catch { return false } }
