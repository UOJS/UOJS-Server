import { creature } from '@uojs/server/scripting';

/**
 * A skeletal knight. Fights only when it is attacked.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('summoned skeletal knight', {
  name: 'a skeletal knight',
  bodies: [147],
  hits: [118, 150],
  damage: [8, 18],
  str: 223,
  dex: 86,
  int: 48,
  stepSeconds: 0.2,
  wrestling: 90,
  tactics: 93,
  skills: { 'Resisting Spells': 72.6 },
  resists: {
    physical: [35, 45],
    fire: [20, 30],
    cold: [50, 60],
    poison: [20, 30],
    energy: [30, 40],
  },
  damageTypes: { physical: 40, cold: 60 },
  aggroRange: 0,
  flees: 0.2,
  fleesByChance: true,
  sound: 451,
  since: 'ml',
});
