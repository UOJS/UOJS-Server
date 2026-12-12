import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A ki-rin. Goes for people on sight, casts spells.
 * It can be tamed, by a tamer of 95.1 or better. Its body yields 3 meat, 10 hides.
 * Its master may ride it.
 * From Mondain's Legacy three in ten leave ki-rin brains.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('kirin', {
  name: 'a ki-rin',
  bodies: [132],
  hits: [191, 210],
  damage: [16, 22],
  str: 311,
  dex: 96,
  int: 206,
  stepSeconds: 0.4,
  wrestling: 87,
  tactics: 21,
  skills: {
    'Evaluating Intelligence': 85.1,
    Magery: 80.2,
    Meditation: 95.1,
    'Resisting Spells': 92.7,
  },
  resists: {
    physical: [55, 65],
    fire: [35, 45],
    cold: [25, 35],
    poison: [25, 35],
    energy: [25, 35],
  },
  damageTypes: { physical: 70, fire: 10, cold: 10, energy: 10 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  // It goes only for those whose karma is below nothing, and fights back whoever strikes it.
  goesFor: 'evil',
  // Blue while it is nobody's, and yet fought freely with no crime in it.
  notoriety: 'innocent',
  initialInnocent: true,
  taming: 95.1,
  eats: ['fruits and vegetables', 'grains and hay'],
  petSlots: 2,
  carves: { meat: 3, hides: 10 },
  sound: 965,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('low scrolls'),
    ...lootPack('potions'),
    { item: 'kirin brains', chance: 0.3, since: 'ml' },
  ],
  ridable: true,
});
