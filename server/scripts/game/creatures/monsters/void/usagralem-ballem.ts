import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An Usagrallem Ballem, from Stygian Abyss on. Goes on sight for those whose karma is above nothing.
 * No poison up to lethal harms it.
 * It attacks young players as it does anyone else.
 * It carries thirty daemon bones, and three in ten leave ancient pottery fragments.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('usagralem ballem', {
  name: 'an Usagrallem Ballem',
  since: 'sa',
  bodies: [318],
  hue: 0x817,
  hits: [2000, 2200],
  damage: [17, 21],
  str: 950,
  dex: 1028,
  int: 1050,
  stepSeconds: 0.4,
  wrestling: 85,
  tactics: 85,
  skills: { 'Resisting Spells': 85 },
  armor: 64,
  resists: {
    physical: [30, 40],
    fire: [40, 60],
    cold: [40, 60],
    poison: [40, 60],
    energy: [40, 60],
  },
  damageTypes: { physical: 20, fire: 20, cold: 20, poison: 20, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'good',
  poisonImmune: 4,
  sound: 357,
  ignoresYoungProtection: true,
  loot: [
    ...lootPack('ultra rich'),
    ...lootPack('filthy rich', 2),
    { item: 'daemon bone', amount: 30 },
    { item: 'ancient pottery fragments', chance: 0.3 },
  ],
});
