import { creature, castsSpells, lootPack } from '@uojs/server/scripting';

/**
 * An imp. Goes for people on sight, casts spells, hunts with its pack (daemon).
 * It can be tamed, by a tamer of 83.1 or better. Its body yields 1 meat, 6 hides.
 * From Age of Shadows one in eight carries a necromancer's scroll.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('imp', {
  name: 'an imp',
  bodies: [74],
  hits: [55, 70],
  damage: [10, 14],
  str: 103,
  dex: 71,
  int: 96,
  stepSeconds: 0.4,
  wrestling: 42,
  tactics: 46,
  skills: { 'Evaluating Intelligence': 25.1, Magery: 95.1, 'Resisting Spells': 40.1 },
  armor: 30,
  resists: {
    physical: [25, 35],
    fire: [40, 50],
    cold: [20, 30],
    poison: [30, 40],
    energy: [30, 40],
  },
  damageTypes: { physical: 0, fire: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 83.1,
  petSlots: 2,
  carves: { meat: 1, hides: 6 },
  sound: 422,
  pack: 'daemon',
  abilities: [castsSpells()],
  loot: [
    ...lootPack('meager'),
    ...lootPack('medium scrolls', 2),
    {
      item: [
        0x2261, 0x2262, 0x2263, 0x2264, 0x2265, 0x2266, 0x2267, 0x2268, 0x2269, 0x226a, 0x226b,
        0x226e, 0x226f,
      ],
      chance: 13 / 104,
      since: 'aos',
    },
  ],
});
