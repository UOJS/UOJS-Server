import { creature } from '@uojs/server/scripting';
import { library } from '../../_monster-abilities.ts';

/**
 * Ossein Ram. Goes for people on sight, leeches life with its blows.
 * It can be tamed, by a tamer of 72 or better. Its body yields 3 meat.
 * Taming it costs it half its stats and hit points (skills/animal-taming.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('ossein ram', {
  name: 'Ossein Ram',
  since: 'tol',
  bodies: [1425],
  hits: [450, 550],
  damage: [18, 23],
  str: 350,
  dex: 90,
  int: 110,
  stepSeconds: 0.4,
  wrestling: 95,
  tactics: 85,
  anatomy: 80,
  skills: { 'Resisting Spells': 75, 'Detecting Hidden': 45 },
  resists: {
    physical: [50, 60],
    fire: [10, 20],
    cold: [40, 50],
    poison: [30, 40],
    energy: [40, 50],
  },
  damageTypes: { physical: 50, cold: 25, energy: 25 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 72,
  eats: ['meat'],
  petSlots: 2,
  carves: { meat: 3 },
  abilities: [library('LifeLeech')],
  statLossAfterTame: true,
});
