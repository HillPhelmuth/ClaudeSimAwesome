// The wordmark: square-cut letters like routed trail signs, sliced by one carved line that runs on through the whole interface.
import { useId } from 'react'

// each letter is drawn with one thick stroke in a box 100 high: [width, path]
const L = {
  A: [74, 'M4 104 L37 -8 L70 104 M20 70 H54'], W: [104, 'M4 -4 L27 104 L52 20 L77 104 L100 -4'], E: [54, 'M54 12 H12 V88 H54 M12 50 H46'], S: [58, 'M52 12 H25 L12 25 V38 L24 50 H34 L46 62 V75 L33 88 H6'],
  O: [64, 'M26 12 H38 L52 26 V74 L38 88 H26 L12 74 V26 Z'], M: [82, 'M12 104 V-4 L41 62 L70 -4 V104'], N: [68, 'M12 104 V-4 L56 104 V-4'], B: [60, 'M12 50 H38 L48 60 V78 L38 88 H12 V12 H36 L46 22 V40 L36 50'], R: [62, 'M12 104 V12 H37 L49 24 V44 L37 56 H12 M31 56 L54 104'], D: [64, 'M12 12 H36 L52 28 V72 L36 88 H12 Z'],
}
const row = (word, gap = 11) => { let x = 0; const out = [...word].map((c) => { const [w, d] = L[c], g = { x, d }; x += w + gap; return g }); return { out, w: x - gap } }
const TOP = row('AWESOME'), LOW = row('SNOWBOARD'), W = TOP.w, K = W / LOW.w, H = 100 + 15 + 100 * K, SLANT = 9
// the carve: in from the left, one long turn through both words, out to the right
const CUT = `M-60 ${H * 0.9} C ${W * 0.12} ${H * 0.98}, ${W * 0.2} ${H * 0.38}, ${W * 0.42} ${H * 0.47} S ${W * 0.7} ${H * 0.86}, ${W * 0.86} ${H * 0.42} S ${W * 1.02} ${H * 0.1}, ${W + 70} ${H * 0.16}`
export function Mark({ k = 1, className = '' }) {
  const id = useId().replaceAll(':', '')
  return <div className={`mark ${className}`} role="heading" aria-level="1" aria-label="Awesome Snowboard"><svg viewBox={`-26 -6 ${W + 66} ${H + 12}`} aria-hidden="true">
    <defs><clipPath id={`t${id}`}><rect x="-9" y="0" width={W + 18} height="100" /></clipPath><clipPath id={`l${id}`}><rect x="-9" y="0" width={LOW.w + 18} height="100" /></clipPath><mask id={`m${id}`} maskUnits="userSpaceOnUse" x="-80" y="-20" width={W + 160} height={H + 40}><rect x="-80" y="-20" width={W + 160} height={H + 40} fill="#fff" /><path d={CUT} fill="none" stroke="#000" strokeWidth="13" /></mask></defs>
    <g mask={`url(#m${id})`} fill="none" stroke="currentColor" strokeWidth="24" strokeMiterlimit="12">
      <g transform={`translate(${SLANT * 1.6} 0) skewX(-${SLANT})`}><g clipPath={`url(#t${id})`}>{TOP.out.map((g, i) => <path key={i} d={g.d} transform={`translate(${g.x} 0)`} />)}</g><g transform={`translate(0 115) scale(${K})`} clipPath={`url(#l${id})`}>{LOW.out.map((g, i) => <path key={i} d={g.d} transform={`translate(${g.x} 0)`} />)}</g></g>
    </g><path className="cut" d={CUT} pathLength="1" fill="none" strokeWidth="5.5" style={{ strokeDashoffset: 1 - k }} /></svg></div>
}
