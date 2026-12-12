import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A frost ooze. Goes for people on sight.
 * It carries one gem or two.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('frost ooze', {
  name: 'a frost ooze',
  bodies: [94],
  hits: [13, 17],
  damage: [3, 9],
  str: 24,
  dex: 19,
  int: 18,
  stepSeconds: 0.4,
  wrestling: 33,
  tactics: 27,
  skills: { 'Resisting Spells': 7.6 },
  armor: 38,
  resists: { physical: [15, 20], cold: [40, 50], poison: [20, 30], energy: [10, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 456,
  loot: [...lootPack('gems', [1, 2])],
});
