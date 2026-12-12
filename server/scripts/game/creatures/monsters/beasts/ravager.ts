import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A ravager. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ravager', {
  name: 'a ravager',
  bodies: [314],
  hits: [161, 175],
  damage: [15, 20],
  str: 263,
  dex: 113,
  int: 78,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 88,
  skills: { 'Resisting Spells': 62.6 },
  armor: 54,
  resists: {
    physical: [50, 60],
    fire: [50, 60],
    cold: [60, 70],
    poison: [30, 40],
    energy: [20, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 357,
  loot: [...lootPack('rich')],
  since: 'aos',
});
