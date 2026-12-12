import { creature, lootPack } from '@uojs/server/scripting';

/**
 * An earth elemental. Goes for people on sight.
 * It carries one to four fertile dirt, a mandrake root and five iron ore.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('earth elemental', {
  name: 'an earth elemental',
  bodies: [14],
  hits: [76, 93],
  damage: [9, 16],
  str: 141,
  dex: 76,
  int: 82,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 80,
  skills: { 'Resisting Spells': 72.6 },
  armor: 34,
  resists: {
    physical: [30, 35],
    fire: [10, 20],
    cold: [10, 20],
    poison: [15, 25],
    energy: [15, 25],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  bleedImmune: true,
  sound: 268,
  loot: [
    ...lootPack('average'),
    ...lootPack('meager'),
    ...lootPack('gems'),
    { item: 0x0f81, amount: [1, 4] },
    { item: 0x0f86 },
    { item: 'iron ore', amount: 5 },
  ], // and fertile dirt
});
