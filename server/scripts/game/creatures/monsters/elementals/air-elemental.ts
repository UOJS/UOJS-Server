import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An air elemental. Goes for people on sight, casts spells.
 * From Age of Shadows one in six carries a necromancer's scroll: Pain Spike, Poison Strike, Strangle or Vengeful Spirit.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('air elemental', {
  name: 'an air elemental',
  bodies: [13],
  hue: 0x4001,
  hits: [76, 93],
  damage: [8, 10],
  str: 141,
  dex: 176,
  int: 113,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 70,
  skills: { 'Evaluating Intelligence': 67.6, Magery: 67.6, 'Resisting Spells': 67.6 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [15, 25],
    cold: [10, 20],
    poison: [10, 20],
    energy: [25, 35],
  },
  damageTypes: { physical: 20, cold: 40, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 655,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('low scrolls'),
    ...lootPack('medium scrolls'),
    { item: [0x2268, 0x2269, 0x226a, 0x226d], chance: 4 / 24, since: 'aos' },
  ],
});
