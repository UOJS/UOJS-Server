import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A sea snake. Goes for people on sight, poisons with its blows (deadly).
 * No poison up to deadly harms it. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('sea snake', {
  name: 'a sea snake',
  bodies: [92],
  hue: 0x7f9,
  hits: [194, 194],
  damage: [5, 21],
  str: 261,
  dex: 193,
  int: 39,
  stepSeconds: 0.4,
  wrestling: 93,
  tactics: 88,
  skills: { Poisoning: 95.1, 'Resisting Spells': 97.6 },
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
  poisonImmune: 3,
  carves: { meat: 1 },
  sound: 219,
  abilities: [poisonBite({ level: 3, chance: 0.5 })],
  loot: [...lootPack('average'), ...lootPack('gems', 2)],
  since: 'hs',
});
