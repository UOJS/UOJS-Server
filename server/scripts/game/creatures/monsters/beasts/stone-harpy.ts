import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A stone harpy. Goes for people on sight.
 * Its body yields 1 meat, 50 feathers.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('stone harpy', {
  name: 'a stone harpy',
  bodies: [73],
  hits: [178, 192],
  damage: [8, 16],
  str: 308,
  dex: 98,
  int: 63,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 85,
  skills: { 'Resisting Spells': 57.6 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [20, 30],
    cold: [10, 20],
    poison: [30, 40],
    energy: [30, 40],
  },
  damageTypes: { physical: 75, poison: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1, feathers: 50 },
  sound: 402,
  sounds: { idle: 0x396, anger: 0x394, attack: 0x394, hurt: 0x397, death: 0x395 },
  loot: [...lootPack('average', 2), ...lootPack('gems', 2)],
});
