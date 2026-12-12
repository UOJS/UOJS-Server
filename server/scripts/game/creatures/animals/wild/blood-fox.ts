import { creature } from '@uojs/server/scripting';
import { fromEra, library } from '../../_monster-abilities.ts';

/**
 * Blood Fox. Goes for people on sight.
 * It can be tamed, by a tamer of 72 or better. Its body yields 5 meat. Its Grasping Claw
 * weakens its foe (game/creatures/_monster-abilities.ts).
 * Taming it costs it half its stats and hit points (skills/animal-taming.ts).
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('blood fox', {
  name: 'Blood Fox',
  since: 'tol',
  bodies: [1423],
  hits: [190, 200],
  damage: [16, 22],
  str: 310,
  dex: 195,
  int: 190,
  stepSeconds: 0.4,
  wrestling: 83,
  tactics: 60,
  skills: { 'Resisting Spells': 45, 'Detecting Hidden': 55 },
  resists: {
    physical: [50, 60],
    fire: [20, 30],
    cold: [55, 65],
    poison: [25, 35],
    energy: [35, 35],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 72,
  eats: ['meat'],
  petSlots: 2,
  carves: { meat: 5 },
  abilities: [fromEra('se', library('GraspingClaw'))],
  statLossAfterTame: true,
});
