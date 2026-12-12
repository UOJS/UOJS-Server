import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A putrid undead gargoyle, from Stygian Abyss on. Goes for people on sight, casts spells (a mage's and, half the time, a mystic's), poisons with its blows (deadly).
 * No poison up to deadly harms it. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('putrid undead gargoyle', {
  name: 'a putrid undead gargoyle',
  since: 'sa',
  bodies: [722],
  hue: 0x6f2,
  hits: [660, 665],
  damage: [21, 30],
  str: 525,
  dex: 123,
  int: 1145,
  stepSeconds: 0.4,
  wrestling: 101,
  tactics: 100,
  skills: {
    'Evaluating Intelligence': 125,
    Magery: 127,
    Meditation: 106.5,
    Mysticism: 100,
    'Resisting Spells': 183.5,
  },
  armor: 32,
  resists: {
    physical: [55, 60],
    fire: [33, 33],
    cold: [50, 50],
    poison: [50, 55],
    energy: [45, 50],
  },
  damageTypes: { physical: 20, cold: 40, energy: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  carves: { meat: 1 },
  sound: 372,
  abilities: [castsSpells(), poisonBite({ level: 3, chance: 0.5 })],
  loot: [
    ...lootPack('filthy rich', 5),
    ...lootPack('medium scrolls'),
    ...lootPack('gems', [1, 4]),
    { item: 'tattered ancient scroll', chance: 0.05 },
    { item: 'infused glass stave', chance: 0.1 },
    { item: 'ancient pottery fragments', chance: 0.15 },
  ],
});
