// Reads the poses in src/data and writes the boxes the simulation uses. Run after changing any pose: npm run bake
import fs from 'node:fs'
const out = new URL('../src/data/boxes.gen.json', import.meta.url); if (!fs.existsSync(out)) fs.writeFileSync(out, '{}')
const { ROSTER, COMP, system } = await import('../src/data/roster.js'), { bake } = await import('../src/anim/boxes.js')
export const make = () => JSON.stringify(Object.fromEntries(ROSTER.map((d) => [d.id, bake(d, system, COMP[d.id])])))
const s = make(); fs.writeFileSync(out, s); console.log(`${ROSTER.length} fighters, ${(s.length / 1024).toFixed(0)} KB of boxes`)
