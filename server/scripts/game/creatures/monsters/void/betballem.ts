import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A betballem. Goes on sight for those whose karma is above nothing.
 * It rummages through corpses.
 * It carries one to four fertile dirt and five daemon bones, and one in ten ancient pottery fragments.
 * A creature of the void is always named as a murderer is.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('betballem', {
  name: 'a betballem',
  since: 'sa',
  bodies: [776],
  hue: 0x817,
  hits: [90, 100],
  damage: [5, 10],
  str: 270,
  dex: 890,
  int: 80,
  stepSeconds: 0.4,
  wrestling: 35,
  tactics: 25,
  anatomy: 5,
  skills: { 'Resisting Spells': 45 },
  armor: 38,
  resists: { physical: [30, 40], fire: [100, 100] },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'good',
  notoriety: 'murderer',
  rummages: true,
  bleedImmune: true,
  sound: 357,
  sounds: { idle: 0x152, anger: 0x152, attack: 0x196, hurt: 0xc2, death: 0x152 },
  loot: [
    ...lootPack('rich'),
    ...lootPack('meager'),
    ...lootPack('gems'),
    { item: 0x0f81, amount: [1, 4] },
    { item: 'daemon bone', amount: 5 },
    { item: 'ancient pottery fragments', chance: 0.1 },
  ],
});
