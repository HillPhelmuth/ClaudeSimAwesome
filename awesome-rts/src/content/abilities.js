// What units and commanders can do on request. aim: none, point, unit. cd in seconds, rng and r in metres.
export const ABILITIES = {
  // units
  charge: { name: 'Demolition Charge', cd: 28, rng: 3, aim: 'point', r: 4.5, desc: 'Sets a charge that blows after 4 seconds. Made for bridges, walls and river ice.' },
  brace: { name: 'Brace', cd: 14, aim: 'none', desc: 'Kneel for 6 seconds: cannot move, 25% more damage, and riders who charge the front regret it.' },
  shieldwall: { name: 'Shield Wall', cd: 18, aim: 'none', desc: 'For 6 seconds almost nothing gets through the front, and those behind take 40% less from bullets.' },
  firewall: { name: 'Firebreak', cd: 24, rng: 12, aim: 'point', r: 5, desc: 'Sets a strip of ground alight.' },
  smoke: { name: 'Smoke', cd: 26, rng: 22, aim: 'point', r: 7, desc: 'A smoke screen nobody can see through.' },
  barrage: { name: 'Barrage', cd: 34, rng: 40, aim: 'point', r: 7, desc: 'Five shells on one area. The marks show where to run.' },
  ram: { name: 'Ram', cd: 22, aim: 'none', desc: 'Full steam for 4 seconds: crushes walls, trees and anything too slow.' },
  flare: { name: 'Flare Arrow', cd: 25, rng: 45, aim: 'point', r: 12, desc: 'Lights up a distant area for 10 seconds.' },
  frenzy: { name: 'Frenzy', cd: 24, aim: 'none', desc: 'For 6 seconds attack 60% faster, but take 25% more damage.' },
  lance: { name: 'Charge', cd: 16, aim: 'none', desc: 'Gallop for 3 seconds. The first hit does more than double damage and stuns.' },
  firearrows: { name: 'Fire Arrows', cd: 26, aim: 'none', desc: 'For 8 seconds half of all arrows start a fire.' },
  snaretoss: { name: 'Throw Net', cd: 20, rng: 13, aim: 'point', r: 3, desc: 'Holds everyone in a small area for 3 seconds.' },
  whiteout: { name: 'Whiteout', cd: 32, rng: 16, aim: 'point', r: 9, desc: 'A whirl of snow for 10 seconds. Hides your people and freezes theirs.' },
  stampede: { name: 'Stampede', cd: 24, aim: 'none', desc: 'Run for 4 seconds, throwing aside whatever is in the way.' },
  seed: { name: 'Take Root', cd: 1, aim: 'none', desc: 'The Creeper becomes a Root Node where it stands.' },
  leap: { name: 'Leap', cd: 12, rng: 11, aim: 'point', r: 2, desc: 'Jump, over walls too.' },
  acidpool: { name: 'Acid Pool', cd: 20, rng: 16, aim: 'point', r: 4, desc: 'Acid that stays on the ground for 7 seconds.' },
  rootdown: { name: 'Root Down', cd: 6, aim: 'none', desc: 'Grow into the ground: takes half damage and blocks the way until moved.' },
  burrow: { name: 'Burrow', cd: 5, aim: 'none', desc: 'Vanish underground. The first bite out of hiding does 2.6 times the damage.' },
  gorge: { name: 'Gorge', cd: 22, aim: 'none', r: 9, desc: 'Heals everyone around by a fifth of their health.' },
  sporecloud: { name: 'Spore Cloud', cd: 28, rng: 30, aim: 'point', r: 7, desc: 'A choking cloud for 9 seconds. Blocks sight and slows.' },
  plant: { name: 'Plant', cd: 30, aim: 'none', r: 10, desc: 'Growth bursts out all around, even far from home.' },
  quake: { name: 'Quake', cd: 24, aim: 'none', r: 8, desc: 'Slams the ground: stuns, breaks ice, shakes slopes loose.' },
  bosswave: { name: 'Cold Breath', cd: 14, aim: 'none', r: 14, desc: '' },
  bossbrood: { name: 'Brood', cd: 18, aim: 'none', r: 6, desc: '' },

  // Marshal Ida Voss
  creeping: { name: 'Creeping Barrage', cd: 40, rng: 45, aim: 'point', r: 5, desc: 'Seven shells walk forward in a line.' },
  holdline: { name: 'Hold the Line', cd: 45, aim: 'none', r: 14, desc: 'For 8 seconds friends nearby take 40% less damage and cannot be stunned.' },
  spotter: { name: 'Spotter’s Eye', cd: 40, rng: 60, aim: 'point', r: 14, desc: 'Reveals an area for 12 seconds. Ranged friends near Voss reach 25% further.' },
  bertha: { name: 'Big Bertha', cd: 120, rng: 90, aim: 'point', r: 11, ult: 1, desc: 'One enormous shell after 4 seconds. Brings down slopes, bridges and walls.' },
  // Tinker Oren Hale
  deploysentry: { name: 'Sentry Gun', cd: 30, rng: 9, aim: 'point', r: 2, desc: 'A machine gun that runs for 40 seconds.' },
  disrupt: { name: 'Sabotage', cd: 35, rng: 14, aim: 'point', r: 5, desc: 'Machines and buildings in the area stop for 6 seconds.' },
  overheat: { name: 'Overheat', cd: 45, aim: 'none', r: 13, desc: 'For 9 seconds machines nearby are 40% faster and shoot 30% faster, and everyone is warm.' },
  minefield: { name: 'Minefield', cd: 110, rng: 24, aim: 'point', r: 10, ult: 1, desc: 'Twelve mines appear in a ring. Existing mines nearby are armed twice as strong.' },
  // Khatun Sarnai
  warhorn: { name: 'War Horn', cd: 40, aim: 'none', r: 15, desc: 'For 9 seconds friends nearby move 25% faster and do 25% more damage.' },
  spear: { name: 'Thrown Spear', cd: 18, rng: 22, aim: 'point', r: 1.6, desc: 'Flies in a line through everyone in its way and stuns the first.' },
  scatter: { name: 'Scatter', cd: 45, aim: 'none', r: 14, desc: 'For 5 seconds friends nearby move 50% faster and take 50% less damage. For getting out.' },
  greathunt: { name: 'The Great Hunt', cd: 120, rng: 50, aim: 'point', r: 8, ult: 1, desc: 'Ten spirit riders charge in for 14 seconds.' },
  // Old Whisper
  veil: { name: 'Veil', cd: 40, aim: 'none', r: 11, desc: 'Friends nearby cannot be seen from afar for 14 seconds, even while moving.' },
  icepath: { name: 'Ice Path', cd: 40, rng: 34, aim: 'point', r: 9, desc: 'Freezes a stretch of river solid, or everyone standing there half stiff.' },
  snowstep: { name: 'Snow Step', cd: 24, rng: 20, aim: 'point', r: 3, desc: 'Vanish here, appear there.' },
  callstorm: { name: 'Call the Storm', cd: 130, rng: 60, aim: 'point', r: 20, ult: 1, desc: 'A blizzard of your own for 20 seconds. It blinds, slows and freezes only the enemy.' },
  // The Matron
  bloomburst: { name: 'Bloomburst', cd: 35, rng: 30, aim: 'point', r: 10, desc: 'Growth erupts anywhere in reach, and feeds itself for a minute.' },
  brood: { name: 'Brood', cd: 40, aim: 'none', desc: 'Four broods of Nibblers hatch at once. They last 40 seconds.' },
  mend: { name: 'Mending Sap', cd: 35, aim: 'none', r: 14, desc: 'Heals friends nearby for a third of their health over 6 seconds. Twice as much on growth.' },
  overgrow: { name: 'Overgrow', cd: 120, rng: 40, aim: 'point', r: 13, ult: 1, desc: 'Roots hold and crush every enemy in a large area for 5 seconds.' },
  // The Echo
  echoes: { name: 'Echoes', cd: 30, aim: 'none', desc: 'Five false units run ahead. They draw fire and do no harm.' },
  slip: { name: 'Slip', cd: 22, rng: 26, aim: 'point', r: 3, desc: 'Sink into the ground and come up somewhere else.' },
  murk: { name: 'Murk', cd: 34, rng: 24, aim: 'point', r: 9, desc: 'A cloud for 10 seconds that hides friends and blinds everyone else.' },
  puppet: { name: 'Puppet Strings', cd: 120, rng: 24, aim: 'point', r: 7, ult: 1, desc: 'Up to five enemy units fight for you for 18 seconds. Not commanders.' },
}
for (const k in ABILITIES) ABILITIES[k].id = k
export const HERO_ABILITIES = {
  voss: ['creeping', 'holdline', 'spotter', 'bertha'],
  hale: ['deploysentry', 'disrupt', 'overheat', 'minefield'],
  sarnai: ['warhorn', 'spear', 'scatter', 'greathunt'],
  whisper: ['veil', 'icepath', 'snowstep', 'callstorm'],
  matron: ['bloomburst', 'brood', 'mend', 'overgrow'],
  echo: ['echoes', 'slip', 'murk', 'puppet'],
}
// commander level needed for each of the four
export const HERO_UNLOCK = [1, 2, 3, 6]
