import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Triceratops. Goes for people on sight.
 * It can be tamed, by a tamer of 102 or better. Its body yields 3 meat, 11 hides.
 * Taming it costs it half its stats and hit points (skills/animal-taming.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('triceratops', {
  name: 'Triceratops',
  since: 'tol',
  bodies: [1415],
  hits: [1100, 1200],
  damage: [21, 28],
  str: 1200,
  dex: 160,
  int: 295,
  stepSeconds: 0.4,
  wrestling: 100,
  tactics: 95,
  anatomy: 70,
  skills: { 'Detecting Hidden': 75, Parrying: 52.5 },
  resists: {
    physical: [70, 80],
    fire: [40, 50],
    cold: [40, 50],
    poison: [30, 40],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 102,
  eats: ['fruits and vegetables'],
  petSlots: 3,
  carves: { meat: 3, hides: 11 },
  sounds: { idle: 0x673, anger: 0x670, hurt: 0x672, death: 0x671 },
  loot: [...lootPack('rich')],
  statLossAfterTame: true,
});
