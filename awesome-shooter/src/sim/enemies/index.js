import { kill } from '../anatomy.js'
import bellfounder from './bellfounder.js'
import bellringer from './bellringer.js'
import cantor from './cantor.js'
import censer from './censer.js'
import deacon from './deacon.js'
import lector from './lector.js'
import martyr from './martyr.js'
import mother from './mother.js'
import penitent from './penitent.js'
import ratchet from './ratchet.js'
import seraph from './seraph.js'

export const DEFS = {}
const all = { penitent, ratchet, cantor, censer, lector, seraph, deacon, martyr, bellringer, bellfounder, mother }
for (const id in all) DEFS[id] = { id, ...all[id]((...a) => kill(...a)) }
