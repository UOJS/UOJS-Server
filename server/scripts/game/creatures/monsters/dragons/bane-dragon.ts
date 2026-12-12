import { creature, castsSpells, poisonBite } from '@uojs/server/scripting';

/**
 * Bane Dragon. Fights only when it is attacked, casts spells, poisons with its blows (lethal).
 * It can be tamed, by a tamer of 107.1 or better.
 * Its master may ride it. A wild one is always named as a murderer is.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bane dragon', {
  name: 'Bane Dragon',
  bodies: [794],
  hue: 0x497,
  hits: [550, 650],
  damage: [20, 26],
  str: 528,
  dex: 105,
  int: 133,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 110,
  anatomy: 10,
  skills: { 'Resisting Spells': 85, Magery: 45, 'Evaluating Intelligence': 35, Meditation: 35 },
  resists: {
    physical: [60, 70],
    fire: [40, 50],
    cold: [30, 45],
    poison: [50, 60],
    energy: [20, 40],
  },
  damageTypes: { physical: 50, cold: 25, poison: 25 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  notoriety: 'murderer',
  taming: 107.1,
  petSlots: 3,
  sound: 362,
  abilities: [castsSpells(), poisonBite({ level: 4, chance: 0.5 })],
  ridable: true,
  since: 'sa',
});
