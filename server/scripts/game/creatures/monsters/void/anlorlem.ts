import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An Anlorlem. Goes on sight for those whose karma is above nothing.
 * No poison up to greater harms it.
 * It carries fifteen daemon bones.
 * A creature of the void is always named as a murderer is.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('anlorlem', {
  name: 'an Anlorlem',
  since: 'sa',
  bodies: [72],
  hue: 0x817,
  hits: [500, 650],
  damage: [18, 22],
  str: 950,
  dex: 1100,
  int: 925,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  skills: { 'Resisting Spells': 55.1 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [30, 40],
    cold: [35, 45],
    poison: [90, 100],
    energy: [35, 45],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  goesFor: 'good',
  notoriety: 'murderer',
  poisonImmune: 2,
  sound: 644,
  loot: [
    ...lootPack('filthy rich'),
    ...lootPack('average', 2),
    ...lootPack('medium scrolls', 2),
    { item: 'daemon bone', amount: 15 },
  ],
});
