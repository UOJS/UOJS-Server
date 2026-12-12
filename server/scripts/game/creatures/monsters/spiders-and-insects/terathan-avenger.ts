import { creature, castsSpells, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A terathan avenger. Goes for people on sight, casts spells, poisons with its blows (deadly).
 * No poison up to deadly harms it. Its body yields 2 meat. From High Seas one in four
 * carries its arms (Terathan Avenger arms, for Salis's quest).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('terathan avenger', {
  name: 'a terathan avenger',
  bodies: [152],
  hits: [296, 372],
  damage: [18, 22],
  str: 556,
  dex: 86,
  int: 138,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 95,
  skills: {
    'Evaluating Intelligence': 85.2,
    Magery: 85.2,
    Poisoning: 70.1,
    'Resisting Spells': 72.6,
  },
  armor: 50,
  resists: {
    physical: [40, 50],
    fire: [30, 40],
    cold: [35, 45],
    poison: [90, 100],
    energy: [35, 45],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 3,
  carves: { meat: 2 },
  sound: 589,
  abilities: [castsSpells(), poisonBite({ level: 3, chance: 0.5 })],
  // From High Seas one in four carries its arms, for Salis's blackrock stew (Publish 69, features/dish-best-served-cold).
  loot: [...lootPack('rich', 2), { item: 'terathan avenger arms', chance: 0.25, since: 'hs' }],
});
