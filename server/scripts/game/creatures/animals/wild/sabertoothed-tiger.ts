import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Saber-toothed tiger. Fights only when it is attacked.
 * It can be tamed, by a tamer of 102 or better. Its body yields 3 meat, 11 hides.
 * Taming it costs it half its stats and hit points (skills/animal-taming.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('sabertoothed tiger', {
  name: 'saber-toothed tiger',
  since: 'tol',
  bodies: [1416],
  hits: [362, 423],
  damage: [21, 28],
  str: 510,
  dex: 395,
  int: 456,
  stepSeconds: 0.4,
  wrestling: 103,
  tactics: 95,
  skills: { Parrying: 107.5, 'Detecting Hidden': 75 },
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [50, 60],
    poison: [30, 40],
    energy: [40, 50],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  taming: 102,
  eats: ['meat'],
  petSlots: 2,
  carves: { meat: 3, hides: 11 },
  sounds: { idle: 0x673, anger: 0x670, hurt: 0x672, death: 0x671 },
  loot: [...lootPack('rich')],
  statLossAfterTame: true,
});
