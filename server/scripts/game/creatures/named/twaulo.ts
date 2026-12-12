import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Twaulo. Goes for people on sight.
 * No poison up to regular harms it. Its body yields 1 meat, 8 hides.
 * It carries 500 to 700 arrows.
 * It came with Mondain's Legacy, and is in no era before it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('twaulo', {
  name: 'Twaulo',
  since: 'ml',
  bodies: [101],
  hue: 0x455,
  hits: [7500, 7500],
  damage: [19, 24],
  str: 1851,
  dex: 351,
  int: 901,
  stepSeconds: 0.2,
  wrestling: 98,
  tactics: 95,
  anatomy: 105,
  skills: {
    'Evaluating Intelligence': 0,
    Magery: 0,
    Meditation: 0,
    Archery: 97.6,
    'Resisting Spells': 65.2,
  },
  armor: 50,
  resists: {
    physical: [65, 75],
    fire: [45, 55],
    cold: [50, 60],
    poison: [50, 60],
    energy: [50, 60],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 1,
  carves: { meat: 1, hides: 8 },
  sound: 679,
  onSpawn(self) {
    self.setTitle('of the Glade');
  },
  loot: [
    ...lootPack('ultra rich', 2),
    ...lootPack('average'),
    ...lootPack('gems'),
    { item: 0x0f3f, amount: [500, 700] },
  ],
});
