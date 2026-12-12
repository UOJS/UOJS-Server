import { creature, castsSpells, fireBreath, lootPack } from '@uojs/server/scripting';

/**
 * A nightmare: a black horse of flame, in any of its four shapes. Goes for
 * people on sight, casts spells and breathes fire. It can be tamed, by a
 * tamer of 95.1 or better, takes two of its master's hands, and its master
 * may ride it. Its body yields 5 meat and 10 barbed hides. It carries three
 * to five sulfurous ash and, from Age of Shadows on, one time in three a
 * scroll of Blood Oath, Horrific Beast, Strangle or Vengeful Spirit.
 *
 * The rare colour one in twenty has from Time of Legends on is given where
 * the new tameables are (game/creatures/pet-training.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('nightmare', {
  name: 'a nightmare',
  bodies: [116, 177, 178, 179],
  hits: [298, 315],
  damage: [16, 22],
  str: 511,
  dex: 96,
  int: 106,
  stepSeconds: 0.4,
  wrestling: 87,
  tactics: 99,
  skills: { 'Evaluating Intelligence': 30.2, Magery: 30.2, 'Resisting Spells': 92.7 },
  armor: 60,
  resists: {
    physical: [55, 65],
    fire: [30, 40],
    cold: [30, 40],
    poison: [30, 40],
    energy: [20, 30],
  },
  damageTypes: { physical: 40, fire: 40, energy: 20 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  fame: 14000,
  karma: -14000,
  taming: 95.1,
  eats: ['meat'],
  petSlots: 2,
  ridable: true,
  carves: { meat: 5, hides: 10 },
  hideKind: 'barbed',
  sound: 168,
  abilities: [castsSpells(), fireBreath()],
  loot: [
    ...lootPack('rich'),
    ...lootPack('average'),
    ...lootPack('low scrolls'),
    ...lootPack('potions'),
    { item: 'sulfurous ash', amount: [3, 5] },
    // Blood Oath, Horrific Beast, Strangle and Vengeful Spirit, the necromancer's scrolls.
    { item: [0x2261, 0x2265, 0x226a, 0x226d], chance: 4 / 12, since: 'aos' },
  ],
});
