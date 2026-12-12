import { creature, poisonBite } from '@uojs/server/scripting';

/**
 * A coral snake, from Stygian Abyss on. Goes for people on sight, poisons with its blows (deadly).
 * No poison up to lesser harms it. Its body yields 1 meat.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('coral snake', {
  name: 'a coral snake',
  since: 'sa',
  bodies: [52],
  hue: 0x21,
  hits: [132, 200],
  damage: [5, 21],
  str: 273,
  dex: 274,
  int: 32,
  stepSeconds: 0.4,
  wrestling: 98,
  tactics: 90,
  skills: { Poisoning: 105.3, 'Resisting Spells': 101.6 },
  armor: 16,
  resists: { physical: [5, 20], fire: [5, 20], poison: [100, 100], energy: [5, 20] },
  damageTypes: { physical: 50, poison: 50 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 0,
  carves: { meat: 1 },
  sound: 219,
  abilities: [poisonBite({ level: 3, chance: 0.5 })],
});
