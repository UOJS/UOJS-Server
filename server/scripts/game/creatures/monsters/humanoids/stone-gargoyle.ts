import { creature, lootPack } from '@uojs/server/scripting';

/**
 * A stone gargoyle. Goes for people on sight.
 * It carries twelve iron ingots.
 * One in twenty carries a gargoyle's pickaxe.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('stone gargoyle', {
  name: 'a stone gargoyle',
  bodies: [67],
  hits: [148, 165],
  damage: [11, 17],
  str: 261,
  dex: 86,
  int: 93,
  stepSeconds: 0.4,
  wrestling: 80,
  tactics: 90,
  skills: { 'Resisting Spells': 92.6 },
  armor: 50,
  resists: {
    physical: [45, 55],
    fire: [20, 30],
    cold: [10, 20],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  sound: 372,
  loot: [
    ...lootPack('average', 2),
    ...lootPack('gems'),
    ...lootPack('potions'),
    { item: 'iron ingot', amount: 12 },
    { item: "gargoyle's pickaxe", chance: 0.05 },
  ],
});
