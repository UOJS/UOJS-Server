import { creature, fireBreath } from '@uojs/server/scripting';

/**
 * A silver steed. Fights only when it is attacked, breathes fire.
 * Its master may ride it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('holy steed', {
  name: 'a silver steed',
  bodies: [117],
  hits: [298, 315],
  damage: [16, 22],
  str: 511,
  dex: 96,
  int: 106,
  stepSeconds: 0.4,
  wrestling: 87,
  tactics: 99,
  skills: { 'Resisting Spells': 27.6 },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [30, 40],
    cold: [30, 40],
    poison: [30, 40],
    energy: [20, 30],
  },
  damageTypes: { physical: 40, fire: 40, energy: 20 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  abilities: [fireBreath()],
  ridable: true,
});
