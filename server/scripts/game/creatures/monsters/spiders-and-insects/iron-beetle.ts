import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An iron beetle, from Stygian Abyss on. Goes for people on sight.
 * It can be tamed, by a tamer of 71.1 or better.
 * Three in a hundred leave a lucky coin.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('iron beetle', {
  name: 'an iron beetle',
  since: 'sa',
  bodies: [714],
  hits: [762, 830],
  damage: [15, 20],
  str: 850,
  dex: 71,
  int: 45,
  stepSeconds: 0.5,
  wrestling: 100,
  tactics: 95,
  anatomy: 83,
  skills: { 'Resisting Spells': 127.6 },
  armor: 38,
  resists: {
    physical: [55, 60],
    fire: [20, 30],
    cold: [20, 30],
    poison: [30, 40],
    energy: [45, 55],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 71.1,
  petSlots: 4,
  sound: 397,
  sounds: { idle: 0x21d, anger: 0x21d, attack: 0x162, hurt: 0x163, death: 0x21d },
  loot: [
    ...lootPack('meager'),
    ...lootPack('gems'),
    { item: 'undamaged iron beetle scale', chance: 0.1 },
    { item: 'lucky coin', chance: 0.03 },
  ],
});
