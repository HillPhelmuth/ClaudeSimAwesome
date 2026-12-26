// Controls shared by every screen. Arrow keys and a controller move between anything marked data-nav.
export const Choice = ({ label, value, options, onChange, note }) => (
  <div className="field"><div className="f-top"><span>{label}</span>{note && <em>{note}</em>}</div><div className="seg" role="radiogroup" aria-label={label}>{options.map(([v, t]) => <button key={v} data-nav role="radio" aria-checked={v === value} className={v === value ? 'on' : ''} onClick={() => onChange(v)}>{t}</button>)}</div></div>)
export const Slide = ({ label, value, min, max, step = 0.01, onChange, show = (v) => v }) => (
  <label className="field"><div className="f-top"><span>{label}</span><em>{show(value)}</em></div><input data-nav type="range" min={min} max={max} step={step} value={value} style={{ '--v': (value - min) / (max - min) }} onChange={(e) => onChange(+e.target.value)} /></label>)
export const Toggle = ({ label, value, onChange, note }) => (
  <button data-nav className="toggle" role="switch" aria-checked={!!value} onClick={() => onChange(!value)}><span>{label}{note && <small>{note}</small>}</span><i className={value ? 'on' : ''} /></button>)
