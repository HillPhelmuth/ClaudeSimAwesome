import l1 from './l1.js'
import l2 from './l2.js'
import l3 from './l3.js'
import l4 from './l4.js'
import l5 from './l5.js'
import yard from './yard.js'

export const LEVELS = [l1, l2, l3, l4, l5]
const EXTRA = [yard]
export const levelById = (id) => [...LEVELS, ...EXTRA].find((l) => l.id === id) ?? yard
