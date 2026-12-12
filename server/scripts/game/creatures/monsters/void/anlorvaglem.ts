import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Anlorvaglem. Goes on sight for those whose karma is above nothing.
 * No poison up to lethal harms it.
 * It carries thirty daemon bones.
 * A creature of the void is always named as a murderer is.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('anlorvaglem', {
  name: 'anlorvaglem',
  since: 'sa',
  bodies: [152],
  hue: 0x817,
  hits: [3205, 3205],
  damage: [11, 13],
  str: 1100,
  dex: 1100,
  int: 650,
  stepSeconds: 1,
  wrestling: 88,
  tactics: 75,
  skills: { 'Resisting Spells': 70.5 },
  armor: 48,
  resists: {
    physical: [20, 50],
    fire: [20, 60],
    cold: [20, 58],
    poison: [80, 100],
    energy: [30, 50],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'good',
  notoriety: 'murderer',
  poisonImmune: 4,
  loot: [...lootPack('ultra rich'), { item: 'daemon bone', amount: 30 }],
});
