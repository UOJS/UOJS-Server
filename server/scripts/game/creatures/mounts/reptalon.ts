import { creature, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A reptalon, from Mondain's Legacy on. Goes for people on sight, breathes fire.
 * It can be tamed, by a tamer of 101.1 or better. Its body yields 5 meat, 10 hides.
 * Its master may ride it.
 * Taming it costs it half its stats and hit points (skills/animal-taming.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('reptalon', {
  name: 'a reptalon',
  since: 'ml',
  bodies: [276],
  hits: [833, 931],
  damage: [21, 28],
  str: 1013,
  dex: 158,
  int: 270,
  stepSeconds: 0.35,
  wrestling: 110,
  tactics: 105,
  anatomy: 58,
  skills: { 'Resisting Spells': 83.2 },
  resists: {
    physical: [53, 64],
    fire: [35, 45],
    cold: [36, 45],
    poison: [52, 63],
    energy: [71, 83],
  },
  damageTypes: { physical: 0, poison: 25, energy: 75 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 101.1,
  eats: ['meat'],
  petSlots: 4,
  carves: { meat: 5, hides: 10 },
  sound: 362,
  abilities: [fireBreath()],
  loot: [...lootPack('ultra rich', 3)],
  ridable: true,
  statLossAfterTame: true,
});
