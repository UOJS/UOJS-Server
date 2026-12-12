import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A terathan drone. Goes for people on sight.
 * Its body yields 4 meat.
 * It carries two spiders' silk.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('terathan drone', {
  name: 'a terathan drone',
  bodies: [71],
  hits: [22, 39],
  damage: [6, 12],
  str: 51,
  dex: 121,
  int: 33,
  stepSeconds: 0.4,
  wrestling: 45,
  tactics: 40,
  skills: { Poisoning: 50.1, 'Resisting Spells': 37.6 },
  armor: 24,
  resists: {
    physical: [20, 25],
    fire: [10, 20],
    cold: [15, 25],
    poison: [30, 40],
    energy: [15, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 4 },
  sound: 594,
  loot: [...lootPack('meager'), { item: "spiders' silk", amount: 2 }],
});
