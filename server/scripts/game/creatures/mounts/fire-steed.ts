import { creature, fireBreath } from '@uojs/server/scripting';

/**
 * A fire steed. Goes for people on sight, breathes fire.
 * It can be tamed, by a tamer of 106 or better.
 * Its master may ride it.
 * It carries 151 to 300 sulfurous ash and 16 to 30 rubies.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('fire steed', {
  name: 'a fire steed',
  bodies: [190],
  hue: 0x489,
  hits: [226, 240],
  damage: [11, 30],
  str: 388,
  dex: 106,
  int: 296,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 100,
  skills: { 'Resisting Spells': 110 },
  resists: {
    physical: [30, 40],
    fire: [70, 80],
    cold: [20, 30],
    poison: [30, 40],
    energy: [30, 40],
  },
  damageTypes: { physical: 20, fire: 80 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 106,
  eats: ['meat'],
  petSlots: 2,
  sound: 168,
  abilities: [fireBreath()],
  ridable: true,
  loot: [
    { item: 0x0f8c, amount: [151, 300] },
    { item: 0x0f13, amount: [16, 30] },
  ],
});
