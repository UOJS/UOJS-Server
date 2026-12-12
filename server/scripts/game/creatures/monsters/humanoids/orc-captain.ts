import { creature, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS } from '../../_tokuno-creatures.ts';
import { ORC_NAMES, namedFrom } from './_tribal-names.ts';

/**
 * An orc. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries an arrow, a lockpick, a shaft, ribs, a bandage, a bottle of wine or a jug of cider; from Age of Shadows a necromancer's reagent; and from Mondain's Legacy, one in twenty, a stout whip.
 * From High Seas one in two carries yeast.
 * Each is called by a name of its people's (_tribal-names.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('orc captain', {
  name: 'an orc',
  bodies: [7],
  hits: [67, 87],
  damage: [5, 15],
  str: 128,
  dex: 118,
  int: 98,
  stepSeconds: 0.4,
  wrestling: 0,
  tactics: 93,
  skills: { 'Resisting Spells': 77.6, Swordsmanship: 82.6 },
  armor: 34,
  resists: { physical: [30, 35], fire: [10, 20], cold: [15, 25], poison: [5, 10], energy: [5, 10] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 1114,
  loot: [
    ...lootPack('meager', 2),
    { item: ['arrow', 'lockpick', 'shaft', 0x09f2, 'bandage', 'bottle of wine', 'jug of cider'] }, // an arrow, a lockpick, a shaft, ribs, a bandage, wine or cider
    { item: NECRO_REAGENTS, amount: 1, since: 'aos' },
    { item: 'stout whip', chance: 0.05, since: 'ml' },
    { item: 'yeast', chance: 0.5, since: 'hs' },
  ],
  onSpawn: namedFrom(ORC_NAMES),
});
