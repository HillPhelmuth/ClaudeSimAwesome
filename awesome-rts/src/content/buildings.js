// Every building, wall and trap. Size in cells of 2 m. on: what it must stand on (heat ring, growth, or anywhere).
// trap: hidden from the enemy until found. wall: laid in lines and able to carry a module.
export const BUILDINGS = {
  // ------------------------------------------------ Foundry
  furnace: { f: 'foundry', name: 'Furnace', w: 4, h: 4, hq: 1, cost: [500, 100], time: 70, hp: 8800, heat: 34, sight: 15, pop: 14, drop: 1, train: ['stoker', 'engineer'], fuel: 1, atk: { dmg: 24, cd: 0.45, rng: 21, kind: 'shot' }, scrap: 200, desc: 'The heart of the base. Burns coal all the time; when it runs out, the heat ring shrinks and everything outside it stops.' },
  relay: { f: 'foundry', name: 'Heat Relay', w: 2, h: 2, on: 'heat', cost: [60, 10], time: 14, hp: 650, heat: 26, sight: 11, chain: 1, scrap: 30, desc: 'Passes the heat on. Cut the chain and everything after it goes cold.' },
  bunkhouse: { f: 'foundry', name: 'Bunkhouse', w: 2, h: 2, on: 'heat', cost: [80, 0], time: 15, hp: 700, pop: 12, sight: 7, scrap: 25, desc: 'Room for 12 more.' },
  depot: { f: 'foundry', name: 'Depot', w: 2, h: 2, on: 'heat', cost: [70, 0], time: 14, hp: 700, drop: 1, store: 400, refuel: 14, sight: 9, train: ['truck'], scrap: 30, desc: 'Workers drop coal and iron here. Nothing counts until a truck brings it to the furnace.' },
  barracks: { f: 'foundry', name: 'Barracks', w: 3, h: 2, on: 'heat', cost: [150, 0], time: 24, hp: 1200, sight: 9, train: ['rifles', 'shield', 'flamer', 'mortar'], scrap: 60, desc: 'Trains infantry.' },
  motorworks: { f: 'foundry', name: 'Motor Works', w: 3, h: 3, on: 'heat', cost: [220, 60], time: 32, hp: 1500, sight: 9, req: 'barracks', train: ['truck', 'halftrack', 'crawler'], refuel: 14, scrap: 90, desc: 'Builds machines.' },
  arsenal: { f: 'foundry', name: 'Arsenal', w: 2, h: 3, on: 'heat', cost: [160, 60], time: 28, hp: 1000, sight: 8, req: 'barracks', research: ['ap', 'plating', 'insul', 'engines', 'optics'], scrap: 60, desc: 'Improves the whole army.' },
  brazier: { f: 'foundry', name: 'Brazier', w: 1, h: 1, cost: [25, 10], time: 6, hp: 220, heat: 11, sight: 5, warms: 1, desc: 'Stands anywhere. A place to wait out a blizzard.' },
  guntower: { f: 'foundry', name: 'Gun Tower', w: 2, h: 2, on: 'heat', cost: [130, 20], time: 22, hp: 1100, sight: 14, high: 1, req: 'barracks', scrap: 50, atk: { dmg: 17, cd: 0.4, rng: 19, kind: 'shot' }, desc: 'Machine gun with a view. Slows down without heat.' },
  howitzer: { f: 'foundry', name: 'Howitzer', w: 2, h: 2, on: 'heat', cost: [220, 90], time: 34, hp: 900, sight: 9, req: 'motorworks', scrap: 90, atk: { dmg: 150, cd: 7, rng: 44, min: 14, kind: 'blast', aoe: 4.4, arc: 2.2 }, desc: 'Heavy gun for things you cannot see from the wall.' },
  steelwall: { f: 'foundry', name: 'Plate Wall', w: 1, h: 1, wall: 1, on: 'heat', cost: [12, 0], time: 3, hp: 620, sight: 3, mods: ['gate', 'step', 'spikes', 'pipe', 'glaze'], desc: 'Riveted plate. Takes every module.' },
  mine: { f: 'foundry', name: 'Mine', w: 1, h: 1, trap: 'mine', cost: [25, 5], time: 4, hp: 60, sight: 2, desc: 'Buried. Blows up under the first enemy to step on it.' },
  oilline: { f: 'foundry', name: 'Oil Line', w: 1, h: 1, trap: 'oil', cost: [15, 10], time: 3, hp: 60, sight: 2, desc: 'Buried oil that catches fire under a crowd.' },

  // ------------------------------------------------ Drift: everything packs up and moves
  hearth: { f: 'drift', name: 'Hearth', w: 3, h: 3, hq: 1, mobile: 1, cost: [450, 100], time: 60, hp: 7400, heat: 24, atk: { dmg: 40, cd: 0.8, rng: 21, kind: 'shot', arrow: 1 }, sight: 15, pop: 14, fold: 26, train: ['herder', 'trapper'], sleds: ['yurt', 'fold', 'lodge', 'tradesled', 'pole', 'pen', 'watchsled', 'bonfire', 'hearth'], desc: 'The home fire on runners. Builds every other sled.' },
  yurt: { f: 'drift', name: 'Yurt', w: 2, h: 2, mobile: 1, cost: [75, 0], time: 14, hp: 520, pop: 12, heat: 6, sight: 7, desc: 'Room for 12 more, and a warm floor.' },
  fold: { f: 'drift', name: 'Elk Fold', w: 3, h: 2, mobile: 1, cost: [110, 0], time: 18, hp: 760, fold: 26, sight: 9, train: ['herder', 'lancer'], desc: 'Herds graze around it. Move it when the ground is bare.' },
  lodge: { f: 'drift', name: 'War Lodge', w: 3, h: 2, mobile: 1, cost: [130, 0], time: 22, hp: 1000, sight: 9, train: ['skier', 'axe', 'bowsled'], desc: 'Gathers raiders.' },
  tradesled: { f: 'drift', name: 'Trade Sled', w: 2, h: 2, mobile: 1, cost: [90, 0], time: 18, hp: 620, sight: 9, train: ['caravan'], market: 1, desc: 'Where caravans start and end. Farther from town means better pay.' },
  pole: { f: 'drift', name: 'Spirit Pole', w: 2, h: 2, mobile: 1, cost: [150, 50], time: 26, hp: 700, heat: 9, sight: 11, req: 'lodge', train: ['shaman'], research: ['edges', 'hides', 'furs', 'waxed', 'firepots'], desc: 'Calls the shamans and hardens the riders.' },
  pen: { f: 'drift', name: 'Mammoth Pen', w: 4, h: 3, mobile: 1, cost: [230, 80], time: 34, hp: 1500, sight: 9, req: 'lodge', train: ['mammoth', 'lancer'], desc: 'Strong fences.' },
  watchsled: { f: 'drift', name: 'Watch Sled', w: 2, h: 2, mobile: 1, cost: [120, 20], time: 20, hp: 760, sight: 15, high: 1, req: 'lodge', atk: { dmg: 24, cd: 1, rng: 19, kind: 'shot', arrow: 1 }, desc: 'An archers’ tower that comes along.' },
  bonfire: { f: 'drift', name: 'Bonfire', w: 1, h: 1, mobile: 1, cost: [30, 0], time: 6, hp: 220, heat: 13, sight: 6, warms: 1, desc: 'Warmth on runners.' },
  snowwall: { f: 'drift', name: 'Snow Wall', w: 1, h: 1, wall: 1, cost: [5, 0], time: 2, hp: 330, sight: 2, melts: 1, mods: ['gate', 'step', 'spikes', 'glaze'], desc: 'Almost free. Stronger in the cold, gone in a thaw.' },
  snare: { f: 'drift', name: 'Snare', w: 1, h: 1, trap: 'snare', cost: [15, 0], time: 3, hp: 50, sight: 2, desc: 'Holds a group in place for a few seconds.' },
  pit: { f: 'drift', name: 'Pit', w: 1, h: 1, trap: 'pit', cost: [25, 5], time: 5, hp: 60, sight: 2, desc: 'Covered with snow. The heavier they are, the harder they fall.' },
  icecharge: { f: 'drift', name: 'Ice Charge', w: 1, h: 1, trap: 'ice', cost: [20, 10], time: 4, hp: 50, sight: 2, water: 1, desc: 'Set into a frozen river. Breaks it under the enemy.' },

  // ------------------------------------------------ Bloom: grows on growth, needs no builder
  heart: { f: 'bloom', name: 'Heart', w: 4, h: 4, hq: 1, on: 'growth', cost: [450, 100], time: 65, hp: 7600, heat: 16, atk: { dmg: 36, cd: 0.8, rng: 21, kind: 'acid', bolt: 34 }, sight: 14, pop: 16, grows: 15, hatch: ['creeper'], desc: 'Feeds everything connected to it by growth.' },
  node: { f: 'bloom', name: 'Root Node', w: 1, h: 1, on: 'growth', near: 1, cost: [45, 0], time: 12, hp: 420, sight: 10, pop: 3, grows: 9, desc: 'Spreads growth further. Growth that loses its way back to the Heart withers.' },
  pod: { f: 'bloom', name: 'Brood Pod', w: 2, h: 2, on: 'growth', cost: [110, 0], time: 20, hp: 760, sight: 8, pop: 6, hatch: ['nibblers', 'spitter', 'thornback', 'leech', 'creeper'], desc: 'Hatches one strain, over and over. Pick which.' },
  pit2: { f: 'bloom', name: 'Gestation Pit', w: 3, h: 3, on: 'growth', cost: [210, 70], time: 32, hp: 1200, sight: 8, pop: 8, req: 'pod', hatch: ['burrower', 'sporecaster', 'rootwalker', 'elder'], desc: 'For the ones that need longer.' },
  digester: { f: 'bloom', name: 'Digester', w: 2, h: 2, on: 'growth', cost: [90, 0], time: 18, hp: 640, sight: 8, digests: 18, desc: 'Dissolves the dead, wrecks and nearby trees into essence.' },
  spire: { f: 'bloom', name: 'Spore Spire', w: 1, h: 1, on: 'growth', cost: [95, 15], time: 18, hp: 620, sight: 13, high: 1, req: 'pod', atk: { dmg: 30, cd: 1.2, rng: 18, kind: 'acid', bolt: 34 }, desc: 'Spits at anything that comes near.' },
  mouth: { f: 'bloom', name: 'Root Mouth', w: 2, h: 2, on: 'growth', cost: [90, 30], time: 18, hp: 700, sight: 9, req: 'pod', tunnel: 1, desc: 'Units that enter one Mouth can leave through another.' },
  ember: { f: 'bloom', name: 'Ember Sac', w: 1, h: 1, on: 'growth', cost: [30, 5], time: 8, hp: 260, heat: 13, sight: 6, warms: 1, desc: 'A warm knot of roots. Growth around it ignores the cold.' },
  gland: { f: 'bloom', name: 'Mutation Gland', w: 2, h: 2, on: 'growth', cost: [150, 50], time: 26, hp: 760, sight: 8, req: 'pod', research: ['caustic', 'chitin', 'antifreeze', 'legs', 'spores'], desc: 'Changes the whole swarm.' },
  thornwall: { f: 'bloom', name: 'Thorn Wall', w: 1, h: 1, wall: 1, on: 'growth', cost: [8, 0], time: 4, hp: 430, sight: 2, regen: 5, thorns: 9, mods: ['gate', 'spikes', 'step'], desc: 'Grows back and scratches whoever hits it.' },
  sporemine: { f: 'bloom', name: 'Spore Mine', w: 1, h: 1, trap: 'spore', cost: [18, 4], time: 5, hp: 50, sight: 2, on: 'growth', desc: 'Bursts into a cloud that burns and blinds.' },
  grasproot: { f: 'bloom', name: 'Grasping Roots', w: 1, h: 1, trap: 'snare', cost: [14, 0], time: 4, hp: 60, sight: 2, on: 'growth', desc: 'Holds a group in place.' },
}
for (const k in BUILDINGS) BUILDINGS[k].id = k

