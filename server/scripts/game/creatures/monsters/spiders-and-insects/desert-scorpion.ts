import { creature, lootPack, poisonBite } from '@uojs/server/scripting';

/**
 * A desert scorpion. Goes for people on sight, poisons with its blows (lethal).
 * No poison up to lethal harms it. Its body yields 3 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('desert scorpion', {
  name: 'a desert scorpion',
  bodies: [717],
  hits: [350, 400],
  damage: [15, 25],
  str: 650,
  dex: 124,
  int: 175,
  stepSeconds: 0.4,
  wrestling: 55,
  tactics: 85,
  skills: { 'Resisting Spells': 65, Poisoning: 115 },
  resists: {
    physical: [30, 40],
    fire: [50, 60],
    cold: [10, 20],
    poison: [70, 80],
    energy: [40, 50],
  },
  damageTypes: { physical: 40 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 4,
  fame: 8100,
  karma: -8100,
  treasureLevel: 1,
  carves: { meat: 3 },
  sound: 397,
  abilities: [poisonBite({ level: 4, chance: 0.5 })],
  loot: [...lootPack('filthy rich')],
  since: 'tol',
});
