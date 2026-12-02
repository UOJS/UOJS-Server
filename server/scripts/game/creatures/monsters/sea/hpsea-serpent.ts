import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A sea serpent. Goes for people on sight.
 * Its body yields 10 hides.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('hpsea serpent', {
  name: 'a sea serpent',
  bodies: [150],
  hits: [110, 127],
  damage: [7, 13],
  str: 197,
  dex: 72,
  int: 74,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 65,
  skills: { 'Resisting Spells': 67.6 },
  armor: 30,
  resists: {
    physical: [25, 35],
    fire: [50, 60],
    cold: [30, 40],
    poison: [30, 40],
    energy: [15, 20],
  },
  aggroRange: 10,
  swims: true,
  waterOnly: true,
  carves: { hides: 10, scales: { amount: 8, colour: 'blue' } },
  sound: 447,
  loot: [...lootPack('meager')],
  since: 'hs',
});
