import { creature, poisonBite } from '@uojs/server/scripting';

/**
 * A descicated myrmidex larvae. Goes for people on sight, poisons with its blows (lesser).
 * No poison up to lesser harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('descicated myrmidex larvae', {
  name: 'a descicated myrmidex larvae',
  bodies: [1293],
  hue: 0xb85,
  hits: [446, 588],
  damage: [5, 10],
  str: 400,
  dex: 88,
  int: 20,
  stepSeconds: 0.4,
  wrestling: 58,
  tactics: 65,
  skills: { 'Resisting Spells': 36.8, Poisoning: 90, 'Detecting Hidden': 35 },
  resists: {
    physical: [20, 25],
    fire: [10, 20],
    cold: [15, 25],
    poison: [40, 50],
    energy: [10, 20],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  gold: [20, 40],
  poisonImmune: 0,
  sound: 959,
  abilities: [poisonBite({ level: 0, chance: 0.5 })],
  since: 'tol',
});
