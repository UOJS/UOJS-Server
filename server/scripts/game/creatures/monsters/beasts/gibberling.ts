import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A gibberling. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gibberling', {
  name: 'a gibberling',
  bodies: [307],
  hits: [85, 99],
  damage: [12, 17],
  str: 153,
  dex: 113,
  int: 68,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 80,
  skills: { 'Resisting Spells': 57.6 },
  armor: 27,
  resists: {
    physical: [45, 55],
    fire: [25, 35],
    cold: [25, 35],
    poison: [10, 20],
    energy: [30, 40],
  },
  damageTypes: { physical: 0, fire: 40, energy: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 422,
  loot: [...lootPack('meager')],
  since: 'aos',
});
