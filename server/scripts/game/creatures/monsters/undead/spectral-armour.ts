import { creature } from '@uojs/server/scripting';

/**
 * Spectral armour. Goes for people on sight.
 * No poison up to regular harms it.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('spectral armour', {
  name: 'spectral armour',
  bodies: [637],
  hue: 0x8026,
  hits: [178, 201],
  damage: [10, 22],
  str: 106,
  dex: 106,
  int: 106,
  stepSeconds: 0.4,
  wrestling: 88,
  tactics: 95,
  skills: { 'Resisting Spells': 95.1 },
  armor: 40,
  resists: {
    physical: [35, 45],
    fire: [20, 30],
    cold: [30, 40],
    poison: [20, 30],
    energy: [20, 30],
  },
  damageTypes: { physical: 75, cold: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  poisonImmune: 1,
  sounds: { idle: 0x200, anger: 0x56 },
});
