import { creature, lootPack } from '@uojs/server/scripting';
import { NECRO_REAGENTS } from '../../_tokuno-creatures.ts';

/**
 * An orc chopper. Goes for people on sight.
 * Its body yields 1 meat. It rummages through corpses.
 * It carries logs, boards, an executioner's axe and a double axe; an arrow, a lockpick, a shaft, ribs, a bandage, wine or cider; and from Age of Shadows a necromancer's reagent.
 * From High Seas one in two carries yeast.
 * From Age of Shadows one in ten leaves an evil orc helm.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('orc chopper', {
  name: 'an orc chopper',
  bodies: [7],
  hue: 0x96d,
  hits: [97, 139],
  damage: [4, 13],
  str: 196,
  dex: 103,
  int: 73,
  stepSeconds: 0.4,
  wrestling: 73,
  tactics: 83,
  skills: { 'Resisting Spells': 72.6 },
  armor: 54,
  resists: {
    physical: [25, 35],
    fire: [30, 40],
    cold: [15, 25],
    poison: [15, 25],
    energy: [25, 30],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 1 },
  sound: 1114,
  loot: [
    ...lootPack('meager', 2),
    { item: 'log', amount: [1, 10] },
    { item: 'board', amount: [10, 20] },
    { item: 0x0f45 }, // executioner's axe
    { item: ['arrow', 'lockpick', 'shaft', 0x09f2, 'bandage', 'bottle of wine', 'jug of cider'] }, // an arrow, a lockpick, a shaft, ribs, a bandage, wine or cider
    { item: NECRO_REAGENTS, amount: 1, since: 'aos' },
    { item: 'double axe' },
    { item: 'yeast', chance: 0.5, since: 'hs' },
    { item: 'evil orc helm', chance: 0.1, since: 'aos' },
  ],
});
