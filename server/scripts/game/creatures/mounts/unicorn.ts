import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A unicorn. Goes for people on sight, casts spells.
 * No poison up to lethal harms it. It can be tamed, by a tamer of 95.1 or better. Its body yields 3 meat, 10 hides.
 * Its master may ride it.
 * From Mondain's Legacy three in ten leave unicorn ribs.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('unicorn', {
  name: 'a unicorn',
  bodies: [122],
  hits: [191, 210],
  damage: [16, 22],
  str: 311,
  dex: 106,
  int: 206,
  stepSeconds: 0.4,
  wrestling: 87,
  tactics: 21,
  skills: {
    'Evaluating Intelligence': 85.1,
    Magery: 70.1,
    Meditation: 55.1,
    'Resisting Spells': 82.7,
  },
  resists: {
    physical: [55, 65],
    fire: [25, 40],
    cold: [25, 40],
    poison: [55, 65],
    energy: [25, 40],
  },
  damageTypes: { physical: 75, energy: 25 },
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
  poisonImmune: 4,
  carves: { meat: 3, hides: 10 },
  sound: 1212,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('low scrolls'),
    ...lootPack('potions'),
    { item: 'unicorn ribs', chance: 0.3, since: 'ml' },
  ],
  ridable: true,
});
