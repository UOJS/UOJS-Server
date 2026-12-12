import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A titan. Goes for people on sight, casts spells.
 * No poison up to regular harms it. Its body yields 4 meat.
 * One in ten carries a roast pig.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('titan', {
  name: 'a titan',
  bodies: [76],
  hits: [322, 351],
  damage: [13, 16],
  str: 561,
  dex: 136,
  int: 293,
  stepSeconds: 0.4,
  wrestling: 45,
  tactics: 70,
  skills: { 'Evaluating Intelligence': 92.6, Magery: 92.6, 'Resisting Spells': 95.1 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [30, 40],
    cold: [25, 35],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 1,
  carves: { meat: 4 },
  sound: 609,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('average'),
    ...lootPack('medium scrolls'),
    { item: 'roast pig', chance: 0.1 },
  ],
});
