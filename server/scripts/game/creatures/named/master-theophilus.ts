import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Master Theophilus, from Mondain's Legacy on. Goes for people on sight, casts spells.
 * Its body yields 1 meat. It rummages through corpses.
 * His body may hold disintegrating thesis notes (15 in a hundred).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('master theophilus', {
  name: 'Master Theophilus',
  since: 'ml',
  bodies: [125, 126],
  hue: 0x0,
  hits: [663, 876],
  damage: [15, 20],
  str: 162,
  dex: 277,
  int: 419,
  stepSeconds: 0.4,
  wrestling: 88,
  tactics: 115,
  skills: {
    'Evaluating Intelligence': 129.7,
    Magery: 140.9,
    Meditation: 130.9,
    'Resisting Spells': 129.9,
  },
  armor: 16,
  resists: {
    physical: [55, 60],
    fire: [50, 58],
    cold: [50, 60],
    poison: [50, 60],
    energy: [50, 60],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sounds: { hurt: 0x436, death: 0x423 },
  onSpawn(self) {
    self.setTitle('the necromancer');
  },
  abilities: [castsSpells()],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 3),
    ...lootPack('medium scrolls', 4),
    ...lootPack('high scrolls', 4),
    { item: 'disintegrating thesis notes', chance: 0.15 },
  ],
});
