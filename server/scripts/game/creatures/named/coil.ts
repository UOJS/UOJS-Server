import { creature, lootPack, poisonBite } from '@uojs/server/scripting';
import { setPieceDrop } from '../../items/_item-sets.ts';
import { arcanistScrolls } from './_arcanist-scrolls.ts';

/**
 * Coil, from Mondain's Legacy on. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it. Its body yields 1 meat, 48 hides.
 * Its body holds its fang, for Heartwood's quest, and a bone.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('coil', {
  name: 'Coil',
  since: 'ml',
  bodies: [92],
  hue: 0x3f,
  hits: [628, 1291],
  damage: [19, 28],
  str: 274,
  dex: 243,
  int: 115,
  stepSeconds: 0.4,
  wrestling: 130,
  tactics: 136,
  anatomy: 129,
  skills: { Poisoning: 121.8, 'Resisting Spells': 107.7, 'Detecting Hidden': 52.5 },
  armor: 40,
  resists: {
    physical: [56, 62],
    fire: [25, 29],
    cold: [25, 30],
    poison: [100, 100],
    energy: [27, 30],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  poisonImmune: 4,
  carves: { meat: 1, hides: 48 },
  sound: 219,
  abilities: [poisonBite({ level: 4, chance: 0.5 })],
  loot: [
    arcanistScrolls(0, 1),
    ...lootPack('ultra rich', 3),
    { item: 'coils fang' },
    { item: 0x0f7e },
  ],
  // One time in 40, one of 5 pieces of the item sets in its body.
  onDeath: setPieceDrop(0.025, [
    'assassin chest',
    'death gloves',
    'leafweave legs',
    'hunter legs',
    'myrmidon legs',
  ]),
});
