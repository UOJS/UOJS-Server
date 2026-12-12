import { creature, lootPack, type Ability } from '@uojs/server/scripting';

/**
 * A speckled scorpion. Goes for people on sight, poisons with its blows (greater, at times deadly), hunts with its pack (arachnid).
 * It carries a lesser poison potion, and from Mondain's Legacy two in five leave a speckled poison sac.
 * No poison up to greater harms it. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
/** Its sting: half its blows poison, four in five of those with greater poison and the rest with deadly. */
const sting: Ability = {
  name: 'poison bite',
  poisonLevel: 3,
  hit(self, target) {
    if (Math.random() < 0.5) target.poison(Math.random() < 0.8 ? 2 : 3, self);
  },
};

export default creature('speckled scorpion', {
  name: 'a speckled scorpion',
  bodies: [48],
  hits: [50, 63],
  damage: [5, 10],
  str: 94,
  dex: 86,
  int: 23,
  stepSeconds: 0.4,
  wrestling: 58,
  tactics: 68,
  skills: { Poisoning: 90.1, 'Resisting Spells': 32.6 },
  armor: 28,
  resists: {
    physical: [20, 25],
    fire: [10, 15],
    cold: [20, 25],
    poison: [40, 50],
    energy: [10, 15],
  },
  damageTypes: { physical: 60, poison: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 2,
  carves: { meat: 1 },
  sound: 397,
  pack: 'arachnid',
  abilities: [sting],
  loot: [
    ...lootPack('meager'),
    { item: 'lesser poison potion' },
    { item: 'speckled poison sac', chance: 0.4, since: 'ml' },
  ],
});