// What can be added to a finished wall segment.
export const MODULES = {
  gate: { name: 'Gate', cost: [20, 0], desc: 'Opens for your side only.' },
  step: { name: 'Firing Step', cost: [18, 0], desc: 'One squad on foot can stand on top: more range, more damage, better cover.' },
  spikes: { name: 'Spikes', cost: [12, 0], desc: 'Hurts everyone who attacks it up close, and stops charges.' },
  pipe: { name: 'Heat Pipe', cost: [15, 5], desc: 'Warms the wall and the people behind it. Melts snow and ice nearby.' },
  glaze: { name: 'Ice Glaze', cost: [6, 0], desc: 'Water poured over the wall in the cold. Much stronger until the next thaw.' },
}

export const TRAPS = {
  mine: { r: 1.6, dmg: 170, aoe: 4.5, kind: 'blast', name: 'Mine' },
  oil: { r: 1.8, dmg: 30, aoe: 5, kind: 'fire', ignite: 1, name: 'Oil Line' },
  snare: { r: 2.2, dmg: 20, aoe: 4, kind: 'blade', root: 4.5, name: 'Snare' },
  pit: { r: 1.4, dmg: 120, aoe: 1.8, kind: 'crush', root: 3, heavy: 3, name: 'Pit' },
  ice: { r: 2, dmg: 30, aoe: 6, kind: 'frost', breaks: 100, name: 'Ice Charge' },
  spore: { r: 2, dmg: 60, aoe: 5, kind: 'acid', cloud: 8, name: 'Spore Mine' },
}
