import { creature, castsSpells, fireBreath, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * Obsidian Wyvern. Goes for people on sight, casts spells, breathes fire, poisons with its blows (deadly), sends back what is summoned against it.
 * No poison up to deadly harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('obsidian wyvern', {
  name: 'Obsidian Wyvern',
  bodies: [46],
  hue: 0x776,
  hits: [1225, 1400],
  damage: [29, 35],
  str: 1414,
  dex: 153,
  int: 840,
  stepSeconds: 0.4,
  wrestling: 113,
  tactics: 122,
  skills: {
    Magery: 111.9,
    Meditation: 73.8,
    'Evaluating Intelligence': 112.5,
    'Resisting Spells': 122.9,
    Parrying: 80,
    'Detecting Hidden': 100,
  },
  armor: 70,
  resists: {
    physical: [67, 67],
    fire: [80, 90],
    cold: [70, 80],
    poison: [60, 70],
    energy: [60, 70],
  },
  damageTypes: { physical: 75, fire: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  sound: 362,
  sounds: { idle: 0x2d3, hurt: 0x2d1 },
  dispels: true,
  abilities: [castsSpells(), fireBreath(), poisonBite({ level: 3, chance: 0.5 })],
  loot: [...lootPack('filthy rich', 3), ...lootPack('gems', 5)],
  since: 'hs',
});
