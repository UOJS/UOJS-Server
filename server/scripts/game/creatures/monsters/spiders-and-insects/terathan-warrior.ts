import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A terathan warrior. Goes for people on sight.
 * Its body yields 4 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('terathan warrior', {
  name: 'a terathan warrior',
  bodies: [70],
  hits: [100, 129],
  damage: [7, 17],
  str: 191,
  dex: 121,
  int: 53,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 90,
  skills: { Poisoning: 70.1, 'Resisting Spells': 67.6 },
  armor: 30,
  resists: {
    physical: [30, 35],
    fire: [20, 30],
    cold: [25, 35],
    poison: [30, 40],
    energy: [25, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 4 },
  sound: 589,
  loot: [...lootPack('average')],
});
