import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * Tempest, from Mondain's Legacy on. Goes for people on sight, casts spells.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('tempest', {
  name: 'Tempest',
  since: 'ml',
  bodies: [13],
  hue: 0x497,
  hits: [602, 602],
  damage: [18, 20],
  str: 126,
  dex: 176,
  int: 113,
  stepSeconds: 0.4,
  wrestling: 116,
  tactics: 112,
  skills: { 'Evaluating Intelligence': 99.6, Magery: 101, 'Resisting Spells': 104.6 },
  armor: 40,
  resists: {
    physical: [46, 46],
    fire: [39, 39],
    cold: [33, 33],
    poison: [36, 36],
    energy: [58, 58],
  },
  damageTypes: { energy: 80, cold: 20 },
  aggroRange: 10,
  bleedImmune: true,
  sound: 263,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('low scrolls'),
    ...lootPack('medium scrolls'),
  ],
});
