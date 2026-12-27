// The three armies, their upgrades and their doctrines. Every `mods` value is added to the owner's running total and
// read by name in the rules (tests/content.test.js checks that no name is ever left unread).
export const FACTIONS = {
  foundry: {
    name: 'The Foundry', short: 'Foundry', color: '#ff8a2b', res: ['Iron', 'Coal'], start: [260, 160], hq: 'furnace', heroes: ['voss', 'hale'], worker: 'stoker',
    begin: { stoker: 6 }, wall: 'steelwall', tag: 'Industrial fortress',
    pitch: 'Few machines, thick walls and one furnace that must never go out.',
    how: ['Workers mine iron and coal. The furnace burns coal all the time.', 'You can build only inside the heat ring. Relays carry it further.', 'Far mines need a Depot, and trucks to drive the load home. Guard the road.'],
  },
  drift: {
    name: 'The Drift Clans', short: 'Drift', color: '#3fb6e8', res: ['Food', 'Goods'], start: [300, 60], hq: 'hearth', heroes: ['sarnai', 'whisper'], worker: 'herder',
    begin: { herder: 4, trapper: 1 }, wall: 'snowwall', tag: 'Nomads on sleds',
    pitch: 'Nothing stays where you last saw it. The storm is on their side.',
    how: ['Herds graze around the Hearth and Elk Folds. When the ground is bare, pack up and move.', 'Every building arrives as a sled. Deploy it where you like, pack it when you must.', 'Caravans bring Goods from the towns, and every kill pays loot.'],
  },
  bloom: {
    name: 'The Bloom', short: 'Bloom', color: '#c04fd0', res: ['Biomass', 'Essence'], start: [260, 40], hq: 'heart', heroes: ['matron', 'echo'], worker: 'creeper',
    begin: { creeper: 2 }, wall: 'thornwall', tag: 'Living growth',
    pitch: 'It has no workers and no roads. It has ground, and it wants more.',
    how: ['Biomass comes from the ground you cover. Root Nodes and Creepers cover more.', 'Buildings grow by themselves, anywhere on your growth.', 'Everything must stay connected to the Heart. Pods hatch one strain without stopping.'],
  },
  rime: { name: 'The Rime', short: 'Rime', color: '#bfe9ff', res: ['', ''], start: [0, 0], heroes: [], begin: {}, tag: 'What the winter sends' },
}
export const PLAYABLE = ['foundry', 'drift', 'bloom']
export const TEAM_COLORS = ['#f2a22c', '#2f9be0', '#5bc236', '#d8453e']

export const UPGRADES = {
  ap: { name: 'Hardened Rounds', cost: [150, 50], time: 45, mods: { 'dmg.shot': 0.2 }, desc: 'Bullets do 20% more damage.' },
  plating: { name: 'Plate Lining', cost: [160, 60], time: 50, mods: { armour: 0.12 }, desc: 'The army takes 12% less damage.' },
  insul: { name: 'Felt Coats', cost: [100, 30], time: 35, mods: { warm: 0.35 }, desc: 'Cold gets to your people 35% slower.' },
  engines: { name: 'Hot Engines', cost: [140, 70], time: 45, mods: { 'sp.machine': 0.15, fuel: 0.35 }, desc: 'Machines drive 15% faster and burn 35% less fuel.' },
  optics: { name: 'Range Tables', cost: [130, 50], time: 40, mods: { 'rng.tower': 0.15 }, desc: 'Towers and howitzers reach 15% further.' },
  edges: { name: 'Whetted Edges', cost: [150, 50], time: 45, mods: { 'dmg.melee': 0.2 }, desc: 'Close fighters do 20% more damage.' },
  hides: { name: 'Layered Hides', cost: [160, 60], time: 50, mods: { armour: 0.12 }, desc: 'The army takes 12% less damage.' },
  furs: { name: 'Winter Furs', cost: [100, 30], time: 35, mods: { warm: 0.35 }, desc: 'Cold gets to your people 35% slower.' },
  waxed: { name: 'Waxed Runners', cost: [130, 40], time: 40, mods: { 'sp.sled': 0.12 }, desc: 'Skis, sleds and riders move 12% faster.' },
  firepots: { name: 'Fire Pots', cost: [140, 60], time: 45, mods: { 'dmg.shot': 0.15, firebow: 1 }, desc: 'Arrows do 15% more damage and set buildings alight.' },
  caustic: { name: 'Caustic Glands', cost: [150, 50], time: 45, mods: { 'dmg.acid': 0.2 }, desc: 'Acid does 20% more damage.' },
  chitin: { name: 'Dense Chitin', cost: [160, 60], time: 50, mods: { armour: 0.12 }, desc: 'The swarm takes 12% less damage.' },
  antifreeze: { name: 'Bitter Sap', cost: [100, 30], time: 35, mods: { warm: 0.35 }, desc: 'Cold gets to the swarm 35% slower.' },
  legs: { name: 'Longer Legs', cost: [130, 40], time: 40, mods: { 'sp.foot': 0.12 }, desc: 'Everything on foot moves 12% faster.' },
  spores: { name: 'Ripe Spores', cost: [120, 50], time: 40, mods: { trap: 0.4 }, desc: 'Spore mines and clouds hurt 40% more.' },
}

