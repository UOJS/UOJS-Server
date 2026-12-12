import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A daemon. Goes for people on sight, casts spells.
 * No poison up to regular harms it. Its body yields 1 meat. It rummages through corpses.
 * From Age of Shadows one in four carries a necromancer's scroll: Lich Form, Poison Strike, Strangle, Vengeful Spirit or Wither.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('daemon', {
  name: 'a daemon',
  bodies: [9],
  hits: [286, 303],
  damage: [7, 14],
  str: 491,
  dex: 86,
  int: 313,
  stepSeconds: 0.4,
  wrestling: 70,
  tactics: 75,
  skills: { 'Evaluating Intelligence': 75.1, Magery: 75.1, 'Resisting Spells': 90.1 },
  armor: 58,
  resists: {
    physical: [45, 60],
    fire: [50, 60],
    cold: [30, 40],
    poison: [20, 30],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  rummages: true,
  poisonImmune: 1,
  carves: { meat: 1 },
  sound: 357,
  abilities: [castsSpells()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('average', 2),
    ...lootPack('medium scrolls', 2),
    { item: [0x2266, 0x2269, 0x226a, 0x226d, 0x226e], chance: 5 / 20, since: 'aos' },
  ],
});
