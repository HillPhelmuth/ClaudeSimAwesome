// Turns what happened in the rules into words, map alarms and sounds.
import { BUILDINGS } from '../content/buildings.js'
import { UPGRADES } from '../content/factions.js'
import { UNITS } from '../content/units.js'
import { WEATHER } from '../content/weather.js'
import { SIDES } from '../modes/survival.js'

const BANG = { shot: 'shot', blade: 'blade', pierce: 'blade', crush: 'thud', fire: 'flame', acid: 'spit', frost: 'frost', blast: 'cannon' }
export function react(g, ev) {
  const w = g.w, V = g.view, A = g.audio, me = V.team, see = (e) => V.all || (e.x !== undefined && w.s.g.vis[w.g.cell(e.x, e.z)] & (1 << V.ally))
  for (const e of ev) {
    const mine = e.team === me, at = [e.x, e.z]
    switch (e.k) {
      case 'fire': if (see(e)) A.at(e.arc ? 'mortar' : e.arrow ? 'bow' : BANG[e.kind] ?? 'shot', ...at); break
      case 'boom': if (see(e) || e.r > 8) A.at(e.kind === 'blast' ? (e.r > 8 ? 'huge' : 'boom') : e.kind === 'crush' ? 'thud' : e.kind === 'frost' ? 'frost' : 'spit', ...at); break
      case 'die': if (see(e)) A.at(e.b ? 'crumble' : UNITS[e.t].arm === 'machine' ? 'boom' : 'fall', ...at); if (mine && e.b && !BUILDINGS[e.t].wall && !BUILDINGS[e.t].trap) g.alert(`${BUILDINGS[e.t].name} lost`, { kind: 'bad', x: e.x, z: e.z }); else if (mine && ['frozen', 'sunk'].includes(e.how)) g.alert(e.how === 'sunk' ? `${UNITS[e.t].name} went through the ice` : `${UNITS[e.t].name} froze to death`, { kind: 'bad', x: e.x, z: e.z }); break
      case 'weather': if (e.to !== 'clear') { g.alert(`${WEATHER[e.to].name}. ${WEATHER[e.to].desc}`, { kind: 'sky', life: 9 }); A.play('wind') } else if (e.was) g.alert('The sky clears', { kind: 'sky', life: 4 }); break
      case 'nocoal': if (mine) { g.alert('The furnace is out of coal: heat is halved', { kind: 'bad' }); A.play('alarm') } break
      case 'deny': if (mine) { g.note(e.why); A.play('no') } break
      case 'wish': if (mine) { g.note(`Saving for: ${BUILDINGS[e.t].name}. Automatic training waits`, 'good'); A.play('place') } break
      case 'built': if (mine && !BUILDINGS[e.t].wall && !BUILDINGS[e.t].trap) { A.at('built', ...at); if (e.t !== 'node') g.alert(`${BUILDINGS[e.t].name} ready`, { x: e.x, z: e.z, mark: false, life: 4 }) } break
      case 'trained': if (mine) { if (e.pack) g.alert(`${BUILDINGS[e.pack].name} sled ready: choose where to set it up`, { x: e.x, z: e.z, c: '#7dff9a', life: 6 }); A.at('ready', ...at) } break
      case 'upgraded': if (mine) { g.alert(`${UPGRADES[e.t].name} finished`, { life: 5 }); A.play('level') } break
      case 'vent': if (e.own === V.ally) { g.alert('Heat vent taken', { kind: 'good', x: e.x, z: e.z, c: '#7dff9a', life: 5 }); A.play('good') } else if (e.was === V.ally) { g.alert('Heat vent lost', { kind: 'bad', x: e.x, z: e.z }); A.play('alarm') } break
      case 'level': if (mine) { g.alert(`Commander level ${e.lv}: one doctrine point`, { kind: 'good', life: 6 }); A.play('level') } break
      case 'herodown': if (mine) { g.alert(`${UNITS[w.s.teams[me].hero.t].name} is down and will return`, { kind: 'bad' }); A.play('alarm') } break
      case 'heroback': if (mine) g.alert(`${UNITS[w.s.teams[me].hero.t].name} is back`, { kind: 'good', x: e.x, z: e.z, mark: false }); break
      case 'doctrine': if (mine) { g.alert(`Doctrine: ${e.name}`, { kind: 'good', life: 5 }); A.play('level') } break
      case 'pivot': if (mine) { g.alert('Pivot: every doctrine point is free again', { kind: 'good' }); A.play('good') } break
      case 'night': g.alert('The Long Night begins: resolve now drains much faster', { kind: 'sky', life: 9 }); A.play('horn'); break
      case 'wavering': g.alert(e.ally === V.ally ? 'Our resolve is nearly gone. Take back the vents!' : 'The enemy is close to giving up', { kind: e.ally === V.ally ? 'bad' : 'good', life: 9 }); A.play('horn'); break
      case 'bridge': g.alert(e.up ? 'Bridge repaired' : 'Bridge down', { x: e.x, z: e.z, c: '#ffd75e', life: 5 }); if (!e.up) A.at('crumble', ...at); break
      case 'slide': if (see(e)) g.alert('Avalanche!', { kind: 'bad', x: e.x, z: e.z }); A.at('rumble', ...at); break
      case 'icebreak': if (see(e)) A.at('ice', ...at); break
      case 'splash': if (see(e)) A.at('splash', ...at); if (mine) g.alert('Our people are in the water!', { kind: 'bad', x: e.x, z: e.z }); break
      case 'trap': if (see(e)) A.at('snap', ...at); if (mine) g.alert(`${e.name} sprung`, { kind: 'good', x: e.x, z: e.z, c: '#7dff9a', life: 4 }); break
      case 'cast': if (see(e)) A.at('cast', ...at); break
      case 'bertha': g.alert('A giant shell is on its way', { kind: 'bad', x: e.x, z: e.z }); A.play('horn'); break
      case 'noway': if (mine) g.note('No way through to there'); break
      case 'ping': if (w.s.teams[e.team].ally === V.ally) { g.map.alarm(e.x, e.z, '#ffd75e'); g.scene.ping(e.x, e.z, 'gold', { r: 6, life: 1.6, n: 3 }); g.alarmAt = { x: e.x, z: e.z }; A.play('ping') } break
      case 'hammer': if (see(e)) A.at('hammer', ...at); break
      case 'dig': if (see(e)) A.at('dig', ...at); break
      case 'gain': if (mine) A.at('coin', ...at); break
      case 'fallen': g.alert(e.team === me ? 'You have been defeated' : `${w.s.teams[e.team].name} is out`, { kind: w.s.teams[e.team].ally === V.ally ? 'bad' : 'good', life: 9 }); A.play('horn'); break
      case 'stand': g.alert(e.on ? `The computer is standing in for ${w.s.teams[e.team].name}` : `${w.s.teams[e.team].name} is back`, { life: 7 }); break
      case 'over': g.finish?.(e); A.play(e.winner === V.ally ? 'win' : 'lose'); break
      case 'dusk': g.alert(`Night falls soon. They come from the ${e.from.map((i) => SIDES[i]).join(' and ')}${e.boss ? ', and something large is with them' : ''}`, { kind: 'bad', life: 12 }); A.play('horn'); break
      case 'nightfall': g.alert(`Night ${e.day}. Keep everyone near the fire`, { kind: 'sky', life: 8 }); A.play('horn'); break
      case 'horde': g.map.alarm(e.x, e.z, '#bfe9ff'); g.alert('Movement at the edge of the valley', { kind: 'bad', x: e.x, z: e.z, c: '#bfe9ff', life: 6 }); break
      case 'dawn': g.alert(`Day ${e.day}. The light melts them, and the valley sends supplies`, { kind: 'good', life: 8 }); A.play('good'); g.onDawn?.(e); break
      case 'spring': g.alert('Twenty nights. The settlement will be remembered. From here on, it is about how far you get', { kind: 'good', life: 20 }); A.play('win'); break
      case 'cache': if (e.on === 1) { g.alert('A lost supply sled lies out in the valley. Send somebody', { kind: 'good', x: e.x, z: e.z, c: '#ffd75e', life: 10 }); A.play('ping') } else if (e.on === 2) { g.alert(e.team === me ? 'Supply sled brought home' : `${w.s.teams[e.team].name} brought the supply sled home`, { kind: 'good', life: 6 }); A.play('coin') } else g.alert('The supply sled is buried under snow', { life: 5 }); break
      default: g.extra?.(e)
    }
  }
  const T = w.s.teams[me]; if (T.alarm && w.s.tick - T.alarm.t < 10 && g.t - (g.alarmT ?? -99) > 9) { g.alarmT = g.t; g.alert('Our base is under attack', { kind: 'bad', x: T.alarm.x, z: T.alarm.z }); A.play('alarm') }
  if (g.t - (g.raidT ?? -99) > 12) { const u = w.s.units.find((q) => q.team === me && q.hitT > 7 && q.foeT > 55 && ['worker', 'hauler', 'herd', 'trade', 'spread', 'sled'].includes(UNITS[q.t].role)); if (u) { g.raidT = g.t; g.alert(`${UNITS[u.t].name} under attack`, { kind: 'bad', x: u.x, z: u.z }); A.play('alarm') } }
}