const D = (name, desc, mods) => ({ name, desc, mods })
// Three branches of four, taken in order. One point per commander level, so a match buys ten of twelve.
export const DOCTRINES = {
  foundry: [
    { id: 'siege', name: 'Siegeworks', tag: 'Heavy', tiers: [
      D('Long Barrels', 'Mortars and howitzers reach 15% further.', { 'rng.siege': 0.15 }),
      D('Reinforced Concrete', 'Buildings and walls have 30% more health.', { 'hp.struct': 0.3 }),
      D('Double Load', 'Mortars and howitzers fire a second shell.', { twin: 1 }),
      D('Iron Tide', 'Crawlers cost 25% less and have 20% more health.', { 'cost.heavy': -0.25, 'hp.heavy': 0.2 })] },
    { id: 'ghost', name: 'Ghost Company', tag: 'Stealth', tiers: [
      D('Winter Whites', 'Infantry that stands still for 3 seconds cannot be seen from afar.', { still: 1 }),
      D('First Strike', 'The first hit out of hiding does 80% more damage.', { ambush: 0.8 }),
      D('Saboteurs', 'Engineers are always hidden and their charges do double damage.', { sabotage: 1 }),
      D('Night March', 'Infantry moves 20% faster and loses warmth 40% slower.', { 'sp.foot': 0.2, warm: 0.4 })] },
    { id: 'supply', name: 'Logistics', tag: 'Supply', tiers: [
      D('Convoys', 'Trucks carry 60% more and are 40% tougher.', { haul: 0.6, 'hp.haul': 0.4 }),
      D('Hot Pipes', 'Heat reaches 20% further and the furnace burns 30% less coal.', { heat: 0.2, burn: -0.3 }),
      D('Field Workshops', 'Halftracks repair machines around them.', { workshop: 1 }),
      D('War Economy', 'Workers bring 25% more. Everything trains 20% faster.', { gather: 0.25, train: 0.2 })] },
  ],
  drift: [
    { id: 'war', name: 'Warpath', tag: 'Heavy', tiers: [
      D('Blooded', 'Units learn from fighting twice as fast.', { learn: 1 }),
      D('Heavy Lances', 'Riders do 20% more damage and their charge stuns longer.', { 'dmg.cav': 0.2, lance: 1 }),
      D('Mammoth Cult', 'Mammoths cost 25% less and have 20% more health.', { 'cost.heavy': -0.25, 'hp.heavy': 0.2 }),
      D('No Retreat', 'Units under half health do 30% more damage.', { desperate: 0.3 })] },
    { id: 'white', name: 'Whiteout', tag: 'Stealth', tiers: [
      D('Snow Cloaks', 'Units that stand still for 3 seconds cannot be seen from afar.', { still: 1 }),
      D('Knife Work', 'The first hit out of hiding does 80% more damage.', { ambush: 0.8 }),
      D('Storm Riders', 'In a blizzard your units move 25% faster and do not freeze.', { storm: 0.25 }),
      D('Ghost Trails', 'Herds, caravans and sleds stay hidden until someone is close.', { trails: 1 })] },
    { id: 'trade', name: 'Great Trade', tag: 'Supply', tiers: [
      D('Silver Tongue', 'Caravans bring back 40% more.', { trade: 0.4 }),
      D('Fat Herds', 'Herds give 30% more food and are 40% tougher.', { graze: 0.3, 'hp.haul': 0.4 }),
      D('Quick Camp', 'Sleds pack and deploy three times as fast and travel 30% faster.', { camp: 1 }),
      D('Plunder', 'Kills pay double loot.', { loot: 1 })] },
  ],
  bloom: [
    { id: 'over', name: 'Overgrowth', tag: 'Heavy', tiers: [
      D('Thick Hide', 'The swarm has 12% more health.', { 'hp.army': 0.12 }),
      D('Iron Thorns', 'Walls and buildings have 40% more health and thorns bite twice as hard.', { 'hp.struct': 0.4, thorns: 1 }),
      D('Titan Seed', 'Elders cost 25% less and have 20% more health.', { 'cost.heavy': -0.25, 'hp.heavy': 0.2 }),
      D('Rampage', 'On your own growth, everything does 20% more damage.', { home: 0.2 })] },
    { id: 'mimic', name: 'Mimicry', tag: 'Stealth', tiers: [
      D('Still as Bark', 'Units that stand still for 3 seconds cannot be seen from afar.', { still: 1 }),
      D('Ambusher', 'The first hit out of hiding does 80% more damage.', { ambush: 0.8 }),
      D('Deep Roots', 'Tunnels are three times as fast, and Burrowers can move while buried.', { deep: 1 }),
      D('Restless Dead', 'A quarter of your dead get up again as Nibblers.', { restless: 0.25 })] },
    { id: 'rot', name: 'Rot', tag: 'Supply', tiers: [
      D('Fast Roots', 'Growth spreads 50% faster.', { spread: 0.5 }),
      D('Compost', 'The dead give twice as much essence.', { compost: 1 }),
      D('Winter Sap', 'Cold no longer slows growth or hatching.', { sap: 1 }),
      D('Endless Brood', 'Everything hatches 25% faster.', { train: 0.33 })] },
  ],
}
