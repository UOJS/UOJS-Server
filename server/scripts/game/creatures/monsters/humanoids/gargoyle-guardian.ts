import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * Abyss Guardian. Fights only when it is attacked, casts spells.
 * Its body yields 1 meat.
 * One in five carries a gargoyle's pickaxe.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gargoyle guardian', {
  name: 'Abyss Guardian',
  bodies: [755],
  hue: 0x481,
  hits: [482, 485],
  damage: [1000, 1150],
  str: 805,
  dex: 126,
  int: 176,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  anatomy: 75,
  skills: {
    'Resisting Spells': 140.2,
    Swordsmanship: 95.1,
    'Mace Fighting': 95.1,
    Fencing: 95.1,
    Magery: 95.2,
    'Evaluating Intelligence': 95.1,
    Meditation: 95.1,
  },
  armor: 50,
  resists: {
    physical: [40, 60],
    fire: [60, 70],
    cold: [15, 25],
    poison: [15, 25],
    energy: [15, 25],
  },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  carves: { meat: 1 },
  sound: 372,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('rich'),
    ...lootPack('medium scrolls'),
    ...lootPack('gems', 2),
    { item: "gargoyle's pickaxe", chance: 0.2 },
  ],
});
