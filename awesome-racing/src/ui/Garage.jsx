import { useEffect, useRef, useState } from 'react'
import { CARS, ENGINES, KITS, RIMS, TYRES } from '../cars/specs.js'
import { DESIGNS, FINISH, FONTS, LOGOS, SHAPES, SIDES, layer, limits, natural } from '../cars/livery.js'
import { Choice, Slide, Toggle } from './fields.jsx'

const TABS = ['Car', 'Engine', 'Body', 'Wheels', 'Setup', 'Paint', 'Livery'], RIMMASS = (m) => (m ? `${m > 0 ? '+' : '−'}${Math.abs(m)} kg each` : 'Standard weight')
const Card = ({ on, name, meta, note, onClick }) => <button data-nav className={`card${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}><b>{name}</b><em>{meta}</em><small>{note}</small></button>
const Colour = ({ label, value, onStart, onChange }) => <label className="colour"><input data-nav type="color" value={value} onFocus={onStart} onChange={(e) => onChange(e.target.value)} /><span>{label}</span></label>
const way = (a, b) => (v) => (Math.abs(v) < 0.03 ? 'Standard' : `${Math.round(Math.abs(v) * 100)}% ${v < 0 ? a : b}`)

// what the build does, timed by the simulation, and how far it is from the standard car
function Figures({ shop, units }) {
  const [now, was] = shop.figures(), mph = units === 'mph', v = mph ? 0.6214 : 1, one = (label, a, b, unit, digits, good) => { const d = a - b, show = Math.abs(d) >= 0.5 * 10 ** -digits; return <div key={label}><dt>{label}</dt><dd>{a.toFixed(digits)}<span>{unit}</span>{show && <i className={(d > 0) === good ? 'up' : 'down'}>{d > 0 ? '+' : '−'}{Math.abs(d).toFixed(digits)}</i>}</dd></div> }
  return <dl className="figures">{[one('Power', now.power, was.power, 'hp', 0, true), one('Weight', now.mass, was.mass, 'kg', 0, false), one('0 to 100 km/h', now.sprint, was.sprint, 's', 1, false), one('Top speed', now.top * v, was.top * v, mph ? 'mph' : 'km/h', 0, true), one('100 km/h to rest', now.brake, was.brake, 'm', 1, false), one('Downforce at 200', now.down, was.down, 'kg', 0, true)]}</dl>
}

export function Garage({ game, go }) {
  const shop = game.shop, o = game.o, c = game.mine(), car = CARS[o.car], [tab, setTab] = useState('Car')
  useEffect(() => { shop.open(); return () => shop.close() }, [shop])
  const show = (t) => { setTab(t); shop.view(t) }
  return (<section className="panel wide garage"><header><h2>{car.name}</h2><button data-nav className="back" onClick={() => go('main')}>Back</button></header>
    <div className="tabs">{TABS.map((t, i) => <button key={t} data-nav={i ? '' : 'first'} className={t === tab ? 'on' : ''} onClick={() => show(t)}>{t}</button>)}</div>
    <div className="body">
      {tab === 'Car' && Object.entries(CARS).map(([k, q]) => <Card key={k} on={k === o.car} name={q.name} meta={`${q.year}`} note={`${q.kind}. ${ENGINES[game.mine(k).engine].name}`} onClick={() => shop.car(k)} />)}
      {tab === 'Engine' && <>{car.engines.map((k) => { const e = ENGINES[k]; return <Card key={k} on={k === c.engine} name={e.name} meta={`${e.hp} hp`} note={`${e.note}${e.mass ? `. ${e.mass > 0 ? '+' : '−'}${Math.abs(e.mass)} kg` : ''}`} onClick={() => shop.engine(k)} /> })}<button data-nav className="plain" onClick={() => shop.rev()}>Rev it</button></>}
      {tab === 'Body' && Object.entries(KITS).map(([k, q]) => <Card key={k} on={k === c.kit} name={q.name} meta={q.mass ? `+${q.mass} kg` : 'No extra weight'} note={q.note} onClick={() => shop.fit({ kit: k })} />)}
      {tab === 'Wheels' && Object.entries(RIMS).map(([k, q]) => <Card key={k} on={k === c.rim} name={q.name} meta={RIMMASS(q.mass)} note={q.note} onClick={() => shop.fit({ rim: k })} />)}
      {tab === 'Setup' && <>
        <Choice label="Tyres" value={o.event.tyre} options={[['auto', 'Suit the weather'], ...Object.entries(TYRES).map(([k, t]) => [k, t.name])]} note={TYRES[o.event.tyre]?.note ?? 'Picked when you start'} onChange={(tyre) => game.setEvent({ tyre })} />
        {[['spring', 'Springs', 'softer', 'stiffer'], ['bar', 'Balance in corners', 'towards understeer', 'towards oversteer'], ['bias', 'Brake balance', 'to the rear', 'to the front'], ['wing', 'Rear wing angle', 'flatter', 'steeper'], ['final', 'Gearing', 'longer', 'shorter'], ['pressure', 'Tyre pressure', 'lower', 'higher']].map(([k, label, a, b]) => <Slide key={k} label={label} value={c.setup[k]} min={-1} max={1} step={0.05} show={way(a, b)} onChange={(v) => shop.setup({ [k]: v })} />)}
        <button data-nav className="plain" onClick={() => shop.setup({ spring: 0, bar: 0, bias: 0, wing: 0, final: 0, pressure: 0 })}>Back to standard</button></>}
      {tab === 'Paint' && <Paint shop={shop} p={c.paint} coupe={o.car === 'coupe'} />}
      {tab === 'Livery' && <Livery shop={shop} c={c} name={car.name} />}
    </div><footer><Figures shop={shop} units={o.units} /></footer></section>)
}

const TONES = ['#ae1016', '#d8d8da', '#17181b', '#20509f', '#0f5a3a', '#e07a10', '#e3c31c', '#5d6a72', '#5a1d6e', '#7fb7c9', '#8a5a34', '#f1ece0']
function Paint({ shop, p, coupe }) {
  const start = () => shop.mark(), set = (k) => (v) => shop.paint({ [k]: v }, true)
  return (<><div className="field"><div className="f-top"><span>Body colour</span></div><div className="tones">{TONES.map((t) => <button key={t} data-nav aria-label={`Colour ${t}`} className={t === p.base ? 'on' : ''} style={{ background: t }} onClick={() => shop.paint({ base: t })} />)}<input data-nav type="color" aria-label="Any colour" value={p.base} onFocus={start} onChange={(e) => shop.paint({ base: e.target.value }, true)} /></div></div>
    <Choice label="Finish" value={p.finish} options={Object.entries(FINISH).map(([k, f]) => [k, f[0]])} onChange={(finish) => shop.paint({ finish })} />
    <div className="colours">{p.finish === 'pearl' && <Colour label="Edge tint" value={p.tint} onStart={start} onChange={set('tint')} />}{!coupe && <Colour label="Second colour" value={p.second} onStart={start} onChange={set('second')} />}<Colour label="Wheels" value={p.rim} onStart={start} onChange={set('rim')} /><Colour label="Brakes and engine" value={p.caliper} onStart={start} onChange={set('caliper')} /><Colour label="Seats" value={p.leather} onStart={start} onChange={set('leather')} /></div>
    <Toggle label="Carbon fibre trim" value={p.carbon} onChange={(carbon) => shop.paint({ carbon })} /></>)
}

const title = (l) => (l.k === 'text' ? `“${l.s}”` : l.k === 'logo' ? LOGOS[l.s][0] : SHAPES[l.s][0])
function Livery({ shop, c, name }) {
  const L = c.layers, l = L[shop.sel], file = useRef(null), [a, setA] = useState('#f1ece0'), [b, setB] = useState('#ff5a2c'), [n, setN] = useState('27'), [who, setWho] = useState('You'), [bad, setBad] = useState('')
  const slide = (label, k, min, max, step, show) => <Slide label={label} value={l[k]} min={min} max={max} step={step} show={show} onChange={(v) => shop.slide(k, { [k]: v })} />
  const cm = (v) => `${Math.round(v * 100)} cm`, size = (h) => shop.slide('size', { h: +h.toFixed(3), w: +((l.w * h) / l.h).toFixed(3) })
  const read = async (f) => { setBad(''); if (f) try { shop.import(await f.text()) } catch (e) { setBad(e instanceof SyntaxError ? 'That file could not be read' : e.message) } }
  return (<>
    <div className="field"><div className="f-top"><span>Start from a design</span><em>Replaces the layers below</em></div><div className="seg">{Object.entries(DESIGNS).map(([k, d]) => <button data-nav key={k} onClick={() => shop.design(k, a, b, n, who)}>{d[0]}</button>)}</div>
      <div className="colours"><Colour label="First" value={a} onChange={setA} /><Colour label="Second" value={b} onChange={setB} /><label className="word short"><span>Number</span><input data-nav value={n} maxLength={3} onChange={(e) => setN(e.target.value)} /></label><label className="word"><span>Name</span><input data-nav value={who} maxLength={18} onChange={(e) => setWho(e.target.value)} /></label></div></div>
    <div className="field"><div className="f-top"><span>Layers</span><em>Drag them on the car, scroll to resize, Shift and scroll to turn</em></div>
      <div className="seg"><button data-nav onClick={() => shop.add(layer({ s: 'swoosh', c: a, h: 0.3 }))}>Add shape</button><button data-nav onClick={() => shop.add(layer({ k: 'text', s: 'Text', h: 0.16, c: a }))}>Add text</button><button data-nav onClick={() => shop.add(layer({ k: 'logo', s: 'oren', h: 0.12, c: a, y: 0.4 }))}>Add sponsor</button></div>
      <ol className="layers">{L.map((q, i) => i).reverse().map((i) => { const q = L[i]; return <li key={i} className={i === shop.sel ? 'on' : ''}><button data-nav className="pick" onClick={() => shop.pick(i)}><i style={{ background: q.c }} />{title(q)}<em>{SIDES[q.on]}</em></button><button aria-label="Move up" disabled={i === L.length - 1} onClick={() => shop.shift(i, 1)}>↑</button><button aria-label="Move down" disabled={!i} onClick={() => shop.shift(i, -1)}>↓</button><button aria-label="Copy" onClick={() => shop.twin(i)}>Copy</button><button aria-label="Delete" onClick={() => shop.remove(i)}>Delete</button></li> })}{!L.length && <li className="none">No layers yet</li>}</ol></div>
    {l && <div className="edit">
      {l.k === 'shape' && <Choice label="Shape" value={l.s} options={Object.entries(SHAPES).map(([k, s]) => [k, s[0]])} onChange={(s) => shop.change({ s, w: +(l.h * natural({ ...l, s })).toFixed(3) })} />}{l.k === 'logo' && <Choice label="Sponsor" value={l.s} options={Object.entries(LOGOS).map(([k, s]) => [k, s[0]])} onChange={(s) => shop.change({ s, w: +(l.h * natural({ ...l, s })).toFixed(3) })} />}
      {l.k === 'text' && <><label className="word"><span>Text</span><input data-nav value={l.s} maxLength={24} onChange={(e) => { const s = e.target.value; shop.change({ s, w: +Math.max(0.05, l.h * natural({ ...l, s })).toFixed(3) }, 1, true) }} /></label><Choice label="Lettering" value={l.f} options={FONTS.map((f, i) => [i, f[0]])} onChange={(f) => shop.change({ f, w: +(l.h * natural({ ...l, f })).toFixed(3) })} /></>}
      <Choice label="Where" value={l.on} options={Object.entries(SIDES)} onChange={(on) => shop.change({ on })} /><div className="colours"><Colour label="Colour" value={l.c} onStart={() => shop.mark()} onChange={(v) => shop.change({ c: v }, 1, true)} /></div>
      <Slide label="Size" value={l.h} min={0.03} max={1.5} step={0.005} show={cm} onChange={size} />{slide('Width', 'w', 0.03, 5.2, 0.01, cm)}{slide('Turn', 'r', -180, 180, 1, (v) => `${v}°`)}{slide('Slant', 'sk', -1.2, 1.2, 0.05, (v) => (v ? `${Math.round(v * 45)}°` : 'None'))}{slide('Forward and back', 'x', limits(l.on)[0], limits(l.on)[1], 0.01, cm)}{slide(l.on === 'top' ? 'Left and right' : 'Height', 'y', limits(l.on)[2], limits(l.on)[3], 0.01, cm)}{slide('Opacity', 'a', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`)}
      {['top', 'front', 'rear'].includes(l.on) && <Toggle label="Mirror to the other side" value={l.m} onChange={(m) => shop.change({ m })} />}</div>}
    <div className="seg"><button data-nav disabled={!shop.past.length} onClick={() => shop.undo()}>Undo</button><button data-nav onClick={() => shop.export(`${name} ${n}`)}>Save to a file</button><button data-nav onClick={() => file.current.click()}>Open a file</button><input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { read(e.target.files[0]); e.target.value = '' }} /></div>{bad && <p className="bad" role="alert">{bad}</p>}
  </>)
}
