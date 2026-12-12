import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Lion. Goes for people on sight.
 * It can be tamed, by a tamer of 96 or better. Its body yields 5 meat, 11 hides.
 * Taming it costs it half its stats and hit points (skills/animal-taming.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('lion', {
  name: 'Lion',
  since: 'tol',
  bodies: [1426],
  hits: [350, 370],
  damage: [16, 22],
  str: 715,
  dex: 210,
  int: 130,
  stepSeconds: 0.4,
  wrestling: 105,
  tactics: 105,
  skills: { Parrying: 95, 'Detecting Hidden': 80 },
  resists: {
    physical: [40, 50],
    fire: [35, 45],
    cold: [30, 40],
    poison: [30, 40],
    energy: [20, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 96,
  eats: ['meat'],
  petSlots: 2,
  carves: { meat: 5, hides: 11 },
  sound: 1007,
  sounds: { idle: 0x673, anger: 0x670, hurt: 0x672, death: 0x671 },
  loot: [...lootPack('rich')],
  statLossAfterTame: true,
});
