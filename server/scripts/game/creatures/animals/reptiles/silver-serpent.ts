import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A silver serpent. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it. Its body yields 1 meat.
 * One in ten leaves silver serpent venom.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('silver serpent', {
  name: 'a silver serpent',
  bodies: [92],
  hue: 0x47e,
  hits: [97, 216],
  damage: [5, 21],
  str: 261,
  dex: 226,
  int: 31,
  stepSeconds: 0.4,
  wrestling: 93,
  tactics: 88,
  skills: { Poisoning: 95.1, 'Resisting Spells': 97.6, 'Detecting Hidden': 52.5 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [5, 10],
    cold: [5, 10],
    poison: [100, 100],
    energy: [5, 10],
  },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  carves: { meat: 1 },
  sound: 219,
  abilities: [poisonBite({ level: 4, chance: 0.5 })],
  loot: [
    ...lootPack('average'),
    ...lootPack('gems', 2),
    { item: 'silver serpent venom', chance: 0.1 },
  ],
});
