import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * A Pit fiend. Goes for people on sight, casts spells.
 * No poison up to regular harms it. Its body yields 1 meat. It rummages through corpses.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('pit fiend', {
  name: 'a Pit fiend',
  bodies: [43],
  hue: 0x747,
  hits: [226, 243],
  damage: [15, 20],
  str: 391,
  dex: 186,
  int: 213,
  stepSeconds: 0.4,
  wrestling: 90,
  tactics: 85,
  skills: { 'Evaluating Intelligence': 85.1, Magery: 85.1, 'Resisting Spells': 80.1 },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [10, 20],
    cold: [60, 70],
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
  loot: [...lootPack('rich'), ...lootPack('average', 2), ...lootPack('medium scrolls', 2)],
});
