// The training overlay: button history, measured frame data and the coloured timeline. Drawn by hand each frame.
import { LEN, PHASE } from '../modes/frames.js'
import { GUARD } from '../sim/state.js'

const el = (c, p, t = 'div') => { const e = document.createElement(t); if (c) e.className = c; p?.append(e); return e }
const COL = { idle: '#2a2233', move: '#75698a', start: '#4be08a', active: '#ff4a4a', recover: '#3f7dff', stun: '#ffc629', block: '#cfc2ae', parry: '#ff5bd0', down: '#8a5a3c' }, SAFE = { ...COL, start: '#8fd4ff', active: '#ff9a1f', recover: '#3b57b8', stun: '#fff09a', parry: '#e9b4ff' }, NAMES = Object.keys(PHASE)
const ARROW = { 1: '↙', 2: '↓', 3: '↘', 4: '←', 5: '', 6: '→', 7: '↖', 8: '↑', 9: '↗' }, BTN = [[16, 'L'], [32, 'M'], [64, 'H'], [128, 'S'], [256, 'F'], [512, 'T'], [1024, 'D']]
export const arrows = (v) => ARROW[5 + (v & 8 ? 1 : 0) - (v & 4 ? 1 : 0) + (v & 1 ? 3 : 0) - (v & 2 ? 3 : 0)]
export const signed = (n) => (n > 0 ? `+${n}` : `${n}`)
export class TrainHud {
  constructor(root) { this.el = el('trainhud', root); this.log = el('log', this.el); this.data = el('data', this.el); this.line = el('line', this.el); this.cv = el('', this.line, 'canvas'); this.cv.width = LEN * 12; this.cv.height = 48; this.g = this.cv.getContext('2d'); this.key = el('key', this.line); this.sig = ''; this.safe = null }
  update(S, safe) {
    const sh = S.show; this.el.classList.toggle('on', true); this.log.style.display = sh.inputs ? '' : 'none'; this.data.style.display = sh.frames ? '' : 'none'; this.line.style.display = sh.line ? '' : 'none'
    if (sh.inputs) { const h = S.log.filter(([v, n]) => v || n < 100).slice(0, 12).map(([v, n]) => `<p><i>${Math.min(n, 99)}</i><b>${arrows(v)}</b>${BTN.filter(([b]) => v & b).map(([, t]) => `<u class="k${t}">${t}</u>`).join('')}</p>`).join(''); if (h !== this.h1) { this.log.innerHTML = h; this.h1 = h } }
    if (sh.frames) { const M = S.m, m = M.last?.m, hit = m?.hits[0], g = hit ? { [GUARD.LOW]: 'Low', [GUARD.HIGH]: 'Overhead' }[hit.guard] ?? 'Mid' : m?.grab ? 'Throw' : m?.shots.length ? 'Projectile' : '', a = M.adv, h = m ? `<b>${m.label}</b><dl><dt>Startup</dt><dd>${m.hits.length ? hit.at : m.s || '-'}</dd><dt>Active</dt><dd>${m.hits.length ? hit.to - hit.at + 1 : m.a || '-'}</dd><dt>Recovery</dt><dd>${m.air || !m.total ? '-' : Math.max(0, m.total - (m.hits.at(-1)?.to ?? (m.shots[0]?.at ?? m.s + m.a - 1)))}</dd><dt>On hit</dt><dd>${!hit || m.air ? '-' : hit.kd || hit.crumple ? 'Down' : signed(hit.onHit)}</dd><dt>On block</dt><dd>${!hit || m.air ? '-' : signed(hit.onBlock)}</dd><dt>Type</dt><dd>${g || '-'}</dd></dl>` : '<b>Press an attack</b>', t = `${h}<p>${a ? `Measured: <em class="${a.n >= 0 === (a.who === 0) ? 'good' : 'bad'}">${signed(a.who === 0 ? a.n : -a.n)}</em> ${a.kind === 'hit' ? 'on hit' : 'on block'}` : ''}</p><p>${M.combo.n ? `Combo ${M.combo.n} hits, ${M.combo.d} damage` : ''}</p>`; if (t !== this.h2) { this.data.innerHTML = t; this.h2 = t } }
    if (sh.line) this.draw(S.m, safe)
  }
  draw(M, safe) {
    const sig = `${M.cols.length}|${M.t}|${safe}`; if (sig === this.sig) return; this.sig = sig; const C = safe ? SAFE : COL, g = this.g, n = Math.max(0, Math.floor((M.cols.length - 1) / LEN)) * LEN, L = M.cols.slice(n), W = 12; if (this.safe !== safe) { this.safe = safe; this.key.innerHTML = [['start', 'Startup'], ['active', 'Active'], ['recover', 'Recovery'], ['stun', 'Hit stun'], ['block', 'Blocking'], ['parry', 'Parry'], ['move', 'Moving']].map(([k, t]) => `<span><i style="background:${C[k]}"></i>${t}</span>`).join('') }
    g.clearRect(0, 0, this.cv.width, 48); g.font = '700 13px "Barlow Condensed", sans-serif'; g.textAlign = 'right'; for (let r = 0; r < 2; r++) { const y = r * 25; for (let i = 0; i < LEN; i++) { const c = L[i]; g.fillStyle = c ? C[NAMES[c[r]]] : '#1a1420'; g.fillRect(i * W, y, W - 1.5, 21); if (c?.[r + 2]) { g.fillStyle = '#fff'; g.fillRect(i * W, y, W - 1.5, 3) } } let from = 0; for (let i = 1; i <= L.length; i++) if (i === L.length || L[i][r] !== L[from][r]) { if (L[from][r] && i - from > 1 && (i < L.length || M.quiet > 14)) { g.fillStyle = '#0e0a12'; g.fillText(String(i - from), i * W - 3, y + 16) } from = i } }
  }
  hide() { this.el.classList.remove('on') }
}
