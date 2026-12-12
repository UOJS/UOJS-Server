import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A mimic. Goes for people on sight, casts spells.
 * From Stygian Abyss on. It carries twenty of a reagent.
 * Three in a hundred leave a lucky coin.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('mimic', {
  name: 'a mimic',
  bodies: [729],
  hits: [543, 543],
  damage: [13, 20],
  str: 281,
  dex: 140,
  int: 261,
  stepSeconds: 0.4,
  wrestling: 92,
  tactics: 99,
  skills: {
    'Evaluating Intelligence': 100,
    Magery: 107.5,
    Meditation: 100,
    'Resisting Spells': 126.5,
  },
  resists: {
    physical: [63, 63],
    fire: [43, 43],
    cold: [36, 36],
    poison: [37, 37],
    energy: [42, 42],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x619, anger: 0x616, hurt: 0x618, death: 0x617 },
  since: 'sa',
  abilities: [castsSpells()],
  loot: [
    ...lootPack('filthy rich', 4),
    ...lootPack('medium scrolls'),
    { item: REAGENTS, amount: 20 },
    { item: 'lucky coin', chance: 0.03 },
  ],
});
