import { creature, castsSpells, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A spectre. Goes for people on sight, casts spells.
 * No poison up to lethal harms it.
 * It carries ten of a reagent.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('spectre', {
  name: 'a spectre',
  bodies: [26],
  hue: 0x4001,
  hits: [46, 60],
  damage: [7, 11],
  str: 88,
  dex: 86,
  int: 48,
  stepSeconds: 0.4,
  wrestling: 50,
  tactics: 53,
  skills: { 'Evaluating Intelligence': 62.6, Magery: 62.6, 'Resisting Spells': 62.6 },
  armor: 28,
  resists: { physical: [25, 30], cold: [15, 25], poison: [10, 20] },
  damageTypes: { physical: 50, cold: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 1154,
  abilities: [castsSpells()],
  loot: [...lootPack('meager'), { item: REAGENTS, amount: 10 }],
});
