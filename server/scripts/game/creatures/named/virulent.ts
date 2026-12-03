import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';
import { setPieceDrop } from '../../items/_item-sets.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Virulent, from Mondain's Legacy on. Goes for people on sight, casts spells, poisons with its blows (lethal).
 * No poison up to lethal harms it.
 * It carries eight spiders' silk, and one time in ten its body holds a pet parrot.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('virulent', {
  name: 'Virulent',
  since: 'ml',
  bodies: [11],
  hue: 0x8ff,
  hits: [616, 740],
  damage: [15, 25],
  str: 230,
  dex: 175,
  int: 372,
  stepSeconds: 0.4,
  wrestling: 102,
  tactics: 100,
  skills: {
    'Resisting Spells': 85.7,
    Poisoning: 120,
    Magery: 112,
    'Evaluating Intelligence': 109.8,
  },
  resists: {
    physical: [60, 68],
    fire: [40, 49],
    cold: [41, 50],
    poison: [100, 100],
    energy: [40, 49],
  },
  damageTypes: { physical: 20, poison: 80 },
  aggroRange: 10,
  poisonImmune: 4,
  sound: 1170,
  abilities: [castsSpells(), poisonBite({ level: 4, chance: 0.5 })],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 4),
    { item: 0x0f8d, amount: 8 },
    { item: 'pet parrot', chance: 0.1 },
  ],
  // One time in 40, one of 2 pieces of the item sets in its body.
  onDeath: setPieceDrop(0.025, ['hunter legs', 'malekis honor']),
});
