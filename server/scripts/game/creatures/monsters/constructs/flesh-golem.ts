import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A flesh golem. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('flesh golem', {
  name: 'a flesh golem',
  bodies: [304],
  hits: [106, 120],
  damage: [18, 22],
  str: 188,
  dex: 63,
  int: 58,
  stepSeconds: 0.4,
  wrestling: 65,
  tactics: 68,
  skills: { 'Resisting Spells': 62.6 },
  armor: 34,
  resists: {
    physical: [50, 60],
    fire: [25, 35],
    cold: [15, 25],
    poison: [60, 70],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 684,
  loot: [...lootPack('average')],
});
