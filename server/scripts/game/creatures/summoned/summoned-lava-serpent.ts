import { creature } from '@uojs/server/scripting';

/**
 * A lava serpent. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned lava serpent', {
  name: 'a lava serpent',
  bodies: [90],
  hits: [232, 249],
  damage: [10, 22],
  str: 401,
  dex: 68,
  int: 76,
  stepSeconds: 0.2,
  wrestling: 70,
  tactics: 68,
  skills: { 'Resisting Spells': 47.7 },
  resists: { physical: [35, 45], fire: [70, 80], poison: [30, 40], energy: [10, 20] },
  damageTypes: { physical: 20, fire: 80 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 219,
  since: 'ml',
});
