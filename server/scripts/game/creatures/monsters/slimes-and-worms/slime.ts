import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A slime. Goes for people on sight, poisons with its blows (lesser).
 * No poison up to lesser harms it. It can be tamed, by a tamer of 23.1 or better.
 * Each is of one of the slimes' twenty-four colours.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('slime', {
  name: 'a slime',
  bodies: [51],
  hits: [15, 19],
  damage: [1, 5],
  str: 28,
  dex: 19,
  int: 18,
  stepSeconds: 0.4,
  wrestling: 27,
  tactics: 27,
  skills: { Poisoning: 40.1, 'Resisting Spells': 17.6 },
  armor: 8,
  resists: { physical: [5, 10], poison: [10, 20] },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 23.1,
  poisonImmune: 0,
  sound: 456,
  abilities: [poisonBite({ level: 0, chance: 0.5 })],
  loot: [...lootPack('poor'), ...lootPack('gems')],
  onSpawn(self) {
    self.setHue(2201 + Math.floor(Math.random() * 24));
  },
});
