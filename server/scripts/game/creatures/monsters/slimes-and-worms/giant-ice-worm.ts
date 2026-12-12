import { creature, poisonBite } from '@uojs/server/scripting';

/**
 * A giant ice worm. Goes for people on sight, poisons with its blows (greater).
 * No poison up to greater harms it. It can be tamed, by a tamer of 71.1 or better,
 * once beaten down to a tenth of its health, and loses half its stats and hit
 * points when it is, in every era.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('giant ice worm', {
  name: 'a giant ice worm',
  bodies: [89],
  hits: [130, 147],
  damage: [7, 17],
  str: 231,
  dex: 88,
  int: 76,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 78,
  skills: { Poisoning: 85.1, 'Resisting Spells': 52.6 },
  armor: 40,
  resists: { physical: [30, 35], fire: [0, 0], cold: [80, 90], poison: [15, 25], energy: [10, 20] },
  damageTypes: { physical: 10, cold: 90 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 71.1,
  subdueBeforeTame: true,
  poisonImmune: 2,
  sound: 220,
  abilities: [poisonBite({ level: 2, chance: 0.5 })],
});
