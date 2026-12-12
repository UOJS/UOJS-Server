import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A Ballem. Goes on sight for those whose karma is above nothing.
 * No poison up to lethal harms it. It rummages through corpses.
 * It carries fifteen daemon bones, and one in ten ancient pottery fragments.
 * A creature of the void is always named as a murderer is.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ballem', {
  name: 'a Ballem',
  since: 'sa',
  bodies: [304],
  hue: 0x817,
  hits: [500, 600],
  damage: [10, 15],
  str: 991,
  dex: 1001,
  int: 243,
  stepSeconds: 0.4,
  wrestling: 75,
  tactics: 55,
  anatomy: 5,
  skills: { 'Resisting Spells': 75 },
  armor: 54,
  resists: {
    physical: [30, 50],
    fire: [40, 50],
    cold: [20, 30],
    poison: [100, 100],
    energy: [30, 40],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'good',
  notoriety: 'murderer',
  rummages: true,
  bleedImmune: true,
  poisonImmune: 4,
  sound: 684,
  loot: [
    ...lootPack('rich'),
    ...lootPack('average'),
    { item: 'daemon bone', amount: 15 },
    { item: 'ancient pottery fragments', chance: 0.1 },
  ],
});
