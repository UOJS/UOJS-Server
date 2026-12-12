import { creature, lootPack } from '@uojs/server/scripting';

/**
 * Restless soul. Goes for people on sight.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('restless soul', {
  name: 'restless soul',
  bodies: [970],
  hue: 0x453,
  hits: [16, 24],
  damage: [1, 10],
  str: 33,
  dex: 33,
  int: 33,
  stepSeconds: 0.8,
  wrestling: 25,
  tactics: 25,
  skills: { 'Resisting Spells': 25.1, Swordsmanship: 25.1 },
  armor: 6,
  resists: { physical: [15, 25], fire: [5, 15], cold: [25, 40], poison: [5, 10], energy: [10, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sounds: { idle: 0x107, anger: 0x1bf, death: 0xfd },
  bleedImmune: true,
  loot: [...lootPack('poor')],
  since: 'aos',
});
