import { useEffect, useRef } from 'react'
import { CLASSES } from '../content/classes.js'
import { ENEMIES } from '../content/enemies.js'
import { num } from './format.js'
import { drawMini } from './minimap.js'

const Bar = ({ k, cls = '', children }) => <div className={'bar ' + cls}><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, k))})` }} />{children}</div>
export const Key = ({ children }) => <kbd>{children}</kbd>
const Skill = ({ k, name, cd, max }) => <div className={'skill' + (cd > 0 ? ' wait' : '')}><Key>{k}</Key><span>{name}</span>{cd > 0 && <b>{Math.ceil(cd)}</b>}<i style={{ transform: `scaleY(${Math.min(1, cd / max)})` }} /></div>

export function Stats({ v, slim }) {
  if (v.none) return slim ? null : <p>{v.none}</p>
  const cells = [['Damage', num(v.dmg)], ['Fire rate', v.perSec ? <>{num(v.perSec)}<i>/s</i></> : v.when], ['Range', v.range ? <>{v.range}<i> m</i></> : 'Contact'], ['DPS', v.dps ? num(v.dps) : '–']]
  return <><dl className="tstats">{cells.map(([k, x]) => <div key={k}><dt>{k}</dt><dd className={typeof x === 'string' && x.length > 6 ? 'long' : ''}>{x}</dd></div>)}</dl>{!slim && <p className="hits">{v.hits}</p>}</>
}
const SURF = { floor: 'floor', wall: 'wall', ceil: 'ceiling' }

const TIPS = [
  { id: 'build', on: (s) => s.phase === 'build' && s.wave === 1 && !s.pick && !s.stats.built, t: <>Press <Key>1</Key> to <Key>6</Key> to pick a tower, then click to place it. The arrows show where enemies will walk.</> },
  { id: 'fuse', on: (s) => s.phase === 'build' && s.stats.built > 0 && !s.stats.merges, t: <>Some towers <b>fuse</b> when placed side by side. The preview names the result before you click. <Key>Z</Key> undoes anything.</> },
  { id: 'ready', on: (s) => s.phase === 'build' && s.stats.built > 2 && s.wave === 1, t: <>Happy with it? <Key>G</Key> starts the wave. There is no timer.</> },
  { id: 'slam', on: (s) => s.phase === 'combat' && s.wave === 1 && !s.stats.slams, t: <>Jump, then <Key>C</Key> to slam. Slams launch enemies, set off totems and make cannons fire where you aim.</> },
  { id: 'move', on: (s) => s.phase === 'combat' && s.wave === 1, t: <><Key>Shift</Key> dashes, <Key>F</Key> grapples, hold <Key>Space</Key> in the air to glide.</> },
  { id: 'hero', on: (s) => s.phase === 'build' && s.wave === 2, t: <><Key>H</Key> swaps class. Towers stay, so one defense can mix all four classes.</> },
  { id: 'hazard', on: (s) => s.phase === 'combat' && s.wave >= 2 && !s.stats.hazards && s.hazards.length, t: <>Glowing rings mark things you can set off. Shoot one when a group is under it.</> },
  { id: 'repair', on: (s) => s.phase === 'combat' && s.near && s.near.hp < 0.7, t: <>Hold <Key>E</Key> near a damaged tower to repair it. Click when the marker is in the gold zone for a big burst.</> },
]

export function Hud({ s, thumbs, game, tips, seen, onTip }) {
  const mini = useRef(null)
  useEffect(() => { if (mini.current && game.w) drawMini(mini.current, game) }, [s, game])
  const h = s.hero, C = CLASSES[h.cls], g = s.ghost, look = !g && (s.look ?? s.near), fight = s.phase === 'combat', tip = tips && s.mode === 'play' && TIPS.find((t) => !seen[t.id] && t.on(s))
  useEffect(() => { if (!tip) return; const k = setTimeout(() => onTip(tip.id), 14000); return () => clearTimeout(k) }, [tip, onTip])
  return <div className={'hud' + (s.mode !== 'play' ? ' dim' : '')} style={{ '--cls': C.color }}>
    <div className="tl">
      <div className={'core' + (s.coreHit ? ' hit' : '') + (s.core < 0.35 ? ' low' : '')}><span>Core</span><Bar k={s.core} cls="corebar" /><b>{Math.ceil(s.core * 100)}%</b></div>
      <div className="purse"><span className="scrap"><i />{s.scrap}</span><span className={'du' + (s.du >= s.duMax - 2 ? ' full' : '')}>{s.du}<em>/{s.duMax} defense</em></span></div>
      {s.phase !== 'loot' && <div className="layout">{s.shifting ? 'The map is shifting' : s.layout}</div>}
    </div>
    <div className="tc">
      <h2>{s.phase === 'build' ? 'Prepare' : 'Wave'} {s.wave}{s.waves && <em> of {s.waves}</em>}</h2>
      {s.phase === 'combat' ? <Bar k={s.left / Math.max(1, s.total)} cls="left"><small>{s.left} left</small></Bar> : s.phase === 'build' && <div className="ready"><Key>{s.pad ? 'D-pad up' : 'G'}</Key> Start wave</div>}
      {s.boss && <div className="boss"><h3>{s.boss.name}</h3><Bar k={s.boss.hp} cls="bossbar" /><div className="pips">{Array.from({ length: s.boss.partMax }, (_, i) => <i key={i} className={i < s.boss.parts ? 'on' : ''} />)}</div></div>}
    </div>
    <div className="tr">
      <canvas ref={mini} width="190" height="190" />
      {s.next && <ul className="next">{s.next.map((n) => <li key={n.type} className={n.boss ? 'big' : ''}><img src={thumbs[n.type]} alt="" /><b>{n.n}</b><span>{ENEMIES[n.type].name}</span></li>)}</ul>}
    </div>
    <div className="bl">
      <div className="who"><img src={thumbs[h.cls]} alt="" /><div><h4>{C.who}<em>{C.name}</em></h4><Bar k={h.hp / h.max} cls={'hp' + (h.hp < h.max * 0.35 ? ' low' : '')}><small>{Math.ceil(h.hp)}</small></Bar><div className="dash">{[0, 1].map((i) => <i key={i} style={{ '--k': Math.max(0, Math.min(1, h.dashes - i)) }} />)}<span>{h.perch ? 'Perched' : h.latch ? 'Holding on' : 'Dash'}</span></div></div></div>
      <div className="skills"><Skill k="Q" name={C.kit.q} cd={h.cdQ} max={C.cdQ} /><Skill k="R" name={C.kit.r} cd={h.cdR} max={C.cdR} /></div>
    </div>
    <div className="bc">
      {g && <div className={'card' + (g.ok ? g.fuse ? ' fuse' : '' : ' no')}>{g.ok && g.fuse ? <><h4>Fuses into {g.fuse.name}</h4><Stats v={g.fuse.stats} /><p>{g.fuse.tip} {g.fuse.act}</p><small>Hold <Key>Alt</Key> to keep them separate</small></> : <><h4>{g.name}{!g.ok && <em>{g.why}</em>}</h4><Stats v={g.stats} />{g.ok && <p>{g.tip} {g.act}</p>}<small><Key>Click</Key> place <Key>Wheel</Key> turn <Key>Right click</Key> cancel</small></>}</div>}
      {!g && s.sel && <div className="card"><h4>{s.sel.name}</h4><Stats v={s.sel.stats} /><small>Aim at a {s.sel.surf.map((x) => SURF[x]).join(' or ')} within reach</small></div>}
      {look && (!fight || look.near) && <div className={'card look' + (fight ? ' slim' : '') + (look.hybrid ? ' fuse' : '')}><h4>{look.name}{look.off > 0 ? <em>Disabled</em> : look.building > 0 ? <em className="ok">Building</em> : look.over > 0 && <em className="ok">Overclocked</em>}</h4><Bar k={look.hp} cls="thp" />{s.look && <Stats v={look.stats} slim={fight} />}{s.look && !fight && <p>{look.act}</p>}<small>{(look.hp < 0.999 || look.off > 0 || look.building > 0) && <><Key>E</Key> {look.building > 0 ? 'build faster' : 'repair'} </>}{s.look && <><Key>X</Key> sell for {look.back} {s.phase === 'build' ? <><Key>V</Key> move</> : h.items.includes('nomad') && <><Key>V</Key> carry</>}</>}</small></div>}
      {s.lever && !g && <div className="card"><h4>{s.lever.name}</h4><p>{s.lever.tip}</p><small><Key>E</Key> pull the lever</small></div>}
      <div className="build">{s.towers.map((t, i) => <button key={t.id} tabIndex={-1} className={(s.pick === t.id ? 'on ' : '') + (t.can ? '' : 'poor ') + (i > 3 ? 'own' : '')}><img src={thumbs[t.id]} alt="" /><Key>{i + 1}</Key><b>{t.cost}</b><span>{t.name}</span></button>)}</div>
    </div>
    <div className="br">{s.phase === 'build' ? <><p><Key>Z</Key> Undo <em>{s.undo || ''}</em></p><p><Key>H</Key> Class and gear</p><p><Key>Tab</Key> Map</p></> : s.hazards.map((z) => <p key={z.id} className={'hz ' + z.state}>{z.name}<em>{z.state === 'cooling' ? Math.ceil(z.cool) + 's' : z.state === 'spent' ? 'used' : z.state}</em></p>)}</div>
    {h.repair != null && <div className="repair"><i className="zone" /><i className="mark" style={{ left: `${h.repair * 100}%` }} /><span>Click in the gold zone</span></div>}
    {h.dead && <div className="down">Back in {Math.max(1, Math.ceil(h.respawn))}</div>}
    <div className="toasts">{s.toasts.map((t) => <div key={t.id} className={'toast ' + t.kind}><h1>{t.title}</h1>{t.sub && <p>{t.sub}</p>}</div>)}</div>
    {tip && <div className="tip">{tip.t}</div>}
  </div>
}
