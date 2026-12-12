import { creature, lootPack } from '@uojs/server/scripting';
import { tailSwipe } from '../../_stygian-creatures.ts';
import { library } from '../../_monster-abilities.ts';

/**
 * A stone slith, from Stygian Abyss on. Goes for people on sight.
 * It can be tamed, by a tamer of 65.1 or better. Its body yields 1 meat, 12 hides.
 * Its tail swipe stuns or confuses, and its Grasping Claw weakens
 * (game/creatures/_monster-abilities.ts). One in twenty leaves a slith eye.
 * One in two hundred carries the Stone Slith Claw.
 *
 * Its numbers can be changed from the panel's Scripts page without touching this file.
 */
export default creature('stone slith', {
  name: 'a stone slith',
  since: 'sa',
  bodies: [734],
  hits: [154, 166],
  damage: [6, 24],
  str: 275,
  dex: 83,
  int: 52,
  stepSeconds: 0.4,
  wrestling: 82,
  tactics: 86,
  anatomy: 1,
  skills: { 'Resisting Spells': 90.9 },
  resists: {
    physical: [50, 55],
    fire: [20, 30],
    cold: [10, 20],
    poison: [30, 40],
    energy: [30, 40],
  },
  aggroRange: 10,
  flees: 0.2,
  fleesByChance: true,
  taming: 65.1,
  eats: ['meat'],
  petSlots: 2,
  carves: { meat: 1, hides: 12, dragonBlood: 6 },
  abilities: [tailSwipe(), library('GraspingClaw')],
  loot: [
    ...lootPack('average', 2),
    { item: 'ancient pottery fragments', chance: 0.125 },
    { item: 'tattered ancient scroll', chance: 0.125 },
    { item: 'stone slith claw', chance: 0.005 },
    { item: 'slith eye', chance: 0.05 },
  ],
});
