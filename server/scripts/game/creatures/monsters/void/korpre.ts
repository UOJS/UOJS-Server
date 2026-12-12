import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * Korpre. Goes on sight for those whose karma is above nothing, poisons with its blows (regular).
 * No poison up to regular harms it.
 * A creature of the void is always named as a murderer is.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('korpre', {
  name: 'Korpre',
  since: 'sa',
  bodies: [51],
  hue: 0x817,
  hits: [50, 60],
  damage: [1, 5],
  str: 28,
  dex: 19,
  int: 18,
  stepSeconds: 0.4,
  wrestling: 26,
  tactics: 25,
  anatomy: 0,
  skills: { Poisoning: 42.6, 'Resisting Spells': 17.4 },
  armor: 8,
  resists: { physical: [5, 10], poison: [15, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'good',
  notoriety: 'murderer',
  poisonImmune: 1,
  sound: 456,
  abilities: [poisonBite({ level: 1, chance: 0.5 })],
  loot: [...lootPack('poor'), ...lootPack('gems')],
});
