import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A pixie. Goes on sight only for those whose karma is below nothing, casts spells.
 * Its body yields 1 meat, 5 hides.
 * From Mondain's Legacy, three in ten leave a pixie leg.
 * It is named as the innocent are, and may be fought with no crime in it.
 * One in fifty carries a stone statue or bust.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('pixie', {
  name: 'a pixie',
  bodies: [128],
  hits: [13, 18],
  damage: [9, 15],
  str: 26,
  dex: 351,
  int: 226,
  stepSeconds: 0.4,
  wrestling: 11,
  tactics: 15,
  skills: {
    'Evaluating Intelligence': 95.1,
    Magery: 95.1,
    Meditation: 95.1,
    'Resisting Spells': 125.3,
  },
  armor: 100,
  resists: {
    physical: [80, 90],
    fire: [40, 50],
    cold: [40, 50],
    poison: [40, 50],
    energy: [40, 50],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'evil',
  notoriety: 'innocent',
  initialInnocent: true,
  carves: { meat: 1, hides: 5 },
  sound: 1127,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('low scrolls'),
    ...lootPack('gems', 2),
    { item: 'pixie leg', chance: 0.3, since: 'ml' },
    {
      item: [0x139a, 0x1227, 0x139b, 0x1226, 0x139c, 0x1224, 0x1225, 0x12cb, 0x12ca],
      chance: 0.02,
    },
  ],
});
