import { creature, castsSpells } from '@uojs/server/scripting';
import { graspingClaw } from '../../../features/valley-of-eodon/_creatures.ts';

/**
 * A greater phoenix, of the Dragon Turtle's champion spawn (Time of Legends,
 * Publish 90). Goes for people on sight, casts spells, and its claws leave
 * its foe more open to blows (Grasping Claw, game/features/valley-of-eodon/_creatures.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('greater phoenix', {
  name: 'a greater phoenix',
  bodies: [832],
  hits: [119, 240],
  damage: [11, 14],
  str: 359,
  dex: 105,
  int: 220,
  stepSeconds: 0.4,
  wrestling: 69,
  tactics: 60,
  skills: { 'Resisting Spells': 97.5, Magery: 95, 'Evaluating Intelligence': 95 },
  resists: {
    physical: [45, 55],
    fire: [70, 80],
    cold: [20, 30],
    poison: [40, 50],
    energy: [35, 45],
  },
  damageTypes: { physical: 40, fire: 60 },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  gold: [500, 700],
  fame: 10000,
  karma: -10000,
  sound: 143,
  abilities: [castsSpells(), graspingClaw()],
  since: 'tol',
});
