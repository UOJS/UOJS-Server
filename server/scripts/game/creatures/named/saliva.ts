import { creature, lootPack } from '@uojs/server/scripting';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * A saliva, from Mondain's Legacy on. Goes for people on sight.
 * Its body yields 4 meat, 50 feathers. It rummages through corpses.
 * Its body holds its feather, for Heartwood's quest, and one time in ten a pet parrot.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('saliva', {
  name: 'a saliva',
  since: 'ml',
  bodies: [30],
  hue: 0x11e,
  hits: [409, 842],
  damage: [19, 28],
  str: 171,
  dex: 173,
  int: 123,
  stepSeconds: 0.4,
  wrestling: 118,
  tactics: 135,
  skills: { 'Resisting Spells': 87.2 },
  armor: 28,
  resists: {
    physical: [46, 47],
    fire: [32, 40],
    cold: [34, 49],
    poison: [40, 48],
    energy: [35, 39],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  carves: { meat: 4, feathers: 50, meatKind: 'bird' },
  sound: 402,
  sounds: { idle: 0x396, anger: 0x394, attack: 0x394, hurt: 0x397, death: 0x395 },
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 2),
    { item: 'salivas feather' },
    { item: 'pet parrot', chance: 0.1 },
  ],
});
