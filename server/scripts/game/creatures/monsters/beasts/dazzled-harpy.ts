import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A dazzled harpy. Goes for people on sight.
 * Its body yields 4 meat, 50 feathers. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dazzled harpy', {
  name: 'a dazzled harpy',
  bodies: [30],
  hits: [120, 140],
  damage: [5, 7],
  str: 108,
  dex: 98,
  int: 63,
  stepSeconds: 0.4,
  wrestling: 75,
  tactics: 85,
  skills: { 'Resisting Spells': 57.5 },
  armor: 28,
  resists: {
    physical: [25, 30],
    fire: [10, 20],
    cold: [10, 30],
    poison: [20, 30],
    energy: [10, 20],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 4, feathers: 50, meatKind: 'bird' },
  sound: 402,
  sounds: { idle: 0x396, anger: 0x394, attack: 0x394, hurt: 0x397, death: 0x395 },
  loot: [...lootPack('meager')],
  since: 'hs',
});
