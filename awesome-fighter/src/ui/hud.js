// The fight display. Plain DOM written once a frame, so React never runs during a match.
import { BAR, BARS, BREAK, F, FB, G, HURT, PH, RULE, SECOND, ST } from '../sim/state.js'
import { byId } from '../data/roster.js'

const el = (c, p, t = 'div') => { const e = document.createElement(t); if (c) e.className = c; p?.append(e); return e }
export class Hud {
  constructor(root) {
    this.root = root; root.innerHTML = ''; root.className = 'hud'; this.S = [0, 1].map((i) => {
      const s = el(`side s${i}`, root), top = el('top', s), face = el('face', top); const img = el('', face, 'img'); img.alt = ''; const bars = el('bars', top), nm = el('nm', bars), name = el('name', nm, 'b'), tag = el('tag', nm, 'span'), pips = el('pips', nm), hp = el('hp', bars), late = el('late', hp), cur = el('cur', hp), sheen = el('sheen', hp); void sheen; const brk = el('brk', bars), bf = el('bf', brk), bl = el('', brk, 'i'); bl.textContent = 'BREAK'
      const combo = el('combo', s), cn = el('cn', combo, 'b'), cl = el('cl', combo, 'span'), cd = el('cd', combo, 'em'), call = el('calls', s), low = el('meter', s), segs = Array.from({ length: BARS }, () => { const q = el('seg', low); return el('fill', q) }), num = el('num', low, 'b'); return { s, img, name, tag, pips, late, cur, bf, brk, combo, cn, cl, cd, call, low, segs, num, face, hp, lateV: 1, comboT: 0, shown: 0 }
    }); const mid = el('clock', root); this.time = el('', mid, 'b'); this.mode = el('', mid, 'span'); this.big = el('big', root); this.net = el('net', root); this.cache = new Map()
  }
  put(k, v, f) { if (this.cache.get(k) !== v) { this.cache.set(k, v); f(v) } }
  setup(cfg, portraits) { this.cfg = cfg; this.cache.clear(); this.S.forEach((q, i) => { const d = byId[cfg.ids[i]]; q.name.textContent = cfg.names?.[i] ?? d.name; q.tag.textContent = cfg.tags?.[i] ?? ''; q.img.src = portraits(cfg.ids[i], cfg.pals[i], i) ?? ''; q.pips.innerHTML = ''; q.face.style.visibility = ''; for (let k = 0; k < cfg.rounds; k++) el('', q.pips, 'i'); q.lateV = 1; q.call.innerHTML = ''; q.combo.classList.remove('on') }); this.mode.textContent = cfg.label ?? ''; this.big.innerHTML = ''; this.net.textContent = '' }
  update(w) {
    const s = w.s, rules = s[G.rules]; for (let i = 0; i < 2; i++) {
      const q = this.S[i], o = FB(i), foe = FB(1 - i), v = Math.max(0, s[o + F.hp] / w.c[i].stats.hp), hurt = HURT.has(s[o + F.st]) || s[o + F.st] === ST.HELD; if (v > q.lateV) q.lateV = v; else if (!hurt) q.lateV += (v - q.lateV) * 0.09; if (q.lateV - v < 0.002) q.lateV = v; const m = s[o + F.meter]
      this.put(`h${i}`, Math.round(v * 1000), (x) => { q.cur.style.transform = `scaleX(${x / 1000})`; q.hp.classList.toggle('low', x < 260) }); this.put(`l${i}`, Math.round(q.lateV * 500), (x) => { q.late.style.transform = `scaleX(${x / 500})` }); this.put(`b${i}`, s[o + F.brk] >= BREAK ? 1 : 0, (x) => { q.bf.style.transform = `scaleX(${x})`; q.brk.classList.toggle('full', !!x) })
      for (let k = 0; k < BARS; k++) this.put(`m${i}${k}`, Math.max(0, Math.min(BAR, m - k * BAR)), (x) => { q.segs[k].style.transform = `scaleX(${x / BAR})`; q.segs[k].parentNode.classList.toggle('full', x >= BAR) }); this.put(`n${i}`, Math.floor(m / BAR), (x) => { q.num.textContent = x >= BARS ? 'MAX' : x }); this.put(`w${i}`, s[G.w0 + i], (x) => { [...q.pips.children].forEach((e, k) => e.classList.toggle('won', k < x)) })
      // the counter belongs to whoever is doing the hitting
      const n = HURT.has(s[foe + F.st]) || s[foe + F.st] === ST.HELD ? s[foe + F.hitN] : 0; if (n >= 2) { q.shown = n; q.comboT = 55; this.put(`c${i}`, n * 10000 + s[foe + F.hitD], () => { q.cn.textContent = n; q.cl.textContent = 'HITS'; q.cd.textContent = `${s[foe + F.hitD]} damage`; q.combo.classList.add('on'); q.combo.style.setProperty('--k', Math.min(1.35, 1 + n * 0.025)); q.combo.animate?.([{ transform: 'scale(1.22)' }, { transform: 'scale(1)' }], { duration: 110 }) }) } else if (q.comboT > 0 && --q.comboT === 0) { q.combo.classList.remove('on'); this.cache.delete(`c${i}`) }
    } this.put('t', w.clock != null ? w.clock : rules & (RULE.NOTIME | RULE.TRAIN) ? -1 : Math.ceil(s[G.timer] / SECOND), (x) => { this.time.textContent = x < 0 ? '∞' : x; this.time.classList.toggle('low', x >= 0 && x <= 10) }); this.put('ph', s[G.phase], (x) => this.root.classList.toggle('quiet', x === PH.INTRO && s[G.round] === 0))
  }
  call(who, text, c = '') { const q = this.S[who]; if (!q) return; const e = el(`call ${c}`, q.call); e.textContent = text; setTimeout(() => e.remove(), 1100); while (q.call.children.length > 3) q.call.firstChild.remove() }
  shout(text, c = '', ms = 1100, sub = '') { this.big.innerHTML = ''; const e = el(`shout ${c}`, this.big); el('', e, 'b').textContent = text; if (sub) el('', e, 'span').textContent = sub; clearTimeout(this.bt); this.bt = setTimeout(() => e.remove(), ms) }
  show(on) { this.root.classList.toggle('on', on) }
}
