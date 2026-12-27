import { KEYS } from '../sim/level.js'

// Weapon silhouettes, drawn to read at the size of a thumbnail.
const GUNS = [null,
  'M4 14h26v-4h22v5h-22v5H18l-3 12H6l3-12H4zM16 6h10v8H16z', 'M2 20l12-8h40v5h-38v2h38v5H20l-6 4-8 6H2z', 'M4 9h20v-3h30v3h6v3h-6v3h6v3h-6v3H24v-2h-6l-2 13H7l2-13H4z',
  'M2 9h52l6-3v18l-6-3H34l-2 11h-7l1-11H16l-2 11H7l1-11H2z', 'M4 13h16l3-5h3l1 3h33v3H28v3h32v3H27l-1 3h-3l-3-4h-5l-2 13H6l2-13H4z', 'M2 12h16V5h44v3H30v3h34v3H30v3h34v3H30v3h32v3H18v-4h-5l-2 12H4l2-12H2z']
export const GunIcon = ({ i, ...p }) => <svg viewBox="0 0 66 36" {...p}><path d={GUNS[i]} fill="currentColor" /></svg>
export const KeyIcon = ({ k, ...p }) => (
  <svg viewBox="0 0 32 32" {...p}><g fill={KEYS[k][1]} stroke="#0e0b14" strokeWidth="1.6" strokeLinejoin="round">
    {k === 'cog' && <path d="M14 1h4l1 4 3 1 4-2 2 3-2 4 1 3 4 1v3l-4 1-1 3 2 4-3 3-4-2-3 1-1 4h-4l-1-4-3-1-4 2-3-3 2-4-1-3-4-1v-3l4-1 1-3-2-4 3-3 4 2 3-1zM16 11a5 5 0 100 10 5 5 0 000-10z" fillRule="evenodd" />}
    {k === 'moon' && <path d="M19 2A14 14 0 1 0 30 20 11.5 11.5 0 0 1 19 2z" />}
    {k === 'eye' && <path d="M1 16C8 5 24 5 31 16 24 27 8 27 1 16zm15-6a6 6 0 100 12 6 6 0 000-12zm0 4a2 2 0 110 4 2 2 0 010-4z" fillRule="evenodd" />}
  </g></svg>
)
