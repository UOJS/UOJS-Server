import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A gargoyle shade, from Stygian Abyss on. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * It carries ten of one reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('gargoyle shade', {
  name: 'a gargoyle shade',
  since: 'sa',
  bodies: [4],
  hue: 0x4001,
  hits: [60, 64],
  damage: [7, 14],
  str: 77,
  dex: 79,
  int: 42,
  stepSeconds: 0.4,
  wrestling: 51,
  tactics: 56,
  skills: {
    'Evaluating Intelligence': 61.3,
    Magery: 65.4,
    'Resisting Spells': 61.3,
    'Detecting Hidden': 35,
  },
  armor: 28,
  resists: { physical: [35, 60], fire: [40, 50], cold: [10, 20], poison: [20, 35] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 1154,
  abilities: [castsSpells()],
  loot: [...lootPack('meager'), { item: REAGENTS, amount: 10 }],
});
