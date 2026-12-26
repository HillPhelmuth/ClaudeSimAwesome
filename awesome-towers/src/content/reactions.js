// Element reactions as data. `el` is what just hit, `has` is the status it meets. First match wins, so order matters.
// Effects are read by sim/elements.js: set (statuses in seconds), clear, burst (area hit), zone, conduct, text.
export const REACTIONS = [
  { id: 'crack', el: 'fire', has: 'frozen', clear: ['frozen', 'chill'], set: { crack: 7, wet: 3 }, text: 'ARMOR CRACK' },
  { id: 'steam', el: 'fire', has: 'wet', clear: ['wet'], zone: { type: 'steam', r: 2.6, life: 4 }, text: 'STEAM' },
  { id: 'ignite', el: 'fire', has: 'oil', clear: ['oil'], set: { burn: 7 }, burnDps: 24, burst: { r: 2.2, dmg: 18, el: 'fire' }, text: 'IGNITE' },
  { id: 'douse', el: 'water', has: 'burn', clear: ['burn'], zone: { type: 'steam', r: 2.6, life: 4 }, text: 'STEAM' },
  { id: 'flare', el: 'oil', has: 'burn', set: { burn: 7 }, burnDps: 24, burst: { r: 2.6, dmg: 26, el: 'fire' }, text: 'FLARE-UP' },
  { id: 'flashfreeze', el: 'cold', has: 'wet', clear: ['wet'], set: { frozen: 3.2 }, text: 'FROZEN' },
  { id: 'thaw', el: 'cold', has: 'burn', clear: ['burn'], text: '' },
  { id: 'conduct', el: 'shock', has: 'wet', conduct: { r: 5.5, dmg: 30, stun: 0.9 }, text: 'CONDUCT' },
  { id: 'flashfire', el: 'shock', has: 'oil', clear: ['oil'], set: { burn: 5 }, burnDps: 24, burst: { r: 3, dmg: 34, el: 'fire' }, text: 'FLASH FIRE' },
]
// What an element does when nothing reacts.
export const PLAIN = {
  oil: { set: { oil: 8 } }, water: { set: { wet: 7 } }, shock: { set: { stun: 0.25 } },
  fire: { set: { burn: 3 }, burnDps: 9 }, cold: { chill: true },
}
// Frozen + a heavy melee hit. Kept with the others so every combo is tuned in one place.
export const SHATTER = { bonus: 90, mult: 1.6, r: 3.4, dmg: 55, text: 'SHATTER' }
// Floor surfaces: [what is there][what arrives] -> new surface, with optional side effects.
export const SURFACE = {
  oil: { fire: { to: 'fire', life: 7 }, shock: { to: 'fire', life: 7 }, water: { to: 'oil' }, cold: { to: 'oil' } },
  water: { cold: { to: 'ice', life: 9 }, fire: { to: null, steam: true }, shock: { to: 'water', conduct: true }, oil: { to: 'oil', life: 14 } },
  ice: { fire: { to: 'water', life: 6 }, water: { to: 'ice', life: 9 }, oil: { to: 'oil', life: 14 } },
  fire: { water: { to: null, steam: true }, cold: { to: null }, oil: { to: 'fire', life: 7 } },
}
export const SURFACE_LIFE = { oil: 14, water: 9, ice: 8, fire: 4 }
