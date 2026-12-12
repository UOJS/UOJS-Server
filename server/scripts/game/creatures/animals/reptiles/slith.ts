import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A slith, from Stygian Abyss on. Goes for people on sight, breathes fire.
 * It can be tamed, by a tamer of 80.7 or better. Its body yields 6 meat, 10 hides.
 * One in twenty leaves a slith eye.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('slith', {
  name: 'a slith',
  since: 'sa',
  bodies: [734],
  hits: [84, 85],
  damage: [6, 24],
  str: 133,
  dex: 74,
  int: 13,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 76,
  skills: { 'Resisting Spells': 61.3 },
  resists: { physical: [35, 40], fire: [35, 45], poison: [25, 35], energy: [25, 30] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 80.7,
  eats: ['meat'],
  carves: { meat: 6, hides: 10, dragonBlood: 8 },
  abilities: [fireBreath()],
  loot: [
    ...lootPack('average', 2),
    { item: 'ancient pottery fragments', chance: 0.125 },
    { item: 'tattered ancient scroll', chance: 0.125 },
    { item: 'slith eye', chance: 0.05 },
  ],
});
