// scrap: dropped value. mass: how hard it is to throw. core: damage per hit on the core. weak: [x, y, z (behind is +z)], radius, multiplier.
const head = (y, r = 0.3, mult = 1.8) => [{ off: [0, y, -0.05], r, mult }]
export const ENEMIES = {
  grunt: { name: 'Grunt', hp: 95, speed: 2.7, r: 0.45, h: 1.6, dmg: 12, cd: 1.2, reach: 1.2, scrap: 7, core: 12, mass: 1, weak: head(1.45), tip: 'Walks the lane and hits what blocks it.' },
  runner: { name: 'Runner', hp: 55, speed: 5.2, r: 0.38, h: 1.2, dmg: 9, cd: 0.8, reach: 1.1, scrap: 6, core: 9, mass: 0.7, weak: head(1.05, 0.26), vault: true, tip: 'Fast. Jumps over barricades.' },
  shield: { name: 'Shieldbearer', hp: 190, speed: 2.1, r: 0.55, h: 1.8, dmg: 16, cd: 1.5, reach: 1.3, scrap: 13, core: 16, mass: 1.6, shield: true, weak: [{ off: [0, 1.0, 0.45], r: 0.36, mult: 2 }], tip: 'Blocks shots from the front. Flank it, shoot down on it, or slam.' },
  creeper: { name: 'Creeper', hp: 85, speed: 3.4, r: 0.5, h: 0.9, dmg: 14, cd: 0.9, reach: 1.6, scrap: 10, core: 14, mass: 0.8, climbs: true, weak: [{ off: [0, 0.7, 0.35], r: 0.32, mult: 2 }], tip: 'Climbs walls and ceilings past your defenses. Knock it off.' },
  sapper: { name: 'Sapper', hp: 105, speed: 3.5, r: 0.42, h: 1.4, dmg: 10, cd: 1.4, reach: 1.1, scrap: 14, core: 8, mass: 0.9, saps: true, weak: [{ off: [0, 1.0, 0.4], r: 0.34, mult: 2.4 }], tip: 'Runs for your towers and shuts them down. Listen for the ticking.' },
  flyer: { name: 'Gloomwing', hp: 75, speed: 4.2, r: 0.5, h: 0.9, dmg: 9, cd: 2.2, reach: 11, scrap: 10, core: 8, mass: 0.6, fly: true, weak: [{ off: [0, 0.4, -0.3], r: 0.3, mult: 1.8 }], tip: 'Flies over everything. Freeze it and it drops.' },
  hexer: { name: 'Hexer', hp: 150, speed: 2.2, r: 0.45, h: 1.9, dmg: 14, cd: 2.6, reach: 12, scrap: 18, core: 10, mass: 1, hex: true, weak: head(1.7, 0.32, 2.2), tip: 'Wards its allies until you kill it.' },
  ogre: { name: 'Ogre', hp: 820, speed: 1.75, r: 0.95, h: 3.1, dmg: 45, cd: 2.2, reach: 2, scrap: 40, core: 45, mass: 4, big: true, breaker: 4, weak: head(2.85, 0.48, 2.2), tip: 'Smashes barricades. Aim for the head.' },
  battery: { name: 'Old Battery', title: 'Siege Ram', hp: 5200, speed: 1.35, r: 1.7, h: 4.6, dmg: 90, cd: 3, reach: 3.2, scrap: 200, core: 105, mass: 99, big: true, boss: true, breaker: 5, tip: 'Armored in front. Blow up the powder kegs on its back.' },
  crab: { name: 'Sluice Crab', title: 'Terror of the Cistern', hp: 3900, speed: 1.4, r: 2.2, h: 2.6, dmg: 70, cd: 3, reach: 4, scrap: 220, core: 36, mass: 99, big: true, boss: true, tip: 'Climbs the walls. Its vents open when it attacks.' },
  colossus: { name: 'The Colossus', title: 'It climbs', hp: 5400, speed: 0, r: 3, h: 13, dmg: 60, cd: 4, reach: 10, scrap: 300, core: 170, mass: 99, big: true, boss: true, hitBox: true, tip: 'Only the glowing cores matter. Grapple on.' },
}
