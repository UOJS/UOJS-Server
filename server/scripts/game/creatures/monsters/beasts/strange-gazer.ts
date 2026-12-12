import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A strange gazer. Goes for people on sight, casts spells.
 * Its body yields 1 meat.
 * It carries four nightshade.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('strange gazer', {
  name: 'a strange gazer',
  bodies: [22],
  hits: [60, 90],
  damage: [5, 10],
  str: 115,
  dex: 105,
  int: 155,
  stepSeconds: 0.4,
  wrestling: 60,
  tactics: 60,
  skills: { 'Evaluating Intelligence': 60, Magery: 60, 'Resisting Spells': 70, Meditation: 75 },
  armor: 36,
  resists: {
    physical: [35, 40],
    fire: [40, 50],
    cold: [20, 30],
    poison: [10, 20],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 377,
  abilities: [castsSpells()],
  loot: [...lootPack('meager', 2), { item: 'nightshade', amount: 4 }],
  since: 'hs',
});
