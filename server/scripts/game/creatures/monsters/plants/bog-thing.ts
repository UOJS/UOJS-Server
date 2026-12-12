import { creature, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * A bog thing. Goes for people on sight.
 * No poison up to lethal harms it.
 * It carries two seeds, three of one reagent, and ten logs, or one time in four ten boards.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('bog thing', {
  name: 'a bog thing',
  bodies: [780],
  hits: [481, 540],
  damage: [10, 23],
  str: 851,
  dex: 56,
  int: 43,
  stepSeconds: 1,
  wrestling: 73,
  tactics: 78,
  skills: { 'Resisting Spells': 92.6 },
  armor: 28,
  resists: {
    physical: [30, 40],
    fire: [20, 25],
    cold: [10, 15],
    poison: [40, 50],
    energy: [20, 25],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  loot: [
    ...lootPack('average', 2),
    { item: 'seed' },
    { item: 'seed' },
    { item: ['board', 'log', 'log', 'log'], amount: 10 },
    { item: REAGENTS, amount: 3 },
  ],
});
