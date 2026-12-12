import { creature, lootPack } from '@uojs/server/scripting';
import { REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * An orcish lord. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries a ringmail tunic, a lockpick, mortar and pestle, bottle, raw ribs or shovel, and three times in ten a reagent.
 * From Age of Shadows one in five carries a bola ball, and from High Seas one in two yeast.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('orcish lord', {
  name: 'an orcish lord',
  bodies: [138],
  hits: [95, 123],
  damage: [4, 14],
  str: 181,
  dex: 103,
  int: 73,
  stepSeconds: 0.4,
  wrestling: 73,
  tactics: 83,
  skills: { 'Resisting Spells': 77.6, Swordsmanship: 72.6 },
  resists: {
    physical: [25, 35],
    fire: [30, 40],
    cold: [20, 30],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 1114,
  loot: [
    ...lootPack('meager'),
    ...lootPack('average'),
    { item: ['lockpick', 0x0e9b, 'bottle', 0x09f1, 'shovel'] }, // a lockpick, a mortar and pestle, a bottle, raw ribs or a shovel
    { item: 'ringmail chest' },
    { item: REAGENTS, chance: 0.3 },
    { item: 'bola ball', chance: 0.2, since: 'aos' },
    { item: 'yeast', chance: 0.5, since: 'hs' },
  ],
});
