import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A chaos daemon. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('chaos daemon', {
  name: 'a chaos daemon',
  bodies: [792],
  hits: [91, 110],
  damage: [12, 17],
  str: 118,
  dex: 186,
  int: 68,
  stepSeconds: 0.4,
  wrestling: 98,
  tactics: 75,
  skills: { 'Resisting Spells': 90.1 },
  armor: 15,
  resists: {
    physical: [50, 60],
    fire: [60, 70],
    cold: [40, 50],
    poison: [20, 30],
    energy: [20, 30],
  },
  damageTypes: { physical: 85, fire: 15 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 1001,
  loot: [...lootPack('average'), ...lootPack('meager')],
  since: 'aos',
});
