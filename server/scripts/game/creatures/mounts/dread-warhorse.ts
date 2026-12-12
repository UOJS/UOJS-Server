import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A dread warhorse. Goes for people on sight, casts spells.
 * It can be tamed, by a tamer of 108 or better. Its body yields 5 meat, 10 hides.
 * Its master may ride it.
 * It came with Mondain's Legacy, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('dread warhorse', {
  name: 'a dread warhorse',
  since: 'ml',
  bodies: [116],
  hue: 0x497,
  hits: [555, 650],
  damage: [20, 26],
  str: 528,
  dex: 107,
  int: 130,
  stepSeconds: 0.4,
  wrestling: 98,
  tactics: 109,
  skills: { 'Evaluating Intelligence': 17.3, Magery: 44.5, 'Resisting Spells': 92.4 },
  armor: 60,
  resists: {
    physical: [65, 75],
    fire: [20, 40],
    cold: [20, 40],
    poison: [50, 60],
    energy: [40, 50],
  },
  damageTypes: { physical: 40, poison: 20, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 108,
  eats: ['meat'],
  petSlots: 3,
  carves: { meat: 5, hides: 10 },
  sound: 168,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('average'),
    ...lootPack('low scrolls'),
    ...lootPack('potions'),
  ],
  ridable: true,
});
